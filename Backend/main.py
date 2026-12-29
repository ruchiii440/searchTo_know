import hashlib
import hmac
import json
import os
import secrets
from collections import Counter
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta

import httpx
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

import models
import schemas
from db import Base, engine, get_db
from services.ai import (
    analyze_speech,
    check_user_sentence,
    explain_phrase,
    generate_random_topic,
    generate_recommendations,
    generate_smart_quiz,
    generate_tone_variations,
    generate_word_help,
)
from services.dictionary import (
    fetch_wikipedia_fallback,
    fetch_wiktionary_fallback,
    fetch_word,
)
from services.random_topics import pick_unseen_topics


def ensure_speech_columns():
    """Add new columns to existing tables if an older word_app.db already exists."""
    from sqlalchemy import text

    migrations = {
        "speech_sessions": {
            "summary": "TEXT NOT NULL DEFAULT ''",
            "filler_words_json": "TEXT NOT NULL DEFAULT '[]'",
            "unclear_words_json": "TEXT NOT NULL DEFAULT '[]'",
            "vocabulary_gaps_json": "TEXT NOT NULL DEFAULT '[]'",
            "clarity_score": "INTEGER NOT NULL DEFAULT 0",
            "grammar_score": "INTEGER NOT NULL DEFAULT 0",
            "fluency_score": "INTEGER NOT NULL DEFAULT 0",
            "vocabulary_score": "INTEGER NOT NULL DEFAULT 0",
            "score_reason": "TEXT NOT NULL DEFAULT ''",
        },
        "words": {
            "word_breakdown_json": "TEXT",
            "origin_language": "TEXT",
            "literal_meaning": "TEXT",
            "pronunciation_hint": "TEXT",
        },
    }
    with engine.connect() as conn:
        for table, cols in migrations.items():
            rows = conn.execute(text(f"PRAGMA table_info({table})")).fetchall()
            existing = {row[1] for row in rows}
            for col, ddl in cols.items():
                if col not in existing:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {ddl}"))
        conn.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create all SQLite tables on startup if they do not exist yet
    Base.metadata.create_all(bind=engine)
    ensure_speech_columns()
    yield


app = FastAPI(title="Search To Know API", lifespan=lifespan)

cors_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def validate_day(day_str: str, field_name: str = "day") -> str:
    """Ensure a date string is in valid YYYY-MM-DD format."""
    cleaned = day_str.strip()
    try:
        if len(cleaned) != 10:
            raise ValueError
        date.fromisoformat(cleaned)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail=f'"{field_name}" must be a valid date in YYYY-MM-DD format.',
        )
    return cleaned


def trim_meanings(raw_meanings: list[dict]) -> list[dict]:
    """Keep up to 2 definitions per part of speech, including examples and synonyms."""
    trimmed = []
    for meaning in raw_meanings:
        defs = []
        for item in (meaning.get("definitions") or [])[:2]:
            definition_text = item.get("definition")
            if not definition_text:
                continue
            defs.append(
                {
                    "definition": definition_text,
                    "example": item.get("example"),
                    "synonyms": list(item.get("synonyms") or [])[:6],
                }
            )
        if defs or meaning.get("partOfSpeech"):
            trimmed.append(
                {
                    "partOfSpeech": meaning.get("partOfSpeech"),
                    "definitions": defs,
                    "synonyms": list(meaning.get("synonyms") or [])[:8],
                }
            )
    return trimmed


def word_to_response(word_row: models.Word) -> dict:
    """Format a cached Word row to match the dictionary API shape plus AI help."""
    phonetics = (
        [{"text": word_row.phonetic, "audio": word_row.audio_url}]
        if (word_row.phonetic or word_row.audio_url)
        else []
    )

    meanings = []
    if word_row.meanings_json:
        try:
            meanings = json.loads(word_row.meanings_json)
        except json.JSONDecodeError:
            meanings = []

    if not meanings and (word_row.part_of_speech or word_row.meaning):
        meanings = [
            {
                "partOfSpeech": word_row.part_of_speech,
                "definitions": [{"definition": word_row.meaning}]
                if word_row.meaning
                else [],
                "synonyms": [],
            }
        ]

    word_breakdown = []
    if word_row.word_breakdown_json:
        try:
            word_breakdown = json.loads(word_row.word_breakdown_json)
        except json.JSONDecodeError:
            word_breakdown = []

    is_phrase = len(word_row.word.split()) > 1 or bool(word_breakdown)

    return {
        "word": word_row.word,
        "phonetic": word_row.phonetic,
        "phonetics": phonetics,
        "meanings": meanings,
        "plain_meaning": word_row.plain_meaning,
        "example": word_row.example,
        "memory_trick": word_row.memory_trick,
        "is_phrase": is_phrase,
        "word_breakdown": word_breakdown,
        "origin_language": word_row.origin_language,
        "literal_meaning": word_row.literal_meaning,
        "pronunciation_hint": word_row.pronunciation_hint,
    }


