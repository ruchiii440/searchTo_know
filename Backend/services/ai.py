import json
import os
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from groq import Groq

ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=ENV_PATH)

MODEL_NAME = "qwen/qwen3.8-27b"
REQUEST_TIMEOUT_SECONDS = 20.0


def _strip_code_fences(text: str) -> str:
    """Remove optional markdown code fences around a JSON response."""
    cleaned = text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        lines = lines[1:] if len(lines) > 1 else lines
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        cleaned = "\n".join(lines).strip()
    return cleaned


def _call_groq_json(prompt: str, max_tokens: int = 350, temperature: float = 0.3) -> dict:
    """Shared Groq helper that requests and parses JSON safely."""
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError(
            "GROQ_API_KEY is missing. Add it to Backend/.env and restart the server."
        )

    try:
        client = Groq(api_key=api_key, timeout=REQUEST_TIMEOUT_SECONDS)
        response = client.chat.completions.create(
            model=MODEL_NAME,
            temperature=temperature,
            max_tokens=max_tokens,
            reasoning_effort="none",
            response_format={"type": "json_object"},
            messages=[{"role": "user", "content": prompt}],
        )
    except Exception as exc:
        raise RuntimeError(f"AI request failed: {exc}") from exc

    raw_text = (response.choices[0].message.content or "").strip()
    cleaned = _strip_code_fences(raw_text)

    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise RuntimeError("AI returned an unreadable response.") from exc

    if not isinstance(parsed, dict):
        raise RuntimeError("AI response must be a JSON object.")

    return parsed


def generate_word_help(
    word: str,
    meaning: str,
    part_of_speech: Optional[str] = None,
) -> dict:
    """Generate plain_meaning, example, and memory_trick JSON using Groq."""
    pos_label = f" ({part_of_speech})" if part_of_speech else ""
    prompt = (
        f'Help a beginner understand the English word "{word}"{pos_label}.\n'
        f'Dictionary meaning: "{meaning}"\n\n'
        "Return ONLY valid JSON with no preamble or code fences, using exactly these three string keys:\n"
        '- "plain_meaning": one simple sentence under 20 words.\n'
        '- "example": one short sentence using the word naturally.\n'
        '- "memory_trick": a short tip to remember the word, under 30 words.'
    )

    parsed = _call_groq_json(prompt, max_tokens=200, temperature=0.3)
    plain_meaning = str(parsed.get("plain_meaning", "")).strip()
    example = str(parsed.get("example", "")).strip()
    memory_trick = str(parsed.get("memory_trick", "")).strip()

    if not plain_meaning or not example or not memory_trick:
        raise RuntimeError("AI response was missing required fields.")

    print(f"[AI] Generated help for '{word}'")
    return {
        "plain_meaning": plain_meaning,
        "example": example,
        "memory_trick": memory_trick,
    }


