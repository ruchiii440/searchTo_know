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
    """Explain a multi-word phrase plus each important word inside it."""
    prompt = (
        f'Explain the English phrase or expression "{phrase}" clearly for a learner.\n\n'
        "Return ONLY valid JSON with these exact keys:\n"
        '- "overall_meaning": clear 1 to 2 sentence meaning of the entire phrase.\n'
        '- "plain_meaning": one simple sentence under 20 words summarizing the phrase.\n'
        '- "examples": array of 2 natural example sentences using the exact phrase.\n'
        '- "memory_trick": one short tip to remember the phrase (under 30 words).\n'
        '- "word_breakdown": array covering each important word in the phrase (2 to 4 items), '
        'each object having "word", "part_of_speech", "meaning" (clear definition), and "example" (one short sentence).'
    )

    parsed = _call_groq_json(prompt, max_tokens=700, temperature=0.3)

    overall_meaning = str(parsed.get("overall_meaning", "")).strip()
    plain_meaning = str(parsed.get("plain_meaning", "")).strip()
    memory_trick = str(parsed.get("memory_trick", "")).strip()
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

    print(f"[AI] Explained phrase '{phrase}' ({len(breakdown)} words broken down)")
    return {
        "overall_meaning": overall_meaning,
        "plain_meaning": plain_meaning or overall_meaning,
        "examples": examples,
        "memory_trick": memory_trick or None,
        "word_breakdown": breakdown,
    }


def generate_random_topic(excluded: set[str], level: str = "advanced") -> dict:
    """Ask Groq for one fresh uncommon word or phrase at the requested level."""
    avoid_sample = ", ".join(sorted(excluded)[:40]) or "none"
    level_guide = {
        "intermediate": "useful intermediate-level (B2) vocabulary or a practical idiom",
        "ielts": "strong academic/IELTS Band 7-8 vocabulary or a crisp formal phrase",
        "advanced": "distinctive, higher-standard literary or precise vocabulary (C1-C2) or a refined idiom",
    }.get(level.lower(), "distinctive, higher-standard vocabulary or a refined idiom")

    prompt = (
        f"Suggest ONE {level_guide} that most learners do not use every day.\n"
        "STRICTLY avoid common everyday words like courage, drive, happy, spark, honest, calm, focus, thrive, or journey.\n"
        f"Also do NOT pick any of these words: {avoid_sample}\n\n"
        "Return ONLY valid JSON with no preamble or code fences, using exactly these four string keys:\n"
        '- "topic": the word or refined phrase (1 to 4 words).\n'
        '- "search_word": one single dictionary word from or closely matching the topic.\n'
        '- "kind": either "Word" or "Phrase".\n'
        '- "prompt": one thought-provoking speaking question under 18 words using the topic.'
    )

    parsed = _call_groq_json(prompt, max_tokens=160, temperature=0.8)
    topic = str(parsed.get("topic", "")).strip()
    search_word_raw = str(parsed.get("search_word", "")).strip().split()
    search_word = search_word_raw[0].lower() if search_word_raw else topic.split()[0].lower()
    kind = "Phrase" if str(parsed.get("kind", "")).strip().lower() == "phrase" else "Word"
    speaking_prompt = str(parsed.get("prompt", "")).strip()

    if not topic or not search_word or not speaking_prompt:
        raise RuntimeError("AI topic response was missing required fields.")
    if topic.lower() in excluded or search_word in excluded:
        raise RuntimeError("AI suggested an already visited word.")

    print(f"[AI] Generated random topic '{topic}' (level={level})")
    return {
        "topic": topic,
        "search_word": search_word,
        "kind": kind,
        "prompt": speaking_prompt,
    }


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
) -> dict:
    """Analyze a spoken transcript for summary, fillers/mumbling, vocabulary gaps, grammar, structure, lacks, tomorrow plan, and progress."""
    detected_fillers = detect_filler_words(transcript)
    filler_hint = ", ".join(detected_fillers) if detected_fillers else "none detected automatically"

    prev_context = "None yet (this is the user's very first recorded speech)."
    if previous_session:
        prev_lacks = ", ".join(previous_session.get("lacks", [])[:4]) or "none noted"
        prev_fillers = ", ".join(previous_session.get("filler_words", [])[:4]) or "none"
        prev_context = (
            f'Previous session ({previous_session.get("practiced_on", "earlier")}): '
            f'topic="{previous_session.get("topic", "")}", '
            f'score={previous_session.get("score", 0)}/100, '
            f'previous fillers=[{prev_fillers}], '
            f'previous lacks=[{prev_lacks}], '
            f'previous transcript excerpt="{previous_session.get("transcript", "")[:260]}"'
        )

    prompt = (
        "You are a clear, encouraging English speaking coach reviewing a learner's spoken transcript.\n"
        f'Topic: "{topic}"\n'
        f"Duration: {duration_seconds} seconds\n"
        f'Detected filler words / repeats: {filler_hint}\n'
        f'Transcript: "{transcript}"\n\n'
        f"Comparison data: {prev_context}\n\n"
        "Return ONLY valid JSON with these exact keys:\n"
        '- "score": integer 0 to 100 estimating clarity, grammar, fluency, and vocabulary.\n'
        '- "summary": 2 concise sentences summarizing what they spoke about and their overall delivery.\n'
        '- "corrected_text": a natural, corrected version of the full speech keeping their ideas.\n'
        '- "corrections": array of 1 to 5 objects with "original", "corrected", and "reason" '
        "(cover grammar, word structure, sentence making, and awkward phrasing).\n"
        '- "filler_words": array of short strings listing filler words, hesitations, or signs of mumbling/unclear phrasing found.\n'
        '- "vocabulary_gaps": array of 2 to 4 short strings like \'"good" -> "compelling" or "effective"\' showing stronger word choices.\n'
        '- "strengths": array of 2 short strings about what the speaker did well today.\n'
        '- "lacks": array of 2 to 4 short areas needing improvement (grammar, word structure, sentence making, filler words, vocabulary gap, pacing).\n'
        '- "tomorrow_plan": array of 2 to 3 concrete speaking drills for tomorrow.\n'
        '- "progress_vs_previous": 1 to 2 honest, encouraging sentences comparing today against the previous session '
        "(specifically mentioning what improved in score, grammar, fillers, or vocabulary; or setting a baseline if first speech)."
    )

    parsed = _call_groq_json(prompt, max_tokens=900, temperature=0.35)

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

    try:
        score = max(0, min(100, int(parsed.get("score", 65))))
    except (TypeError, ValueError):
        score = 65

    ai_fillers = _clean_list(parsed.get("filler_words"))
    merged_fillers = list(dict.fromkeys(detected_fillers + ai_fillers))[:8]

    summary = str(parsed.get("summary", "")).strip() or (
        f'You spoke for {duration_seconds} seconds on "{topic}". Review the corrections below to sharpen clarity.'
    )
    corrected_text = str(parsed.get("corrected_text", transcript)).strip() or transcript
    progress = str(parsed.get("progress_vs_previous", "")).strip() or (
        "Great start! This speech sets your baseline so tomorrow we can measure your progress."
    )

    print(f"[AI] Analyzed speech for topic '{topic}' (score={score}, fillers={len(merged_fillers)})")
    return {
        "score": score,
        "summary": summary,
        "corrected_text": corrected_text,
        "corrections": corrections,
        "filler_words": merged_fillers,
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