async def _fetch_phrase_word(lookup_key: str, db: Session) -> models.Word:
    """Explain any phrase, Latin expression, or foreign word using AI, Wiktionary, Wikipedia, and dictionary lookups."""
    overall_meaning = None
    plain_meaning = None
    examples = []
    memory_trick = None
    breakdown = []
    origin_language = None
    literal_meaning = None
    pronunciation_hint = None
    phrase_meanings = []

    try:
        phrase_data = explain_phrase(lookup_key)
        overall_meaning = phrase_data["overall_meaning"]
        plain_meaning = phrase_data["plain_meaning"]
        examples = phrase_data["examples"]
        memory_trick = phrase_data["memory_trick"]
        breakdown = phrase_data["word_breakdown"]
        origin_language = phrase_data.get("origin_language")
        literal_meaning = phrase_data.get("literal_meaning")
        pronunciation_hint = phrase_data.get("pronunciation_hint")
    except RuntimeError as exc:
        print(f"[AI] Phrase explain fallback for '{lookup_key}': {exc}")

    # Fallback 1: Wiktionary REST API (great for Latin phrases, loanwords, idioms, rare words)
    if not overall_meaning:
        wiki_dict = await fetch_wiktionary_fallback(lookup_key)
        if wiki_dict:
            phrase_meanings = wiki_dict["meanings"]
            origin_language = origin_language or wiki_dict.get("origin_language")
            first_m = phrase_meanings[0]
            first_d = (first_m.get("definitions") or [{}])[0]
            overall_meaning = first_d.get("definition")
            if first_d.get("example") and not examples:
                examples = [first_d["example"]]
            plain_meaning = plain_meaning or overall_meaning

    # Fallback 2: Wikipedia REST summary API (great for global expressions, Latin phrases, history/law concepts)
    if not overall_meaning:
        wiki_summary = await fetch_wikipedia_fallback(lookup_key)
        if wiki_summary:
            overall_meaning = wiki_summary["definition"]
            plain_meaning = plain_meaning or overall_meaning
            if wiki_summary.get("description") and not origin_language:
                origin_language = wiki_summary["description"]

    # Fallback 3: look up each distinct word from the dictionary API (for multi-word phrases)
    if not breakdown and len(lookup_key.split()) > 1:
        tokens = []
        seen = set()
        for raw in lookup_key.split():
            cleaned = raw.strip(".,!?;:\"'()").lower()
            if cleaned and cleaned not in seen and len(cleaned) > 1:
                seen.add(cleaned)
                tokens.append(cleaned)

        for token in tokens[:5]:
            try:
                part_entry = await fetch_word(token)
            except httpx.HTTPError:
                part_entry = None
            if not part_entry:
                continue
            part_meanings = trim_meanings(part_entry.get("meanings") or [])
            if not part_meanings:
                continue
            first_m = part_meanings[0]
            first_d = (first_m.get("definitions") or [{}])[0]
            breakdown.append(
                {
                    "word": token,
                    "part_of_speech": first_m.get("partOfSpeech"),
                    "meaning": first_d.get("definition", ""),
                    "example": first_d.get("example"),
                }
            )

    if not overall_meaning and not breakdown:
        raise HTTPException(
            status_code=404,
            detail=f'No definition found for "{lookup_key}" across dictionary, Wiktionary, Wikipedia, or AI.',
        )

    if not overall_meaning:
        overall_meaning = " ; ".join(
            f'{item["word"]}: {item["meaning"]}' for item in breakdown[:3]
        )

    if not phrase_meanings:
        defs = []
        if examples:
            for ex in examples:
                defs.append({"definition": overall_meaning, "example": ex, "synonyms": []})
        else:
            defs.append({"definition": overall_meaning, "example": None, "synonyms": []})

        phrase_meanings = [
            {
                "partOfSpeech": "phrase" if len(lookup_key.split()) > 1 else "expression",
                "definitions": defs[:2],
                "synonyms": [],
            }
        ]

    word_row = models.Word(
        word=lookup_key,
        phonetic=pronunciation_hint,
        meaning=overall_meaning,
        part_of_speech=phrase_meanings[0].get("partOfSpeech") or "phrase",
        audio_url=None,
        meanings_json=json.dumps(phrase_meanings),
        plain_meaning=plain_meaning,
        example=examples[0] if examples else None,
        memory_trick=memory_trick,
        word_breakdown_json=json.dumps(breakdown),
        origin_language=origin_language,
        literal_meaning=literal_meaning,
        pronunciation_hint=pronunciation_hint,
    )
    db.add(word_row)
    db.commit()
    db.refresh(word_row)
    return word_row


