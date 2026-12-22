import { useState } from "react";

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

  function answer(remembered) {
    onUpdate(
      deck.map((c) => {
        if (c.word !== current.word) return c;

        if (!remembered) {
          // Forgotten: reset to the start and review today
          return { ...c, box: 0, nextReview: today };
        }

        // Remembered: move up one box and wait longer
        const box = Math.min((c.box ?? 0) + 1, INTERVALS.length - 1);
        return { ...c, box, nextReview: daysFromToday(INTERVALS[box]) };
      })
    );
    setFlipped(false);
  }

  return (
    <div className="flashcards">
      <h3>Flashcards</h3>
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