def explain_phrase(phrase: str) -> dict:
    """Explain any word, idiom, Latin expression, or foreign loanword used worldwide."""
    prompt = (
        f'Explain the word, idiom, Latin phrase, or global expression "{phrase}" clearly for a learner.\n'
        "It may come from English, Latin, French, German, Greek, Spanish, Italian, Japanese, Sanskrit, legal/scientific usage, history, or literature.\n\n"
        "Return ONLY valid JSON with these exact keys:\n"
        '- "origin_language": short origin label such as "Latin", "French", "German", "Greek", or "English".\n'
        '- "literal_meaning": literal word-for-word translation if non-English/idiomatic, or empty string "".\n'
        '- "pronunciation_hint": simple phonetic spelling like "KAR-pay DEE-em" or "KWID proh KWOH".\n'
        '- "overall_meaning": clear 1 to 2 sentence meaning of the entire word or phrase.\n'
        '- "plain_meaning": one simple sentence under 20 words summarizing it.\n'
        '- "examples": array of 2 natural example sentences using the exact word or phrase.\n'
        '- "memory_trick": one short tip to remember it (under 30 words).\n'
        '- "word_breakdown": array covering each important word or root (1 to 4 items), '
        'each object having "word", "part_of_speech", "meaning" (clear definition or Latin/origin root meaning), and "example" (one short sentence).'
    )

    parsed = _call_groq_json(prompt, max_tokens=760, temperature=0.3)

    overall_meaning = str(parsed.get("overall_meaning", "")).strip()
    plain_meaning = str(parsed.get("plain_meaning", "")).strip()
    memory_trick = str(parsed.get("memory_trick", "")).strip()
    origin_language = str(parsed.get("origin_language", "")).strip() or None
    literal_meaning = str(parsed.get("literal_meaning", "")).strip() or None
    pronunciation_hint = str(parsed.get("pronunciation_hint", "")).strip() or None
    raw_examples = parsed.get("examples") or []
    examples = [str(e).strip() for e in raw_examples if str(e).strip()][:2]

    breakdown = []
    for item in parsed.get("word_breakdown") or []:
        if not isinstance(item, dict):
            continue
        w = str(item.get("word", "")).strip()
        pos = str(item.get("part_of_speech", "")).strip() or None
        meaning = str(item.get("meaning", "")).strip()
        ex = str(item.get("example", "")).strip() or None
        if w and meaning:
            breakdown.append(
                {
                    "word": w,
                    "part_of_speech": pos,
                    "meaning": meaning,
                    "example": ex,
                }
            )

    if not overall_meaning:
        raise RuntimeError("AI response did not include phrase meaning.")

    print(f"[AI] Explained '{phrase}' (origin={origin_language}, {len(breakdown)} parts)")
    return {
        "overall_meaning": overall_meaning,
        "plain_meaning": plain_meaning or overall_meaning,
        "examples": examples,
        "memory_trick": memory_trick or None,
        "word_breakdown": breakdown,
        "origin_language": origin_language,
        "literal_meaning": literal_meaning,
        "pronunciation_hint": pronunciation_hint,
    }


TOPIC_THEMES = [
    "clarity of thought and sharp focus",
    "curiosity, wonder, and learning",
    "honest communication and persuasion",
    "human psychology and inner calm",
    "wise judgment and decision-making",
    "resilience, patience, and self-control",
    "storytelling, memory, and expression",
    "nature, beauty, and careful observation",
    "character, kindness, and integrity",
    "creativity, discovery, and fresh perspective",
]