async def fetch_and_cache_word(lookup_key: str, db: Session, with_ai: bool = True) -> models.Word:
    """Fetch a word or multi-word phrase, optionally add AI help, and save it."""
    if len(lookup_key.split()) > 1:
        return await _fetch_phrase_word(lookup_key, db)

    try:
        entry = await fetch_word(lookup_key)
    except httpx.HTTPError:
        entry = None

    if entry is None:
        return await _fetch_phrase_word(lookup_key, db)

    phonetics = entry.get("phonetics") or []
    phonetic = entry.get("phonetic") or next(
        (p.get("text") for p in phonetics if p.get("text")), None
    )
    audio_url = next((p.get("audio") for p in phonetics if p.get("audio")), None)

    trimmed_meanings = trim_meanings(entry.get("meanings") or [])
    first_meaning = trimmed_meanings[0] if trimmed_meanings else {}
    part_of_speech = first_meaning.get("partOfSpeech")
    definitions = first_meaning.get("definitions") or []
    definition = definitions[0].get("definition") if definitions else None

    plain_meaning = None
    ai_example = None
    memory_trick = None

    if with_ai and definition:
        try:
            ai_help = generate_word_help(lookup_key, definition, part_of_speech)
            plain_meaning = ai_help["plain_meaning"]
            ai_example = ai_help["example"]
            memory_trick = ai_help["memory_trick"]
        except RuntimeError as exc:
            print(f"[AI] Skipped for '{lookup_key}': {exc}")

    word_row = models.Word(
        word=lookup_key,
        phonetic=phonetic,
        meaning=definition,
        part_of_speech=part_of_speech,
        audio_url=audio_url,
        meanings_json=json.dumps(trimmed_meanings),
        plain_meaning=plain_meaning,
        example=ai_example,
        memory_trick=memory_trick,
        word_breakdown_json="[]",
    )
    db.add(word_row)
    db.commit()
    db.refresh(word_row)
    return word_row


@app.get("/")
def read_root():
    return {"message": "Search To Know API is running"}


@app.get("/api/word/{word}", response_model=schemas.WordResponse)
async def get_word(word: str, db: Session = Depends(get_db)):
    lookup_key = word.strip().strip(".,!?;:\"'").lower()
    if not lookup_key:
        raise HTTPException(status_code=400, detail="Please enter a word to search.")

    cached = db.query(models.Word).filter(models.Word.word == lookup_key).first()
    if cached:
        print(f"[CACHE] Hit for '{lookup_key}'")
        return word_to_response(cached)

    word_row = await fetch_and_cache_word(lookup_key, db, with_ai=True)
    return word_to_response(word_row)


@app.post("/api/word/{word}/help", response_model=schemas.WordHelpResponse)
async def get_word_help(word: str, db: Session = Depends(get_db)):
    lookup_key = word.strip().lower()
    if not lookup_key:
        raise HTTPException(status_code=400, detail="Please enter a word.")

    word_row = db.query(models.Word).filter(models.Word.word == lookup_key).first()
    if not word_row:
        word_row = await fetch_and_cache_word(lookup_key, db, with_ai=False)

    if word_row.plain_meaning and word_row.example and word_row.memory_trick:
        print(f"[AI] Reusing saved help for '{lookup_key}'")
        return {
            "word": word_row.word,
            "plain_meaning": word_row.plain_meaning,
            "example": word_row.example,
            "memory_trick": word_row.memory_trick,
        }

    if not word_row.meaning:
        raise HTTPException(
            status_code=404,
            detail=f'No definition available to explain "{lookup_key}".',
        )

    try:
        ai_help = generate_word_help(
            word_row.word,
            word_row.meaning,
            word_row.part_of_speech,
        )
    except RuntimeError as exc:
        status = 503 if "missing" in str(exc).lower() else 502
        raise HTTPException(status_code=status, detail=str(exc))

    word_row.plain_meaning = ai_help["plain_meaning"]
    word_row.example = ai_help["example"]
    word_row.memory_trick = ai_help["memory_trick"]
    db.commit()
    db.refresh(word_row)

    return {
        "word": word_row.word,
        "plain_meaning": word_row.plain_meaning,
        "example": word_row.example,
        "memory_trick": word_row.memory_trick,
    }


@app.post("/api/history", response_model=schemas.HistoryResponse)
def add_history(payload: schemas.HistoryCreate, db: Session = Depends(get_db)):
    cleaned_word = payload.word.strip()
    if not cleaned_word:
        raise HTTPException(status_code=400, detail="Word cannot be empty.")

    entry = models.SearchHistory(word=cleaned_word)
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


@app.get("/api/history", response_model=list[str])
def get_history(db: Session = Depends(get_db)):
    rows = (
        db.query(models.SearchHistory)
        .order_by(models.SearchHistory.searched_at.desc(), models.SearchHistory.id.desc())
        .all()
    )

    unique_words = []
    seen = set()
    for row in rows:
        key = row.word.lower()
        if key not in seen:
            seen.add(key)
            unique_words.append(row.word)
        if len(unique_words) == 10:
            break

    return unique_words


@app.delete("/api/history")
def delete_history(db: Session = Depends(get_db)):
    db.query(models.SearchHistory).delete()
    db.commit()
    return {"message": "Search history cleared"}


@app.post("/api/activity", response_model=schemas.ActivityResponse)
def add_activity(payload: schemas.ActivityCreate, db: Session = Depends(get_db)):
    day = validate_day(payload.day)

    existing = db.query(models.ActiveDay).filter(models.ActiveDay.day == day).first()
    if existing:
        return existing

    entry = models.ActiveDay(day=day)
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


@app.get("/api/activity", response_model=list[str])
def get_activity(db: Session = Depends(get_db)):
    rows = db.query(models.ActiveDay).order_by(models.ActiveDay.day.asc()).all()
    return [row.day for row in rows]


@app.get("/api/deck", response_model=list[schemas.DeckCardResponse])
def get_deck(db: Session = Depends(get_db)):
    return db.query(models.DeckCard).order_by(models.DeckCard.id.asc()).all()


