import { useState } from "react";
import "./App.css";

function App() {
  const [input, setInput] = useState("");
  const [submittedWord, setSubmittedWord] = useState("");

  function handleSubmit(event) {
    event.preventDefault(); // stop the page from reloading
    setSubmittedWord(input.trim());
  }

  return (
    <div className="container">
      <h1>Search To Know </h1>
      <p>Search Learn Explore Remember</p>

      <form onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder="Type a word..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button type="submit">Search</button>
      </form>

      {submittedWord && (
        <p>
          You searched for: <strong>{submittedWord}</strong>
        </p>
      )}
    </div>
  );
}

export default App;