def generate_random_topic(excluded: set[str], level: str = "advanced") -> dict:
    """Ask Groq for one fresh, clear-minded English word (~85%) or occasional English idiom (~15%), avoiding Latin phrases."""
    import random

    want_phrase = random.random() < 0.15

    if want_phrase:
        level_guide = {
            "intermediate": "practical, natural English idiom (2 to 4 words)",
            "ielts": "crisp academic or formal English expression (2 to 4 words)",
            "advanced": "vivid, refined English idiom (2 to 4 words)",
        }.get(level.lower(), "refined English idiom (2 to 4 words)")
        type_instruction = (
            f"Suggest ONE {level_guide} related to {{theme}}.\n"
            'Set "kind" to "Phrase".\n'
        )
    else:
        level_guide = {
            "intermediate": "single useful, expressive intermediate-level (B2) English word",
            "ielts": "single strong academic or IELTS Band 7-8 English word",
            "advanced": "single distinctive, meaningful, clear-minded English word (C1-C2) that curious readers love to discover",
        }.get(level.lower(), "single distinctive, meaningful English word")
        type_instruction = (
            f"Suggest ONE {level_guide} related to {{theme}}.\n"
            'It MUST be ONE single English word (no spaces, no hyphens unless standard).\n'
            'Set "kind" to "Word".\n'
        )

    normalized_excluded = {w.strip().lower() for w in excluded if w and w.strip()}
    last_error = "AI topic response was missing required fields."

    for attempt in range(3):
        theme = random.choice(TOPIC_THEMES)
        avoid_list = sorted(normalized_excluded)
        if len(avoid_list) > 80:
            avoid_list = random.sample(avoid_list, 80)
        avoid_sample = ", ".join(avoid_list) or "none"

        prompt = (
            type_instruction.format(theme=theme)
            + "STRICTLY DO NOT suggest Latin phrases (no carpe diem, quid pro quo, status quo, ad hoc, tabula rasa, de facto, etc.) or foreign phrases.\n"
            + "STRICTLY avoid plain everyday words like courage, drive, happy, spark, honest, calm, focus, thrive, or journey.\n"
            + f"You MUST NOT pick any word or phrase from this forbidden list: {avoid_sample}\n\n"
            + "Return ONLY valid JSON with no preamble or code fences, using exactly these four string keys:\n"
            + '- "topic": the single English word (or short English phrase if requested).\n'
            + '- "search_word": the exact word (or phrase).\n'
            + '- "kind": either "Word" or "Phrase".\n'
            + '- "prompt": one clear, thoughtful speaking question under 18 words using the topic.'
        )

        parsed = _call_groq_json(prompt, max_tokens=170, temperature=0.95)
        topic = str(parsed.get("topic", "")).strip()
        search_word_raw = str(parsed.get("search_word", "")).strip()
        search_word = search_word_raw or topic
        # Enforce single-word preference if we asked for a Word
        if not want_phrase and len(topic.split()) > 1:
            last_error = f"AI returned a multi-word phrase ('{topic}') when a single word was requested."
            continue
        kind = "Phrase" if len(topic.split()) > 1 else "Word"
        speaking_prompt = str(parsed.get("prompt", "")).strip()

        if not topic or not speaking_prompt:
            last_error = "AI topic response was missing required fields."
            continue

        if topic.lower() in normalized_excluded:
            normalized_excluded.add(topic.lower())
            last_error = f"AI suggested an already visited topic ('{topic}')."
            continue

        print(f"[AI] Generated random topic '{topic}' (kind={kind}, level={level}, attempt={attempt + 1})")
        return {
            "topic": topic,
            "search_word": search_word,
            "kind": kind,
            "prompt": speaking_prompt,
        }

    raise RuntimeError(last_error)


FILLER_PATTERNS = [
    "um",
    "uh",
    "er",
    "ah",
    "umm",
    "uhh",
    "like",
    "you know",
    "i mean",
    "basically",
    "actually",
    "literally",
    "kind of",
    "sort of",
]


def detect_filler_words(transcript: str) -> list[str]:
    """Count common filler words and repeated adjacent words (possible mumbling/stuttering)."""
    import re

    lower = transcript.lower()
    notes = []

    for phrase in FILLER_PATTERNS:
        count = len(re.findall(rf"\b{re.escape(phrase)}\b", lower))
        if count > 0:
            notes.append(f'"{phrase}" ({count}x)')

    words = re.findall(r"\b[a-z']+\b", lower)
    repeats = set()
    for i in range(1, len(words)):
        if words[i] == words[i - 1] and len(words[i]) > 1:
            repeats.add(words[i])
    for w in sorted(repeats)[:5]:
        notes.append(f'repeated word "{w}"')

    return notes