@app.post("/api/deck", response_model=schemas.DeckCardResponse)
def add_deck_card(payload: schemas.DeckCardCreate, db: Session = Depends(get_db)):
    word = payload.word.strip().lower()
    meaning = payload.meaning.strip()
    if not word or not meaning:
        raise HTTPException(
            status_code=400,
            detail="Both word and meaning are required.",
        )
    if payload.box < 0:
        raise HTTPException(status_code=400, detail="Box cannot be negative.")

    existing = db.query(models.DeckCard).filter(models.DeckCard.word == word).first()
    if existing:
        return existing

    today = date.today().isoformat()
    next_review = validate_day(payload.next_review, "next_review") if payload.next_review else today
    saved_on = validate_day(payload.saved_on, "saved_on") if payload.saved_on else today

    card = models.DeckCard(
        word=word,
        meaning=meaning,
        box=payload.box,
        next_review=next_review,
        saved_on=saved_on,
    )
    db.add(card)
    db.commit()
    db.refresh(card)
    return card


@app.put("/api/deck/{word}", response_model=schemas.DeckCardResponse)
def update_deck_card(
    word: str, payload: schemas.DeckCardUpdate, db: Session = Depends(get_db)
):
    lookup_key = word.strip().lower()
    if payload.box < 0:
        raise HTTPException(status_code=400, detail="Box cannot be negative.")

    next_review = validate_day(payload.next_review, "next_review")

    card = db.query(models.DeckCard).filter(models.DeckCard.word == lookup_key).first()
    if not card:
        raise HTTPException(
            status_code=404,
            detail=f'No card found in deck for "{lookup_key}"',
        )

    card.box = payload.box
    card.next_review = next_review
    db.commit()
    db.refresh(card)
    return card


@app.delete("/api/deck")
def delete_deck(db: Session = Depends(get_db)):
    db.query(models.DeckCard).delete()
    db.commit()
    return {"message": "Deck cleared"}


@app.delete("/api/deck/{word}")
def delete_deck_card(word: str, db: Session = Depends(get_db)):
    lookup_key = word.strip().lower()
    card = db.query(models.DeckCard).filter(models.DeckCard.word == lookup_key).first()
    if not card:
        raise HTTPException(
            status_code=404,
            detail=f'No card found in deck for "{lookup_key}"',
        )

    db.delete(card)
    db.commit()
    return {"message": f'Removed "{lookup_key}" from deck'}


def calculate_streak(days: list[str]) -> int:
    """Count consecutive active days ending today (or yesterday if today is missing)."""
    day_set = set(days)
    streak = 0
    cursor = date.today()

    if cursor.isoformat() not in day_set:
        cursor -= timedelta(days=1)

    while cursor.isoformat() in day_set:
        streak += 1
        cursor -= timedelta(days=1)

    return streak


@app.get("/api/profile", response_model=schemas.ProfileResponse)
def get_profile(db: Session = Depends(get_db)):
    today = date.today()
    cutoff = today - timedelta(days=6)
    cutoff_str = cutoff.isoformat()
    cutoff_dt = datetime.combine(cutoff, datetime.min.time())

    recent_searches = (
        db.query(models.SearchHistory)
        .filter(models.SearchHistory.searched_at >= cutoff_dt)
        .all()
    )
    words_searched_this_week = len({row.word.lower() for row in recent_searches})

    saved_this_week = (
        db.query(models.DeckCard)
        .filter(models.DeckCard.saved_on >= cutoff_str)
        .all()
    )
    words_saved_this_week = len(saved_this_week)
    # DeckCard does not store a review timestamp yet, so count cards saved this week that moved past box 0
    cards_reviewed_this_week = sum(1 for card in saved_this_week if card.box > 0)

    all_active_days = [row.day for row in db.query(models.ActiveDay).all()]
    study_days_this_week = sum(1 for day in all_active_days if day >= cutoff_str)
    current_streak = calculate_streak(all_active_days)
    total_active_days = len(all_active_days)

    most_active_weekday = None
    if total_active_days >= 3:
        weekdays = Counter(
            date.fromisoformat(day).strftime("%A") for day in all_active_days
        )
        most_active_weekday = weekdays.most_common(1)[0][0]

    return {
        "words_searched_this_week": words_searched_this_week,
        "words_saved_this_week": words_saved_this_week,
        "cards_reviewed_this_week": cards_reviewed_this_week,
        "study_days_this_week": study_days_this_week,
        "current_streak": current_streak,
        "total_active_days": total_active_days,
        "most_active_weekday": most_active_weekday,
    }


