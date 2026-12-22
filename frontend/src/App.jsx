import { useState, useEffect } from "react";
import "./App.css";
import {
  fetchWord,
  addHistory,
  getHistory,
  clearHistory,
  addActiveDay,
  getActiveDays,
  getDeck,
  addDeckCard,
  getProfile,
} from "./api";
import Flashcards from "./Flashcards";

// Turn a Date into a "YYYY-MM-DD" string in the user's local time
function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Count consecutive days with activity, ending today (or yesterday if today has none yet)
function calculateStreak(days) {
  const set = new Set(days);
  let streak = 0;
  const cursor = new Date();

  if (!set.has(dayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (set.has(dayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function App() {
  const [input, setInput] = useState("");
  const [entry, setEntry] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [history, setHistory] = useState([]);
  const [activeDays, setActiveDays] = useState([]);
  // Saved words for flashcards: { word, meaning, box, nextReview, savedOn }
  const [deck, setDeck] = useState([]);
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    async function loadData() {
      try {
        const [savedHistory, savedDays, savedDeck, savedProfile] = await Promise.all([
          getHistory(),
          getActiveDays(),
          getDeck(),
          getProfile(),
        ]);
        setHistory(savedHistory);
        setActiveDays(savedDays);
        setDeck(savedDeck);
        setProfile(savedProfile);
      } catch {
        setError("Could not load saved data from the server.");
      }
    }

    loadData();
  }, []);

  async function refreshProfile() {
    try {
      const updated = await getProfile();
      setProfile(updated);
    } catch {
      // Keep the existing profile displayed if refresh fails
    }
  }

  const streak = calculateStreak(activeDays);

  async function runSearch(word) {
    setLoading(true);
    setError("");
    setEntry(null);

    try {
      const data = await fetchWord(word);
      setEntry(data);

      const today = dayKey();
      await addHistory(word);
      const updatedHistory = await getHistory();
      setHistory(updatedHistory);

      const savedDay = await addActiveDay(today);
      setActiveDays((prev) =>
        prev.includes(savedDay.day) ? prev : [...prev, savedDay.day]
      );
      await refreshProfile();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    const word = input.trim();
    if (!word) return;
    runSearch(word);
  }

  function searchFromHistory(word) {
    setInput(word);
    runSearch(word);
  }

  async function handleClearHistory() {
    setError("");
    try {
      await clearHistory();
      setHistory([]);
      await refreshProfile();
    } catch (err) {
      setError(err.message);
    }
  }

  const meaning = entry?.meanings?.[0];
  const definition = meaning?.definitions?.[0]?.definition;
  const audioUrl = entry?.phonetics?.find((p) => p.audio)?.audio;
  const isSaved = entry
    ? deck.some((c) => c.word.toLowerCase() === entry.word.toLowerCase())
    : false;

  async function saveToDeck() {
    if (!entry || !definition || isSaved) return;
    const today = dayKey();
    setError("");

    try {
      const savedCard = await addDeckCard({
        word: entry.word,
        meaning: definition,
        box: 0,
        nextReview: today,
        savedOn: today,
      });
      setDeck((prev) =>
        prev.some((c) => c.word === savedCard.word) ? prev : [...prev, savedCard]
      );
      await refreshProfile();
    } catch (err) {
      setError(err.message);
    }
  }

  function playPronunciation() {
    if (audioUrl) {
      const src = audioUrl.startsWith("//") ? `https:${audioUrl}` : audioUrl;
      const audio = new Audio(src);
      audio.play().catch(() => speakWord());
    } else {
      speakWord();
    }
  }

  function speakWord() {
    if (!("speechSynthesis" in window) || !entry) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(entry.word);
    utterance.lang = "en-US";
    window.speechSynthesis.speak(utterance);
  }
  return (
    <div className="container">
      <h1>Word Explorer</h1>
      <p>Search a word, learn it, and remember it.</p>

      <p className="streak">
        Streak: <strong>{streak}</strong> {streak === 1 ? "day" : "days"}
      </p>

      <form onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder="Type a word..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button type="submit" disabled={loading}>
          {loading ? "Searching..." : "Search"}
        </button>
      </form>

      {error && <p className="error">{error}</p>}

      {entry && (
        <div className="result">
          <h2>{entry.word}</h2>
          {entry.phonetic && <p className="muted">{entry.phonetic}</p>}
          <div className="result-actions">
            <button onClick={playPronunciation}>Play pronunciation</button>
            <button onClick={saveToDeck} disabled={isSaved || !definition}>
              {isSaved ? "Saved" : "Save to deck"}
            </button>
          </div>
          {meaning && (
            <p className="muted">
              <em>{meaning.partOfSpeech}</em>
            </p>
          )}
          {definition && <p>{definition}</p>}
        </div>
      )}

      <Flashcards
        deck={deck}
        onUpdate={(updatedDeck) => {
          setDeck(updatedDeck);
          refreshProfile();
        }}
      />

      {profile && (
        <div className="history">
          <h3>This week</h3>
          <ul>
            <li>Words searched: <strong>{profile.words_searched_this_week}</strong></li>
            <li>Words saved: <strong>{profile.words_saved_this_week}</strong></li>
            <li>Cards reviewed: <strong>{profile.cards_reviewed_this_week}</strong></li>
            <li>Study days: <strong>{profile.study_days_this_week}</strong></li>
            <li>
              Current streak: <strong>{profile.current_streak}</strong>{" "}
              {profile.current_streak === 1 ? "day" : "days"}
            </li>
          </ul>
          <p className="muted">
            {profile.total_active_days >= 3 && profile.most_active_weekday
              ? `You study most on ${profile.most_active_weekday}s.`
              : "Keep studying to see your pattern."}
          </p>
        </div>
      )}

      {history.length > 0 && (
        <div className="history">
          <div className="history-header">
            <h3>Recent searches</h3>
            <button onClick={handleClearHistory}>Clear</button>
          </div>
          <ul>
            {history.map((word) => (
              <li key={word}>
                <button className="history-item" onClick={() => searchFromHistory(word)}>
                  {word}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default App;