def analyze_speech(
    topic: str,
    transcript: str,
    duration_seconds: int = 0,
    previous_session: Optional[dict] = None,
    unclear_words: Optional[list[str]] = None,
) -> dict:
    """Analyze a spoken transcript using a fair 4-part rubric (clarity, grammar, fluency, vocabulary)."""
    detected_fillers = detect_filler_words(transcript)
    filler_hint = ", ".join(detected_fillers) if detected_fillers else "none detected automatically"
    unclear_clean = [w.strip() for w in (unclear_words or []) if w and w.strip()][:12]
    unclear_hint = ", ".join(unclear_clean) if unclear_clean else "none flagged by microphone"

    prev_context = "None yet (this is the user's very first recorded speech)."
    if previous_session:
        prev_lacks = ", ".join(previous_session.get("lacks", [])[:4]) or "none noted"
        prev_fillers = ", ".join(previous_session.get("filler_words", [])[:4]) or "none"
        prev_context = (
            f'Previous session ({previous_session.get("practiced_on", "earlier")}): '
            f'topic="{previous_session.get("topic", "")}", '
            f'score={previous_session.get("score", 0)}/100 '
            f'(clarity={previous_session.get("clarity_score", 0)}, '
            f'grammar={previous_session.get("grammar_score", 0)}, '
            f'fluency={previous_session.get("fluency_score", 0)}, '
            f'vocabulary={previous_session.get("vocabulary_score", 0)}), '
            f'previous fillers=[{prev_fillers}], '
            f'previous lacks=[{prev_lacks}], '
            f'previous transcript excerpt="{previous_session.get("transcript", "")[:260]}"'
        )

    prompt = (
        "You are a fair, encouraging English speaking coach reviewing a learner's SPOKEN transcript.\n"
        "IMPORTANT SCORING RULES:\n"
        "- This text came from live speech recognition (voice-to-text), so NEVER penalize missing punctuation, capitalization, or small accent mis-transcriptions.\n"
        "- Score honestly across the FULL 0-25 range for each category (do NOT cluster every learner around 40/100):\n"
        "  * 18-25 = clear, understandable, effective communication with minor flaws\n"
        "  * 12-17 = understandable with noticeable grammar, fluency, or vocabulary gaps\n"
        "  * 6-11  = fragmented or very short speech with frequent errors\n"
        "  * 0-5   = almost no meaningful speech\n"
        f'Topic: "{topic}"\n'
        f"Duration: {duration_seconds} seconds\n"
        f"Word count: {len(transcript.split())}\n"
        f"Detected filler words / repeats: {filler_hint}\n"
        f"Low-confidence (possibly unclearly pronounced) words: {unclear_hint}\n"
        f'Transcript: "{transcript}"\n\n'
        f"Comparison data: {prev_context}\n\n"
        "Return ONLY valid JSON with these exact keys:\n"
        '- "clarity_score": integer 0 to 25 (how clearly the message comes across).\n'
        '- "grammar_score": integer 0 to 25 (verb tense, articles, sentence structure; ignore missing commas/periods).\n'
        '- "fluency_score": integer 0 to 25 (flow, pacing, low fillers and restarts).\n'
        '- "vocabulary_score": integer 0 to 25 (word variety and relevance to the topic).\n'
        '- "score_reason": 1 plain sentence explaining WHY this exact total score was given for this specific speech.\n'
        '- "summary": 2 concise sentences summarizing what they actually spoke about and their overall delivery.\n'
        '- "corrected_text": a natural, corrected version of the full speech keeping their exact ideas.\n'
        '- "corrections": array of 1 to 5 objects with "original", "corrected", and "reason" '
        "(cover grammar, word structure, sentence making, and awkward phrasing from THIS speech).\n"
        '- "filler_words": array of short strings listing filler words, hesitations, or repeated phrases found.\n'
        '- "vocabulary_gaps": array of 2 to 4 short strings like \'"good" -> "compelling" or "effective"\' showing stronger choices.\n'
        '- "strengths": array of 2 short strings about what the speaker did well in THIS speech.\n'
        '- "lacks": array of 2 to 4 specific areas needing improvement in THIS exact speech (quote their words when helpful).\n'
        '- "tomorrow_plan": array of 2 to 3 concrete, practical drills specifically for THIS topic and their exact errors.\n'
        '- "progress_vs_previous": 1 to 2 honest, encouraging sentences comparing today against the previous session '
        "(mentioning exact changes in score, clarity, grammar, fillers, or vocabulary; or setting a clear baseline if first speech)."
    )

    parsed = _call_groq_json(prompt, max_tokens=1100, temperature=0.35)

    corrections = []
    for item in parsed.get("corrections") or []:
        if not isinstance(item, dict):
            continue
        orig = str(item.get("original", "")).strip()
        corr = str(item.get("corrected", "")).strip()
        reason = str(item.get("reason", "")).strip()
        if orig and corr:
            corrections.append({"original": orig, "corrected": corr, "reason": reason})

    def _clean_list(val) -> list[str]:
        if not isinstance(val, list):
            return []
        return [str(x).strip() for x in val if str(x).strip()][:6]

    def _clamp_sub(val, default=14) -> int:
        try:
            return max(0, min(25, int(val)))
        except (TypeError, ValueError):
            return default

    clarity_score = _clamp_sub(parsed.get("clarity_score"))
    grammar_score = _clamp_sub(parsed.get("grammar_score"))
    fluency_score = _clamp_sub(parsed.get("fluency_score"))
    vocabulary_score = _clamp_sub(parsed.get("vocabulary_score"))
    score = clarity_score + grammar_score + fluency_score + vocabulary_score

    ai_fillers = _clean_list(parsed.get("filler_words"))
    merged_fillers = list(dict.fromkeys(detected_fillers + ai_fillers))[:8]

    score_reason = str(parsed.get("score_reason", "")).strip() or (
        f"Clarity {clarity_score}/25, Grammar {grammar_score}/25, Fluency {fluency_score}/25, Vocabulary {vocabulary_score}/25."
    )
    summary = str(parsed.get("summary", "")).strip() or (
        f'You spoke for {duration_seconds} seconds on "{topic}". Review the corrections below to sharpen clarity.'
    )
    corrected_text = str(parsed.get("corrected_text", transcript)).strip() or transcript
    progress = str(parsed.get("progress_vs_previous", "")).strip() or (
        "Great start! This speech sets your baseline so your next speech can measure exact improvement."
    )

    print(
        f"[AI] Analyzed speech for '{topic}' "
        f"(score={score} [{clarity_score}/{grammar_score}/{fluency_score}/{vocabulary_score}], fillers={len(merged_fillers)}, unclear={len(unclear_clean)})"
    )
    return {
        "score": score,
        "clarity_score": clarity_score,
        "grammar_score": grammar_score,
        "fluency_score": fluency_score,
        "vocabulary_score": vocabulary_score,
        "score_reason": score_reason,
        "summary": summary,
        "corrected_text": corrected_text,
        "corrections": corrections,
        "filler_words": merged_fillers,
        "unclear_words": unclear_clean,
        "vocabulary_gaps": _clean_list(parsed.get("vocabulary_gaps")),
        "strengths": _clean_list(parsed.get("strengths")),
        "lacks": _clean_list(parsed.get("lacks")),
        "tomorrow_plan": _clean_list(parsed.get("tomorrow_plan")),
        "progress_vs_previous": progress,
    }


