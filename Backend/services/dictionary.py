from typing import Optional
from urllib.parse import quote

import httpx

DICTIONARY_API_URL = "https://api.dictionaryapi.dev/api/v2/entries/en"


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
