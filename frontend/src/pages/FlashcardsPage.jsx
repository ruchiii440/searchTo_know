import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Flashcards from "../Flashcards";
import { ArrowIcon, CloseIcon } from "../components/Icons";
import {
  addDeckCard,
  clearDeck,
  deleteDeckCard,
  fetchWord,
  getDeck,
  getHistory,
  getRecommendations,
} from "../api";

const TINTS = ["tint-violet", "tint-blue", "tint-mint", "tint-blush"];

function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function buildDetailMap(entries) {
  const map = {};
  for (const entry of entries) {
    if (!entry) continue;
    const firstMeaning = entry.meanings?.[0];
    const dictExample = firstMeaning?.definitions?.[0]?.example;
    map[entry.word.toLowerCase()] = {
      partOfSpeech: firstMeaning?.partOfSpeech || "",
      plain_meaning: entry.plain_meaning || "",
      example: entry.example || dictExample || "",
    };
  }
  return map;
}

export default function FlashcardsPage() {
  const [deck, setDeck] = useState([]);
  const [history, setHistory] = useState([]);
  const [wordDetails, setWordDetails] = useState({});
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");
  const [recs, setRecs] = useState(null);
  const [recsLoading, setRecsLoading] = useState(false);
  const [recsError, setRecsError] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const [savedDeck, savedHistory] = await Promise.all([
          getDeck(),
          getHistory(),
        ]);
        setDeck(savedDeck);
        setHistory(savedHistory);

        // Load cached word details (part of speech, plain meaning, example) for card faces
        const entries = await Promise.all(
          savedDeck.map((card) => fetchWord(card.word).catch(() => null))
        );
        setWordDetails(buildDetailMap(entries));
      } catch {
        setError("Could not load your flashcards from the server.");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, []);

  async function handleGenerate() {
    setError("");
    const existing = new Set(deck.map((c) => c.word.toLowerCase()));
    const missing = history.filter((word) => !existing.has(word.toLowerCase()));

    if (missing.length === 0) {
      setStatusMessage("All recent searches are already in your deck.");
      return;
    }

    setGenerating(true);
    const today = dayKey();
    let added = 0;
    let skipped = 0;
    const newCards = [];
    const fetchedEntries = [];

    for (let i = 0; i < missing.length; i++) {
      const word = missing[i];
      setStatusMessage(`Generating ${i + 1} of ${missing.length}: "${word}"...`);

      try {
        const entry = await fetchWord(word);
        const meaning =
          entry?.plain_meaning || entry?.meanings?.[0]?.definitions?.[0]?.definition;
        if (!meaning) {
          skipped++;
          continue;
        }

        const savedCard = await addDeckCard({
          word: entry.word,
          meaning,
          box: 0,
          nextReview: today,
          savedOn: today,
        });
        newCards.push(savedCard);
        fetchedEntries.push(entry);
        added++;
      } catch {
        skipped++;
      }
    }

    if (newCards.length > 0) {
      setDeck((prev) => {
        const seen = new Set(prev.map((c) => c.word.toLowerCase()));
        const unique = newCards.filter((c) => !seen.has(c.word.toLowerCase()));
        return [...prev, ...unique];
      });
      setWordDetails((prev) => ({
        ...prev,
        ...buildDetailMap(fetchedEntries),
      }));
    }

    const addedText = `Added ${added} new ${added === 1 ? "flashcard" : "flashcards"}.`;
    const skippedText = skipped > 0 ? ` Skipped ${skipped}.` : "";
    setStatusMessage(addedText + skippedText);
    setGenerating(false);
  }

  async function handleRemoveCard(word) {
    setError("");
    try {
      await deleteDeckCard(word);
      setDeck((prev) => prev.filter((c) => c.word.toLowerCase() !== word.toLowerCase()));
      setStatusMessage(`Removed "${word}" from your deck.`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleClearAll() {
    if (deck.length === 0) return;
    if (!window.confirm("Remove all words from your flashcard deck?")) return;

    setError("");
    try {
      await clearDeck();
      setDeck([]);
      setWordDetails({});
      setStatusMessage("Cleared all flashcards from your deck.");
    } catch (err) {
      setError(err.message);
    }
  }

  const totalCards = deck.length;
  const learnedCards = deck.filter((c) => (c.box ?? 0) > 0).length;
  const progressPercent = totalCards > 0 ? Math.round((learnedCards / totalCards) * 100) : 0;

  return (
    <div className="inner-page aura-section aura-blue">
      <div className="container-narrow stack-lg">
        <div className="page-top-row">
          <Link to="/search" className="text-link">
            Back to search
          </Link>
        </div>

        <section className="glass-card panel-pad fade-rise">
          <p className="eyebrow">Practice deck</p>
          <h1 className="page-title">Flashcards</h1>
          <p className="muted">
            Turn your recent searches into flip cards and review them with quick keyboard shortcuts or swipes.
          </p>

          <div className="generator-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleGenerate}
              disabled={generating || loading}
            >
              <span>{generating ? "Generating..." : "Generate flashcards"}</span>
              {!generating && (
                <span className="btn-arrow">
                  <ArrowIcon />
                </span>
              )}
            </button>
          </div>

          {statusMessage && <p className="status-message">{statusMessage}</p>}
          {error && <p className="error-message">{error}</p>}

          <div className="progress-block">
            <div className="progress-label">
              <span>Cards learned</span>
              <strong>
                {learnedCards} of {totalCards} ({progressPercent}%)
              </strong>
            </div>
            <div
              className="progress-track"
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Cards learned progress"
            >
              <div
                className="progress-fill"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </section>

        {!loading && totalCards === 0 && (
          <section className="glass-card panel-pad fade-rise">
            <p className="muted">
              Your deck is empty. Search some words first, then click Generate flashcards.
            </p>
          </section>
        )}

        {!loading && totalCards > 0 && (
          <>
            <section className="glass-card panel-pad fade-rise">
              <Flashcards
                deck={deck}
                wordDetails={wordDetails}
                onUpdate={setDeck}
              />
            </section>

            <section className="glass-card panel-pad fade-rise">
              <div className="section-row">
                <h3>Your deck</h3>
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={handleClearAll}
                >
                  Clear all
                </button>
              </div>
              <ul className="deck-grid">
                {deck.map((card, index) => (
                  <li
                    key={card.word}
                    className={`deck-chip ${TINTS[index % TINTS.length]}`}
                  >
                    <div className="deck-chip-info">
                      <strong>{card.word}</strong>
                      <span>{(card.box ?? 0) > 0 ? `Box ${card.box}` : "New"}</span>
                    </div>
                    <button
                      type="button"
                      className="chip-delete-btn"
                      aria-label={`Remove ${card.word} from deck`}
                      title={`Remove ${card.word}`}
                      onClick={() => handleRemoveCard(card.word)}
                    >
                      <CloseIcon />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}

        <section className="glass-card panel-pad fade-rise">
          <div className="section-row">
            <div>
              <h3>Recommended for you</h3>
              <p className="muted">
                AI picks related words based on the tricky cards you are still learning.
              </p>
            </div>
            <div className="rec-actions">
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                disabled={recsLoading}
                onClick={async () => {
                  setRecsLoading(true);
                  setRecsError("");
                  try {
                    const data = await getRecommendations();
                    setRecs(data);
                  } catch (err) {
                    setRecsError(err.message);
                  } finally {
                    setRecsLoading(false);
                  }
                }}
              >
                {recsLoading ? "Thinking..." : "Get suggestions"}
              </button>
              <Link to="/quiz" className="btn btn-primary btn-compact">
                Take smart quiz
              </Link>
            </div>
          </div>

          {recsError && <p className="error-message">{recsError}</p>}

          {recs && (
            <div className="rec-content fade-rise">
              <div className="plain-callout tint-violet">
                <span className="callout-label">Focus note</span>
                <p>{recs.focus_note}</p>
              </div>
              {recs.recommendations?.length > 0 && (
                <ul className="rec-grid">
                  {recs.recommendations.map((item, idx) => (
                    <li
                      key={item.word}
                      className={`plain-callout ${TINTS[idx % TINTS.length]}`}
                    >
                      <strong className="rec-word">{item.word}</strong>
                      <p>{item.reason}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
