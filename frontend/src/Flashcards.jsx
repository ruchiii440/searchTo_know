import { useState } from "react";

export default function Flashcards({ deck, onUpdate }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  if (deck.length === 0) return null;

  const due = deck.filter((card) => !card.known);

  if (due.length === 0) {
    return (
      <div className="flashcards">
        <h3>Flashcards</h3>
        <p>All saved words are learned. Nice work.</p>
      </div>
    );
  }
  const current = due[index % due.length];

  function gotIt() {
    // Mark the card as learned; the next due card moves into this position
    onUpdate(deck.map((c) => (c.word === current.word ? { ...c, known: true } : c)));
    setFlipped(false);
  }

  function again() {
    // Keep the card in the deck and move to the next one
    setIndex((i) => (i + 1) % due.length);
    setFlipped(false);
  }

  return (
    <div className="flashcards">
      <h3>Flashcards</h3>
      <p className="muted">{due.length} left to learn</p>

      <div className="card" onClick={() => setFlipped((f) => !f)}>
        {flipped ? (
          <p>{current.meaning}</p>
        ) : (
          <h2>{current.word}</h2>
        )}
        <p className="muted small">{flipped ? "Meaning" : "Click to reveal"}</p>
      </div>

      <div className="card-actions">
        <button onClick={again}>Again</button>
        <button onClick={gotIt}>Got it</button>
      </div>
    </div>
  );
}