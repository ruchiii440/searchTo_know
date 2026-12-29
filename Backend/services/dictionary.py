import re
from typing import Optional
from urllib.parse import quote

import httpx

DICTIONARY_API_URL = "https://api.dictionaryapi.dev/api/v2/entries/en"
WIKTIONARY_API_URL = "https://en.wiktionary.org/api/rest_v1/page/definition"
WIKIPEDIA_SUMMARY_URL = "https://en.wikipedia.org/api/rest_v1/page/summary"
REQUEST_HEADERS = {"User-Agent": "SearchToKnow/1.0 (vocabulary learning app)"}


def _strip_html(text: str) -> str:
    """Remove simple HTML tags returned by Wiktionary definitions."""
    return re.sub(r"<[^>]+>", "", text or "").strip()


async def fetch_word(word: str) -> Optional[dict]:
    """Fetch a word from the public dictionary API and return its first entry."""
    url = f"{DICTIONARY_API_URL}/{quote(word.strip(), safe='')}"

    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(url)

    if response.status_code == 404:
        return None

    response.raise_for_status()
    data = response.json()

    if not data:
        return None

    return data[0]


async def fetch_wiktionary_fallback(term: str) -> Optional[dict]:
    """Fetch definitions for Latin, foreign, rare, or multi-word phrases from Wiktionary."""
    candidates = [term.strip(), term.strip().replace(" ", "_"), term.strip().lower()]
    seen = set()

    async with httpx.AsyncClient(timeout=10.0, headers=REQUEST_HEADERS, follow_redirects=True) as client:
        for candidate in candidates:
            if not candidate or candidate in seen:
                continue
            seen.add(candidate)
            url = f"{WIKTIONARY_API_URL}/{quote(candidate, safe='')}"
            try:
                response = await client.get(url)
            except httpx.HTTPError:
                continue

            if response.status_code != 200:
                continue

            data = response.json()
            if not isinstance(data, dict) or not data:
                continue

            # Prefer English entries first (covers Latin phrases borrowed into English), then Latin, then any language
            lang_order = ["en", "la", "fr", "de", "es", "it", "el", "other"]
            selected_entries = []
            origin_lang = None
            for lang_key in lang_order:
                if data.get(lang_key):
                    selected_entries = data[lang_key]
                    origin_lang = (
                        selected_entries[0].get("language")
                        if isinstance(selected_entries, list) and selected_entries
                        else None
                    )
                    break
            if not selected_entries:
                first_key = next(iter(data.keys()))
                selected_entries = data[first_key]
                if isinstance(selected_entries, list) and selected_entries:
                    origin_lang = selected_entries[0].get("language")

            if not isinstance(selected_entries, list):
                continue

            meanings = []
            for entry in selected_entries[:2]:
                part_of_speech = entry.get("partOfSpeech") or "expression"
                defs = []
                for item in (entry.get("definitions") or [])[:2]:
                    raw_def = _strip_html(item.get("definition", ""))
                    if not raw_def:
                        continue
                    raw_examples = item.get("examples") or []
                    first_ex = _strip_html(raw_examples[0]) if raw_examples else None
                    defs.append(
                        {
                            "definition": raw_def,
                            "example": first_ex or None,
                            "synonyms": [],
                        }
                    )
                if defs:
                    meanings.append(
                        {
                            "partOfSpeech": part_of_speech,
                            "definitions": defs,
                            "synonyms": [],
                        }
                    )

            if meanings:
                return {
                    "word": term.strip(),
                    "origin_language": origin_lang or "World expression",
                    "meanings": meanings,
                }

    return None


async def fetch_wikipedia_fallback(term: str) -> Optional[dict]:
    """Fetch a plain-language summary for any global/Latin/historical phrase from Wikipedia."""
    cleaned = term.strip().replace(" ", "_")
    if not cleaned:
        return None

    url = f"{WIKIPEDIA_SUMMARY_URL}/{quote(cleaned, safe='')}"
    try:
        async with httpx.AsyncClient(timeout=10.0, headers=REQUEST_HEADERS, follow_redirects=True) as client:
            response = await client.get(url)
    except httpx.HTTPError:
        return None

    if response.status_code != 200:
        return None

    data = response.json()
    if data.get("type") == "disambiguation":
        return None

    extract = (data.get("extract") or "").strip()
    if not extract:
        return None

    # Keep the first 2 sentences for a crisp dictionary-style summary
    sentences = re.split(r"(?<=[.!?])\s+", extract)
    short_summary = " ".join(sentences[:2]).strip()
    return {
        "word": term.strip(),
        "definition": short_summary,
        "description": (data.get("description") or "").strip() or None,
    }
