import { useState } from "react";
import { fetchWord } from "./api";
import "./App.css";

function App() {
  const [input, setInput] = useState("");
  const [submittedWord, setSubmittedWord] = useState("");
  const [entry, setEntry] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault(); // stop the page from reloading
    const word=input.trim();
    if(!word) return;

    setLoading(true);
    setError("");
    setEntry(null);
    setSubmittedWord(input.trim());

    try {
      const data = await fetchWord(word);
      setEntry(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }
  const meaning = entry?.meanings?.[0];
  const definition = meaning?.definitions?.[0]?.definition;

  return (
    <div className="container">
      <h1>Word Explorer</h1>
      <p>Search a word, learn it, and remember it.</p>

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
          {meaning && <p className="muted"><em>{meaning.partOfSpeech}</em></p>}
          {definition && <p>{definition}</p>}
        </div>
      )}
    </div>
  );
}

export default App;