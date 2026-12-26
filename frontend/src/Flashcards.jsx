import { useState, useEffect, useCallback, useRef } from "react";
import { updateDeckCard } from "./api";

// Days to wait before reviewing again, by box level (0 = just forgotten)
const INTERVALS = [0, 1, 3, 7, 14];
const TINTS = ["tint-violet", "tint-blue", "tint-mint", "tint-blush"];
const SWIPE_THRESHOLD = 60;

function toKey(date = new Date()) {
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

function shuffleItems(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function Flashcards({ deck, wordDetails = {}, onUpdate }) {
  const [queue, setQueue] = useState([]);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [answered, setAnswered] = useState(null); // "remembered" | "forgot" | null
  const [correctCount, setCorrectCount] = useState(0);
  const [sessionStreak, setSessionStreak] = useState(0);
  const [missedWords, setMissedWords] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const touchStartX = useRef(null);

  const startSession = useCallback((cards) => {
    setQueue(cards.map((c) => c.word));
    setIndex(0);
    setFlipped(false);
    setAnswered(null);
    setCorrectCount(0);
    setSessionStreak(0);
    setMissedWords([]);
    setError("");
  }, []);

  // Build initial session when deck first loads or gains cards while empty
  useEffect(() => {
    if (deck.length === 0 || queue.length > 0) return;
    const today = toKey();
    const due = deck.filter((card) => (card.nextReview ?? today) <= today);
    const initialCards = due.length > 0 ? due : deck;
    const id = requestAnimationFrame(() => startSession(initialCards));
    return () => cancelAnimationFrame(id);
  }, [deck, queue.length, startSession]);

  // Remove cards that were deleted from the deck during a session
  useEffect(() => {
    if (queue.length === 0) return;
    const existing = new Set(deck.map((c) => c.word.toLowerCase()));
    const filtered = queue.filter((w) => existing.has(w.toLowerCase()));
    if (filtered.length !== queue.length) {
      const id = requestAnimationFrame(() => {
        setQueue(filtered);
        setIndex((i) => Math.min(i, Math.max(filtered.length, 0)));
        setFlipped(false);
        setAnswered(null);
        setMissedWords((prev) => prev.filter((w) => existing.has(w.toLowerCase())));
      });
      return () => cancelAnimationFrame(id);
    }
  }, [deck, queue]);

  const currentWord = queue[index];
  const current = currentWord
    ? deck.find((c) => c.word.toLowerCase() === currentWord.toLowerCase())
    : null;
  const sessionDone = queue.length > 0 && index >= queue.length;

  const advanceCard = useCallback(() => {
    setIndex((i) => i + 1);
    setFlipped(false);
    setAnswered(null);
    setError("");
  }, []);

  const answerCard = useCallback(
    async (remembered) => {
      if (!current || saving || answered) return;
      setSaving(true);
      setError("");

      const today = toKey();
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

        if (remembered) {
          setCorrectCount((c) => c + 1);
          setSessionStreak((s) => s + 1);
          setAnswered("remembered");
        } else {
          setSessionStreak(0);
          setMissedWords((prev) =>
            prev.includes(current.word) ? prev : [...prev, current.word]
          );
          setAnswered("forgot");
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setSaving(false);
      }
    },
    [current, saving, answered, deck, onUpdate]
  );

  // Keyboard shortcuts: Space flips, Left = Forgot, Right = Remembered, Enter = next
  useEffect(() => {
    function handleKeyDown(event) {
      const tag = event.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (sessionDone || !current) return;

      if (event.code === "Space") {
        event.preventDefault();
        setFlipped((f) => !f);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        answerCard(false);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        answerCard(true);
      } else if (event.key === "Enter" && answered) {
        event.preventDefault();
        advanceCard();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sessionDone, current, answered, answerCard, advanceCard]);

  function handleShuffle() {
    if (queue.length <= index + 1) return;
    const finished = queue.slice(0, index);
    const remaining = shuffleItems(queue.slice(index));
    setQueue([...finished, ...remaining]);
    setFlipped(false);
    setAnswered(null);
  }

  function handleReviewMissed() {
    const missedCards = deck.filter((c) => missedWords.includes(c.word));
    startSession(missedCards);
  }

  function handleRestartAll() {
    const today = toKey();
    const due = deck.filter((card) => (card.nextReview ?? today) <= today);
    startSession(due.length > 0 ? due : deck);
  }

  function handleTouchStart(event) {
    touchStartX.current = event.changedTouches[0].clientX;
  }

  function handleTouchEnd(event) {
    if (touchStartX.current === null || answered) return;
    const deltaX = event.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;

    if (deltaX > SWIPE_THRESHOLD) {
      answerCard(true);
    } else if (deltaX < -SWIPE_THRESHOLD) {
      answerCard(false);
    }
  }

  if (deck.length === 0) return null;

  if (sessionDone) {
    const total = queue.length;
    const accuracy = total > 0 ? Math.round((correctCount / total) * 100) : 0;

    return (
      <div className="flashcards">
        <div className="session-summary">
          <p className="eyebrow">Session complete</p>
          <h3>Accuracy: {accuracy}%</h3>
          <p className="muted">
            You got {correctCount} out of {total} cards right.
          </p>

          {missedWords.length > 0 ? (
            <div className="missed-section">
              <span className="callout-label">Words to review again</span>
              <ul className="tag-list">
                {missedWords.map((word) => (
                  <li key={word} className="meta-pill tint-blush">
                    {word}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="status-message">You remembered every card in this session.</p>
          )}

          <div className="card-actions">
            {missedWords.length > 0 && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleReviewMissed}
              >
                Review missed cards
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleRestartAll}
            >
              Practice again
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!current) return null;

  const cardsLeft = Math.max(queue.length - index, 0);
  const tintClass = TINTS[index % TINTS.length];
  const details = wordDetails[current.word.toLowerCase()] || {};
  const partOfSpeech = details.partOfSpeech || "";
  const plainMeaning = details.plain_meaning || current.meaning;
  const exampleText = details.example || "";

  return (
    <div className="flashcards">
      <div className="session-bar">
        <div className="session-stats">
          <span>
            Cards left: <strong>{cardsLeft}</strong>
          </span>
          <span>
            Correct: <strong>{correctCount}</strong>
          </span>
          <span>
            Streak: <strong>{sessionStreak}</strong>
          </span>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-compact"
          onClick={handleShuffle}
          disabled={cardsLeft <= 1}
        >
          Shuffle
        </button>
      </div>

      {error && <p className="error-message">{error}</p>}

      <div
        className="card-scene"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          className={`card-flip${flipped ? " is-flipped" : ""}`}
          role="button"
          tabIndex={0}
          aria-label={flipped ? "Show word" : "Reveal meaning"}
          aria-pressed={flipped}
          onClick={() => setFlipped((f) => !f)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              if (e.key === "Enter" && answered) {
                advanceCard();
              } else {
                setFlipped((f) => !f);
              }
            }
          }}
        >
          <div className={`card-face card-front ${tintClass}`}>
            <h2>{current.word}</h2>
            {partOfSpeech && <span className="meta-pill">{partOfSpeech}</span>}
            <p className="card-hint">Click, press Space, or swipe to review</p>
          </div>
          <div className={`card-face card-back ${tintClass}`}>
            <span className="callout-label">In plain words</span>
            <p className="card-meaning">{plainMeaning}</p>
            {exampleText && (
              <p className="card-example">
                <em>{exampleText}</em>
              </p>
            )}
          </div>
        </div>
      </div>

      {answered ? (
        <div className="answer-feedback">
          <p className={answered === "remembered" ? "feedback-good" : "feedback-miss"}>
            {answered === "remembered"
              ? "Marked Remembered."
              : "Marked Forgot. You will see it again soon."}
          </p>
          <button type="button" className="btn btn-primary" onClick={advanceCard}>
            Next card
          </button>
        </div>
      ) : (
        <div className="card-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={saving}
            onClick={() => answerCard(false)}
          >
            Forgot
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving}
            onClick={() => answerCard(true)}
          >
            Remembered
          </button>
        </div>
      )}

      <p className="shortcut-hint muted">
        Shortcuts: Space to flip, Left Arrow for Forgot, Right Arrow for Remembered, Enter for next card.
      </p>
    </div>
  );
}