def check_user_sentence(word: str, meaning: str, sentence: str) -> dict:
    """Check whether the user used a word accurately in their own sentence."""
    prompt = (
        f'Check if a learner used the English word "{word}" accurately in their sentence.\n'
        f'Meaning: "{meaning}"\n'
        f'Learner sentence: "{sentence}"\n\n'
        "Return ONLY valid JSON with these exact keys:\n"
        '- "is_correct": boolean (true if the word and grammar are natural and accurate).\n'
        '- "feedback": one or two clear, encouraging sentences explaining what works or what needs fixing.\n'
        '- "improved_sentence": a polished, natural version of their sentence.\n'
        '- "tip": one short usage tip under 20 words.'
    )

    parsed = _call_groq_json(prompt, max_tokens=260, temperature=0.3)
    print(f"[AI] Checked sentence for '{word}'")
    return {
        "is_correct": bool(parsed.get("is_correct", False)),
        "feedback": str(parsed.get("feedback", "")).strip() or "Good effort practicing this word.",
        "improved_sentence": str(parsed.get("improved_sentence", sentence)).strip() or sentence,
        "tip": str(parsed.get("tip", "")).strip() or f'Try reading your sentence aloud using "{word}".',
    }


def generate_tone_variations(word: str, meaning: str) -> dict:
    """Show how a word sounds across casual chat, formal writing, and an interview."""
    prompt = (
        f'Show how to use the word "{word}" (meaning: "{meaning}") in three everyday contexts.\n\n'
        "Return ONLY valid JSON with exactly these three string keys:\n"
        '- "casual": one natural sentence for casual chat with a friend.\n'
        '- "formal": one crisp sentence for formal writing or an email.\n'
        '- "interview": one strong sentence suitable for a job or college interview.'
    )

    parsed = _call_groq_json(prompt, max_tokens=260, temperature=0.4)
    casual = str(parsed.get("casual", "")).strip()
    formal = str(parsed.get("formal", "")).strip()
    interview = str(parsed.get("interview", "")).strip()
    if not casual or not formal or not interview:
        raise RuntimeError("AI response was missing tone examples.")

    print(f"[AI] Generated tone variations for '{word}'")
    return {"casual": casual, "formal": formal, "interview": interview}