@app.get("/api/progress", response_model=schemas.ProgressResponse)
def get_my_progress(db: Session = Depends(get_db)):
    today = date.today()
    today_str = today.isoformat()
    today_dt = datetime.combine(today, datetime.min.time())
    cutoff = today - timedelta(days=6)
    cutoff_str = cutoff.isoformat()
    cutoff_dt = datetime.combine(cutoff, datetime.min.time())

    # Search history
    all_searches = (
        db.query(models.SearchHistory)
        .order_by(models.SearchHistory.searched_at.desc(), models.SearchHistory.id.desc())
        .all()
    )
    today_searches = [r for r in all_searches if r.searched_at >= today_dt]
    week_searches = [r for r in all_searches if r.searched_at >= cutoff_dt]

    # Deck cards
    all_cards = db.query(models.DeckCard).order_by(models.DeckCard.id.desc()).all()
    today_cards = [c for c in all_cards if c.saved_on == today_str]
    week_cards = [c for c in all_cards if c.saved_on >= cutoff_str]

    # Speaking & grammar correction sessions
    all_speeches = (
        db.query(models.SpeechSession)
        .order_by(models.SpeechSession.created_at.desc(), models.SpeechSession.id.desc())
        .all()
    )
    today_speeches = [s for s in all_speeches if s.practiced_on == today_str]
    week_speeches = [s for s in all_speeches if s.practiced_on >= cutoff_str]

    def _count_corrections(sessions: list[models.SpeechSession]) -> int:
        total = 0
        for s in sessions:
            try:
                total += len(json.loads(s.corrections_json or "[]"))
            except json.JSONDecodeError:
                pass
        return total

    # Active days & streak
    all_active_days = [row.day for row in db.query(models.ActiveDay).all()]
    study_days_week = sum(1 for d in all_active_days if d >= cutoff_str)
    current_streak = calculate_streak(all_active_days)
    total_active_days = len(all_active_days)
    most_active_weekday = None
    if total_active_days >= 3:
        weekdays = Counter(
            date.fromisoformat(d).strftime("%A") for d in all_active_days
        )
        most_active_weekday = weekdays.most_common(1)[0][0]

    # 7-day breakdown
    daily_breakdown = []
    for offset in range(6, -1, -1):
        d = today - timedelta(days=offset)
        d_str = d.isoformat()
        d_searches = sum(
            1 for r in week_searches if r.searched_at.date().isoformat() == d_str
        )
        d_saves = sum(1 for c in week_cards if c.saved_on == d_str)
        d_speeches = sum(1 for s in week_speeches if s.practiced_on == d_str)
        daily_breakdown.append(
            {
                "day": d_str,
                "label": d.strftime("%a"),
                "searches": d_searches,
                "saves": d_saves,
                "speeches": d_speeches,
            }
        )

    # Combined recent activity timeline (latest 20)
    feed = []
    for s in all_speeches[:10]:
        try:
            corr_count = len(json.loads(s.corrections_json or "[]"))
        except json.JSONDecodeError:
            corr_count = 0
        corr_label = f"{corr_count} correction" if corr_count == 1 else f"{corr_count} corrections"
        feed.append(
            {
                "sort_key": s.practiced_on,
                "id": f"speech-{s.id}",
                "type": "Speech & Grammar",
                "title": s.topic,
                "detail": f"Score {s.score}/100 · {corr_label}",
                "date": s.practiced_on,
            }
        )
    for c in all_cards[:10]:
        feed.append(
            {
                "sort_key": c.saved_on,
                "id": f"save-{c.id}",
                "type": "Saved Word",
                "title": c.word,
                "detail": f"Box {c.box}" if c.box > 0 else "New flashcard",
                "date": c.saved_on,
            }
        )
    for r in all_searches[:12]:
        d_str = r.searched_at.date().isoformat()
        feed.append(
            {
                "sort_key": d_str,
                "id": f"search-{r.id}",
                "type": "Word Search",
                "title": r.word,
                "detail": "Looked up meaning",
                "date": d_str,
            }
        )

    feed.sort(key=lambda item: item["sort_key"], reverse=True)
    recent_activity = [
        {k: v for k, v in item.items() if k != "sort_key"} for item in feed[:20]
    ]

    # Speech overview & detailed recent feedback for /progress
    speech_scores = [s.score for s in all_speeches]
    total_speeches = len(all_speeches)
    average_score = round(sum(speech_scores) / total_speeches) if total_speeches > 0 else 0
    latest_score = speech_scores[0] if total_speeches > 0 else None
    score_delta = (
        speech_scores[0] - speech_scores[1] if total_speeches >= 2 else None
    )

    recent_speeches = []
    for s in all_speeches[:8]:
        try:
            lacks_list = json.loads(s.lacks_json or "[]")
        except json.JSONDecodeError:
            lacks_list = []
        try:
            plan_list = json.loads(s.tomorrow_plan_json or "[]")
        except json.JSONDecodeError:
            plan_list = []
        recent_speeches.append(
            {
                "id": s.id,
                "topic": s.topic,
                "practiced_on": s.practiced_on,
                "score": s.score,
                "clarity_score": s.clarity_score or 0,
                "grammar_score": s.grammar_score or 0,
                "fluency_score": s.fluency_score or 0,
                "vocabulary_score": s.vocabulary_score or 0,
                "score_reason": s.score_reason or "",
                "top_lack": str(lacks_list[0]).strip() if lacks_list else "",
                "next_action": str(plan_list[0]).strip() if plan_list else "",
                "progress_vs_previous": s.progress_vs_previous or "",
            }
        )

    return {
        "today": today_str,
        "today_summary": {
            "words_searched": len({r.word.lower() for r in today_searches}),
            "words_saved": len(today_cards),
            "speeches_completed": len(today_speeches),
            "corrections_practiced": _count_corrections(today_speeches),
        },
        "week_summary": {
            "words_searched": len({r.word.lower() for r in week_searches}),
            "words_saved": len(week_cards),
            "cards_reviewed": sum(1 for c in week_cards if c.box > 0),
            "speeches_completed": len(week_speeches),
            "corrections_practiced": _count_corrections(week_speeches),
            "study_days": study_days_week,
            "current_streak": current_streak,
            "total_active_days": total_active_days,
            "most_active_weekday": most_active_weekday,
        },
        "daily_breakdown": daily_breakdown,
        "recent_activity": recent_activity,
        "speech_overview": {
            "total_speeches": total_speeches,
            "average_score": average_score,
            "latest_score": latest_score,
            "score_delta": score_delta,
        },
        "recent_speeches": recent_speeches,
    }


