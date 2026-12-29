const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:8000"
).replace(/\/$/, "");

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

export async function getWordHelp(word) {
  return request(
    `/api/word/${encodeURIComponent(word)}/help`,
    { method: "POST" },
    "Could not generate AI explanation for this word."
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

export async function deleteDeckCard(word) {
  return request(
    `/api/deck/${encodeURIComponent(word)}`,
    { method: "DELETE" },
    `Could not remove "${word}" from deck.`
  );
}

export async function clearDeck() {
  return request(
    "/api/deck",
    { method: "DELETE" },
    "Could not clear flashcard deck."
  );
}

export async function getProfile() {
  return request("/api/profile", {}, "Could not load weekly study profile.");
}

export async function getMyProgress() {
  return request("/api/progress", {}, "Could not load your progress right now.");
}

export async function getRandomTopics(exclude = [], options = {}) {
  const params = new URLSearchParams();
  if (exclude.length > 0) {
    params.set("exclude", exclude.join(","));
  }
  if (options.level) {
    params.set("level", options.level);
  }
  if (options.aiFirst) {
    params.set("ai_first", "true");
  }
  const query = params.toString() ? `?${params.toString()}` : "";
  return request(
    `/api/random-topics${query}`,
    {},
    "Could not load random topics right now."
  );
}

export async function getAiRandomTopic(exclude = [], level = "advanced") {
  const params = new URLSearchParams();
  if (exclude.length > 0) {
    params.set("exclude", exclude.join(","));
  }
  if (level) {
    params.set("level", level);
  }
  const query = params.toString() ? `?${params.toString()}` : "";
  return request(
    `/api/random-topic/ai${query}`,
    { method: "POST" },
    "Could not generate an AI topic right now."
  );
}

export async function getRandomTopicHistory(limit = 100) {
  return request(
    `/api/random-topics/history?limit=${encodeURIComponent(limit)}`,
    {},
    "Could not load topic history."
  );
}

export async function saveRandomTopicHistory(item) {
  return request(
    "/api/random-topics/history",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        topic: item.topic,
        search_word: item.search_word || item.topic,
        kind: item.kind || "Word",
        prompt: item.prompt || "",
        level: item.level || "advanced",
      }),
    },
    "Could not save topic to history."
  );
}

export async function deleteRandomTopicHistory(topicId) {
  return request(
    `/api/random-topics/history/${encodeURIComponent(topicId)}`,
    { method: "DELETE" },
    "Could not remove topic from history."
  );
}

export async function analyzeSpeech({
  topic,
  transcript,
  durationSeconds,
  unclearWords = [],
}) {
  return request(
    "/api/speech/analyze",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        topic,
        transcript,
        duration_seconds: durationSeconds,
        unclear_words: unclearWords,
      }),
    },
    "Could not analyze your speech right now."
  );
}

export async function getSpeechHistory(limit = 10) {
  return request(
    `/api/speech/history?limit=${encodeURIComponent(limit)}`,
    {},
    "Could not load speaking history."
  );
}

export async function checkSentence(word, sentence) {
  return request(
    `/api/word/${encodeURIComponent(word)}/check-sentence`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sentence }),
    },
    "Could not check your sentence right now."
  );
}

export async function getWordTones(word) {
  return request(
    `/api/word/${encodeURIComponent(word)}/tones`,
    { method: "POST" },
    "Could not load tone variations right now."
  );
}

export async function generateSmartQuiz() {
  return request(
    "/api/quiz/generate",
    { method: "POST" },
    "Could not generate a quiz right now."
  );
}

export async function getRecommendations() {
  return request(
    "/api/recommendations",
    {},
    "Could not load recommendations right now."
  );
}

export async function registerUser({ name, email, password }) {
  return request(
    "/api/auth/register",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    },
    "Could not create your account."
  );
}

export async function loginUser({ email, password }) {
  return request(
    "/api/auth/login",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    },
    "Invalid email or password."
  );
}