def generate_smart_quiz(words_with_meanings: list[dict]) -> list[dict]:
    """Generate 4 fill-in-the-blank or scenario multiple-choice questions."""
    word_list = "\n".join(
        f'- {item["word"]}: {item["meaning"]}' for item in words_with_meanings[:8]
    )
    prompt = (
        "Create 4 smart multiple-choice vocabulary questions (mix of fill-in-the-blank and short real-world scenarios) "
        f"using these learner words:\n{word_list}\n\n"
        "Return ONLY valid JSON with key \"questions\" containing an array of 4 objects. Each object must have:\n"
        '- "question": the question or sentence with a blank "____".\n'
        '- "options": array of 4 distinct word choices (including the exact answer).\n'
        '- "answer": the exact correct word string from options.\n'
        '- "explanation": one short sentence explaining why that word fits best.'
    )

    parsed = _call_groq_json(prompt, max_tokens=700, temperature=0.4)
    questions = []
    for item in parsed.get("questions") or []:
        if not isinstance(item, dict):
            continue
        question = str(item.get("question", "")).strip()
        options = [str(o).strip() for o in (item.get("options") or []) if str(o).strip()]
        answer = str(item.get("answer", "")).strip()
        explanation = str(item.get("explanation", "")).strip()
        if question and len(options) >= 2 and answer in options:
            questions.append(
                {
                    "question": question,
                    "options": options[:4],
                    "answer": answer,
                    "explanation": explanation,
                }
            )
    if not questions:
        raise RuntimeError("AI did not return valid quiz questions.")

    print(f"[AI] Generated {len(questions)} smart quiz questions")
    return questions


def generate_recommendations(tricky_words: list[str], recent_words: list[str]) -> dict:
    """Recommend related words and explain why tricky words are easy to mix up."""
    tricky_str = ", ".join(tricky_words[:8]) or "none yet"
    recent_str = ", ".join(recent_words[:8]) or "none yet"
    prompt = (
        "You are an English vocabulary coach.\n"
        f"Tricky words the learner is still learning (box 0): {tricky_str}\n"
        f"Recent searches: {recent_str}\n\n"
        "Return ONLY valid JSON with:\n"
        '- "focus_note": 1 to 2 plain sentences explaining what makes the tricky words hard or how to lock them in.\n'
        '- "recommendations": array of 4 objects, each with "word" (one fresh English word NOT in either list above) '
        'and "reason" (under 15 words explaining why it pairs well with their current words).'
    )

    parsed = _call_groq_json(prompt, max_tokens=420, temperature=0.5)
    recs = []
    for item in parsed.get("recommendations") or []:
        if not isinstance(item, dict):
            continue
        word = str(item.get("word", "")).strip()
        reason = str(item.get("reason", "")).strip()
        if word and reason:
            recs.append({"word": word, "reason": reason})

    print(f"[AI] Generated {len(recs)} adaptive recommendations")
    return {
        "focus_note": str(parsed.get("focus_note", "")).strip()
        or "Review your box-0 cards in short sessions and use each word in one sentence.",
        "recommendations": recs[:4],
    }