def get_excluded_words(db: Session, extra: str = "") -> set[str]:
    """Collect every word the user has searched, cached, saved, or already received as a random topic."""
    excluded = set()
    for row in db.query(models.SearchHistory.word).all():
        excluded.add(row[0].strip().lower())
    for row in db.query(models.Word.word).all():
        excluded.add(row[0].strip().lower())
    for row in db.query(models.DeckCard.word).all():
        excluded.add(row[0].strip().lower())
    for row in db.query(models.RandomTopicHistory.topic_key).all():
        excluded.add(row[0].strip().lower())
    for token in extra.split(","):
        cleaned = token.strip().lower()
        if cleaned:
            excluded.add(cleaned)
    return excluded


@app.get("/api/random-topics", response_model=list[schemas.RandomTopicItem])
def get_random_topics(
    count: int = 8,
    exclude: str = "",
    level: str = "advanced",
    ai_first: bool = False,
    db: Session = Depends(get_db),
):
    safe_count = max(1, min(count, 12))
    excluded = get_excluded_words(db, extra=exclude)
    topics = []

    if ai_first:
        try:
            generated = generate_random_topic(excluded, level=level)
            if generated["topic"].lower() not in excluded:
                topics.append(generated)
                excluded.add(generated["topic"].lower())
        except Exception as exc:
            print(f"[AI] ai_first random topic failed, falling back: {exc}")

    remaining = safe_count - len(topics)
    if remaining > 0:
        topics.extend(pick_unseen_topics(excluded, count=remaining))

    # If the curated list is exhausted, ask Groq to generate fresh unique topics
    if len(topics) < safe_count:
        local_excluded = set(excluded)
        for item in topics:
            local_excluded.add(item["topic"].lower())
        while len(topics) < safe_count:
            try:
                generated = generate_random_topic(local_excluded, level=level)
                if generated["topic"].lower() in local_excluded:
                    break
                topics.append(generated)
                local_excluded.add(generated["topic"].lower())
            except Exception as exc:
                print(f"[AI] Could not generate extra random topic: {exc}")
                break

    if not topics:
        raise HTTPException(
            status_code=404,
            detail="Could not find any new unvisited topics right now. Try again in a moment.",
        )

    return topics


@app.post("/api/random-topic/ai", response_model=schemas.RandomTopicItem)
def create_ai_random_topic(
    exclude: str = "",
    level: str = "advanced",
    db: Session = Depends(get_db),
):
    excluded = get_excluded_words(db, extra=exclude)
    try:
        return generate_random_topic(excluded, level=level)
    except RuntimeError as exc:
        fallback = pick_unseen_topics(excluded, count=1)
        if fallback:
            return fallback[0]
        raise HTTPException(status_code=503, detail=str(exc))


