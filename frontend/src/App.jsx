import { useState, useEffect } from "react";
import "./App.css";
import { fetchWord } from "./api";

function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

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

  // Load saved history once when the page opens
  const [history, setHistory] = useState(() => {
    const saved = localStorage.getItem("searchHistory");
    return saved ? JSON.parse(saved) : [];
  });
   // Days on which the user searched, one entry per day
  const [activeDays, setActiveDays] = useState(() => {
    const saved = localStorage.getItem("activeDays");
    return saved ? JSON.parse(saved) : [];
  });

  // Save history whenever it changes
  useEffect(() => {
    localStorage.setItem("searchHistory", JSON.stringify(history));
  }, [history]);
   useEffect(() => {
    localStorage.setItem("activeDays", JSON.stringify(activeDays));
  }, [activeDays]);

  const streak = calculateStreak(activeDays);

  async function runSearch(word) {
    setLoading(true);
    setError("");
    setEntry(null);

    // Newest first, no duplicates, keep the last 10
    setHistory((prev) =>
      [word, ...prev.filter((w) => w.toLowerCase() !== word.toLowerCase())].slice(0, 10)
    );
      // Record today as an active day, once only
    const today = dayKey();
    setActiveDays((prev) => (prev.includes(today) ? prev : [...prev, today]));

    try {
      const data = await fetchWord(word);
      setEntry(data);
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

  function clearHistory() {
    setHistory([]);
  }

  const meaning = entry?.meanings?.[0];
  const definition = meaning?.definitions?.[0]?.definition;
  const audioUrl = entry?.phonetics?.find((p) => p.audio)?.audio;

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
          <button onClick={playPronunciation}>Play pronunciation</button>
          {meaning && (
            <p className="muted">
              <em>{meaning.partOfSpeech}</em>
            </p>
          )}
          {definition && <p>{definition}</p>}
        </div>
      )}

      {history.length > 0 && (
        <div className="history">
          <div className="history-header">
            <h3>Recent searches</h3>
            <button onClick={clearHistory}>Clear</button>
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