import { useState } from "react";
import { updateDeckCard } from "./api";

// Days to wait before reviewing again, by box level (0 = just forgotten)
const INTERVALS = [0, 1, 3, 7, 14];

function toKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function daysFromToday(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toKey(d);
}

export default function Flashcards({ deck, onUpdate }) {
  const [flipped, setFlipped] = useState(false);
  const [error, setError] = useState("");

  if (deck.length === 0) return null;

  const today = toKey(new Date());
  // Older cards saved before this step have no nextReview, so treat them as due
  const due = deck.filter((card) => (card.nextReview ?? today) <= today);

  if (due.length === 0) {
    const next = deck
      .map((c) => c.nextReview)
      .filter(Boolean)
      .sort()[0];
    return (
      <div className="flashcards">
        <h3>Flashcards</h3>
        <p>All caught up. Next review: {next}</p>
      </div>
    );
  }

  const current = due[0];

  async function answer(remembered) {
    setError("");

    const nextBox = remembered
      ? Math.min((current.box ?? 0) + 1, INTERVALS.length - 1)
      : 0;
    const nextReview = remembered ? daysFromToday(INTERVALS[nextBox]) : today;

    try {
      const updated = await updateDeckCard(current.word, {
        box: nextBox,
        nextReview,
      });
      onUpdate(deck.map((c) => (c.word === updated.word ? updated : c)));
      setFlipped(false);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="flashcards">
      <h3>Flashcards</h3>
      {error && <p className="error">{error}</p>}
      <p className="muted">{due.length} due today</p>

      <div className="card" onClick={() => setFlipped((f) => !f)}>
        {flipped ? <p>{current.meaning}</p> : <h2>{current.word}</h2>}
        <p className="muted small">{flipped ? "Meaning" : "Click to reveal"}</p>
      </div>

      {flipped && (
        <div className="card-actions">
          <button onClick={() => answer(false)}>Forgot</button>
          <button onClick={() => answer(true)}>Remembered</button>
        </div>
      )}
    </div>
  );
}