@app.get("/api/random-topics/history", response_model=list[schemas.RandomTopicHistoryItem])
def get_random_topic_history(limit: int = 100, db: Session = Depends(get_db)):
    safe_limit = max(1, min(limit, 200))
    rows = (
        db.query(models.RandomTopicHistory)
        .order_by(models.RandomTopicHistory.created_at.desc(), models.RandomTopicHistory.id.desc())
        .limit(safe_limit)
        .all()
    )
    recorded_topics = {
        row[0].strip().lower()
        for row in db.query(models.SpeechSession.topic).all()
        if row[0]
    }
    return [
        {
            "id": r.id,
            "topic": r.topic,
            "search_word": r.search_word,
            "kind": r.kind,
            "prompt": r.prompt,
            "level": r.level,
            "recorded": bool(r.recorded) or r.topic_key in recorded_topics,
            "created_on": r.created_on,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@app.post("/api/random-topics/history", response_model=schemas.RandomTopicHistoryItem)
def save_random_topic_history(
    payload: schemas.RandomTopicHistoryCreate,
    db: Session = Depends(get_db),
):
    topic = payload.topic.strip()
    if not topic:
        raise HTTPException(status_code=400, detail="Topic cannot be empty.")
    topic_key = topic.lower()

    existing = (
        db.query(models.RandomTopicHistory)
        .filter(models.RandomTopicHistory.topic_key == topic_key)
        .first()
    )
    if existing:
        return {
            "id": existing.id,
            "topic": existing.topic,
            "search_word": existing.search_word,
            "kind": existing.kind,
            "prompt": existing.prompt,
            "level": existing.level,
            "recorded": bool(existing.recorded),
            "created_on": existing.created_on,
            "created_at": existing.created_at,
        }

    row = models.RandomTopicHistory(
        topic_key=topic_key,
        topic=topic,
        search_word=payload.search_word.strip() or topic,
        kind=payload.kind.strip() or "Word",
        prompt=payload.prompt.strip() or f'Speak about "{topic}".',
        level=payload.level.strip() or "advanced",
        recorded=0,
        created_on=date.today().isoformat(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "topic": row.topic,
        "search_word": row.search_word,
        "kind": row.kind,
        "prompt": row.prompt,
        "level": row.level,
        "recorded": bool(row.recorded),
        "created_on": row.created_on,
        "created_at": row.created_at,
    }


@app.delete("/api/random-topics/history/{topic_id}")
def delete_random_topic_history_item(topic_id: int, db: Session = Depends(get_db)):
    row = (
        db.query(models.RandomTopicHistory)
        .filter(models.RandomTopicHistory.id == topic_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Topic history item not found.")
    db.delete(row)
    db.commit()
    return {"message": "Topic removed from history"}


def _serialize_speech(row: models.SpeechSession) -> dict:
    def _load(raw: str):
        try:
            return json.loads(raw or "[]")
        except json.JSONDecodeError:
            return []

    return {
        "id": row.id,
        "topic": row.topic,
        "duration_seconds": row.duration_seconds,
        "transcript": row.transcript,
        "corrected_text": row.corrected_text,
        "summary": row.summary or "",
        "corrections": _load(row.corrections_json),
        "filler_words": _load(row.filler_words_json),
        "unclear_words": _load(row.unclear_words_json),
        "vocabulary_gaps": _load(row.vocabulary_gaps_json),
        "strengths": _load(row.strengths_json),
        "lacks": _load(row.lacks_json),
        "tomorrow_plan": _load(row.tomorrow_plan_json),
        "progress_vs_previous": row.progress_vs_previous,
        "score": row.score,
        "clarity_score": row.clarity_score or 0,
        "grammar_score": row.grammar_score or 0,
        "fluency_score": row.fluency_score or 0,
        "vocabulary_score": row.vocabulary_score or 0,
        "score_reason": row.score_reason or "",
        "practiced_on": row.practiced_on,
        "created_at": row.created_at,
    }


@app.get("/api/speech/history", response_model=list[schemas.SpeechSessionResponse])
def get_speech_history(limit: int = 10, db: Session = Depends(get_db)):
    safe_limit = max(1, min(limit, 30))
    rows = (
        db.query(models.SpeechSession)
        .order_by(models.SpeechSession.created_at.desc(), models.SpeechSession.id.desc())
        .limit(safe_limit)
        .all()
    )
    return [_serialize_speech(r) for r in rows]


@app.post("/api/speech/analyze", response_model=schemas.SpeechSessionResponse)
def analyze_and_save_speech(
    payload: schemas.SpeechAnalyzeRequest,
    db: Session = Depends(get_db),
):
    topic = payload.topic.strip() or "Daily speaking practice"
    transcript = payload.transcript.strip()
    if len(transcript) < 8:
        raise HTTPException(
            status_code=400,
            detail="Please deliver a slightly longer speech (at least a few words) before analyzing.",
        )

    prev_row = (
        db.query(models.SpeechSession)
        .order_by(models.SpeechSession.created_at.desc(), models.SpeechSession.id.desc())
        .first()
    )
    prev_dict = _serialize_speech(prev_row) if prev_row else None

    try:
        feedback = analyze_speech(
            topic=topic,
            transcript=transcript,
            duration_seconds=max(0, payload.duration_seconds),
            previous_session=prev_dict,
            unclear_words=payload.unclear_words,
        )
    except RuntimeError as exc:
        status = 503 if "missing" in str(exc).lower() else 502
        raise HTTPException(status_code=status, detail=str(exc))

    row = models.SpeechSession(
        topic=topic,
        duration_seconds=max(0, payload.duration_seconds),
        transcript=transcript,
        corrected_text=feedback["corrected_text"],
        summary=feedback["summary"],
        corrections_json=json.dumps(feedback["corrections"]),
        filler_words_json=json.dumps(feedback["filler_words"]),
        unclear_words_json=json.dumps(feedback["unclear_words"]),
        vocabulary_gaps_json=json.dumps(feedback["vocabulary_gaps"]),
        strengths_json=json.dumps(feedback["strengths"]),
        lacks_json=json.dumps(feedback["lacks"]),
        tomorrow_plan_json=json.dumps(feedback["tomorrow_plan"]),
        progress_vs_previous=feedback["progress_vs_previous"],
        score=feedback["score"],
        clarity_score=feedback["clarity_score"],
        grammar_score=feedback["grammar_score"],
        fluency_score=feedback["fluency_score"],
        vocabulary_score=feedback["vocabulary_score"],
        score_reason=feedback["score_reason"],
        practiced_on=date.today().isoformat(),
    )
    db.add(row)

    # Mark matching random topic history item as recorded
    topic_hist = (
        db.query(models.RandomTopicHistory)
        .filter(models.RandomTopicHistory.topic_key == topic.lower())
        .first()
    )
    if topic_hist:
        topic_hist.recorded = 1

    # Also mark today as an active study day for the streak
    today_str = date.today().isoformat()
    if not db.query(models.ActiveDay).filter(models.ActiveDay.day == today_str).first():
        db.add(models.ActiveDay(day=today_str))

    db.commit()
    db.refresh(row)
    return _serialize_speech(row)


@app.post("/api/word/{word}/check-sentence", response_model=schemas.SentenceCheckResponse)
async def check_sentence_route(
    word: str,
    payload: schemas.SentenceCheckRequest,
    db: Session = Depends(get_db),
):
    lookup_key = word.strip().lower()
    sentence = payload.sentence.strip()
    if not sentence:
        raise HTTPException(status_code=400, detail="Please enter a sentence to check.")

    word_row = db.query(models.Word).filter(models.Word.word == lookup_key).first()
    if not word_row:
        word_row = await fetch_and_cache_word(lookup_key, db, with_ai=False)

    meaning = word_row.plain_meaning or word_row.meaning or ""
    try:
        return check_user_sentence(word_row.word, meaning, sentence)
    except RuntimeError as exc:
        status = 503 if "missing" in str(exc).lower() else 502
        raise HTTPException(status_code=status, detail=str(exc))


@app.post("/api/word/{word}/tones", response_model=schemas.ToneVariationsResponse)
async def get_word_tones(word: str, db: Session = Depends(get_db)):
    lookup_key = word.strip().lower()
    word_row = db.query(models.Word).filter(models.Word.word == lookup_key).first()
    if not word_row:
        word_row = await fetch_and_cache_word(lookup_key, db, with_ai=False)

    meaning = word_row.plain_meaning or word_row.meaning or ""
    try:
        tones = generate_tone_variations(word_row.word, meaning)
        return {"word": word_row.word, **tones}
    except RuntimeError as exc:
        status = 503 if "missing" in str(exc).lower() else 502
        raise HTTPException(status_code=status, detail=str(exc))


@app.post("/api/quiz/generate", response_model=schemas.QuizGenerateResponse)
def generate_quiz_route(db: Session = Depends(get_db)):
    cards = db.query(models.DeckCard).all()
    if len(cards) < 2:
        raise HTTPException(
            status_code=400,
            detail="Save at least 2 words in your deck to generate a smart quiz.",
        )

    words_data = [{"word": c.word, "meaning": c.meaning} for c in cards]
    try:
        questions = generate_smart_quiz(words_data)
        return {"questions": questions, "source": "ai"}
    except RuntimeError:
        # Clean deterministic fallback when AI is unavailable
        import random
        sample_cards = random.sample(cards, k=min(4, len(cards)))
        all_words = [c.word for c in cards]
        fallback_questions = []
        for card in sample_cards:
            distractors = [w for w in all_words if w != card.word]
            random.shuffle(distractors)
            options = [card.word, *distractors[:3]]
            random.shuffle(options)
            fallback_questions.append(
                {
                    "question": f'Which word matches this meaning: "{card.meaning}"?',
                    "options": options,
                    "answer": card.word,
                    "explanation": f'"{card.word}" means: {card.meaning}',
                }
            )
        return {"questions": fallback_questions, "source": "deck"}


@app.get("/api/recommendations", response_model=schemas.RecommendationsResponse)
def get_recommendations_route(db: Session = Depends(get_db)):
    tricky = [
        row.word
        for row in db.query(models.DeckCard).filter(models.DeckCard.box == 0).all()
    ]
    recent = [
        row.word
        for row in db.query(models.SearchHistory)
        .order_by(models.SearchHistory.searched_at.desc())
        .limit(10)
        .all()
    ]
    if not tricky and not recent:
        return {
            "focus_note": "Search and save a few words first to unlock personalized AI recommendations.",
            "recommendations": [],
        }

    try:
        return generate_recommendations(tricky, recent)
    except RuntimeError as exc:
        status = 503 if "missing" in str(exc).lower() else 502
        raise HTTPException(status_code=status, detail=str(exc))


def hash_password(password: str, salt_hex: str) -> str:
    """Hash a password with scrypt using a per-user salt."""
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=bytes.fromhex(salt_hex),
        n=16384,
        r=8,
        p=1,
    )
    return digest.hex()


@app.post("/api/auth/register", response_model=schemas.UserResponse)
def register_user(payload: schemas.UserRegister, db: Session = Depends(get_db)):
    name = payload.name.strip()
    email = payload.email.strip().lower()
    password = payload.password

    if not name:
        raise HTTPException(status_code=400, detail="Please enter your name.")
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if len(password) < 6:
        raise HTTPException(
            status_code=400,
            detail="Password must be at least 6 characters.",
        )

    existing = db.query(models.User).filter(models.User.email == email).first()
    if existing:
        raise HTTPException(
            status_code=400,
            detail="An account with this email already exists.",
        )

    salt_hex = secrets.token_hex(16)
    user = models.User(
        name=name,
        email=email,
        password_hash=hash_password(password, salt_hex),
        password_salt=salt_hex,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@app.post("/api/auth/login", response_model=schemas.UserResponse)
def login_user(payload: schemas.UserLogin, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    password = payload.password

    user = db.query(models.User).filter(models.User.email == email).first()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    candidate_hash = hash_password(password, user.password_salt)
    if not hmac.compare_digest(candidate_hash, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    return user
