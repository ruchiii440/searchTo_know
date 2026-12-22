const API_BASE_URL = "http://localhost:8000";

async function request(path, options = {}, fallbackMessage = "Request failed") {
  const response = await fetch(`${API_BASE_URL}${path}`, options);

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    throw new Error(errorData?.detail || fallbackMessage);
  }

  return response.json();
}

// Convert backend snake_case fields to the camelCase fields used by React components
function formatCard(card) {
  return {
    ...card,
    nextReview: card.next_review,
    savedOn: card.saved_on,
  };
}

export async function fetchWord(word) {
  return request(
    `/api/word/${encodeURIComponent(word)}`,
    {},
    `No definition found for "${word}"`
  );
}

export async function addHistory(word) {
  return request(
    "/api/history",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ word }),
    },
    "Could not save search history."
  );
}

export async function getHistory() {
  return request("/api/history", {}, "Could not load search history.");
}

export async function clearHistory() {
  return request(
    "/api/history",
    { method: "DELETE" },
    "Could not clear search history."
  );
}

export async function addActiveDay(day) {
  return request(
    "/api/activity",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ day }),
    },
    "Could not save active day."
  );
}

export async function getActiveDays() {
  return request("/api/activity", {}, "Could not load active days.");
}

export async function getDeck() {
  const cards = await request("/api/deck", {}, "Could not load flashcard deck.");
  return cards.map(formatCard);
}

export async function addDeckCard(card) {
  const saved = await request(
    "/api/deck",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        word: card.word,
        meaning: card.meaning,
        box: card.box ?? 0,
        next_review: card.nextReview,
        saved_on: card.savedOn,
      }),
    },
    "Could not save word to deck."
  );
  return formatCard(saved);
}

export async function updateDeckCard(word, updates) {
  const updated = await request(
    `/api/deck/${encodeURIComponent(word)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        box: updates.box,
        next_review: updates.nextReview,
      }),
    },
    "Could not update flashcard."
  );
  return formatCard(updated);
}

export async function getProfile() {
  return request("/api/profile", {}, "Could not load weekly study profile.");
}