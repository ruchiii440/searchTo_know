import { useState, useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowIcon } from "../components/Icons";
import WordAiTools from "../components/WordAiTools";
import {
  fetchWord,
  getWordHelp,
  addHistory,
  getHistory,
  clearHistory,
  addActiveDay,
  getActiveDays,
  getDeck,
  addDeckCard,
  getProfile,
} from "../api";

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

// Collect unique synonyms from meanings[].synonyms and definitions[].synonyms
function extractSynonyms(entry) {
  const seen = new Set();
  const synonyms = [];

  for (const meaning of entry?.meanings || []) {
    for (const word of meaning?.synonyms || []) {
      const cleaned = word?.trim();
      if (cleaned && !seen.has(cleaned.toLowerCase())) {
        seen.add(cleaned.toLowerCase());
        synonyms.push(cleaned);
      }
    }
    for (const def of meaning?.definitions || []) {
      for (const word of def?.synonyms || []) {
        const cleaned = word?.trim();
        if (cleaned && !seen.has(cleaned.toLowerCase())) {
          seen.add(cleaned.toLowerCase());
          synonyms.push(cleaned);
        }
      }
    }
  }
  return synonyms.slice(0, 8);
}

export default function SearchPage() {
  const [searchParams] = useSearchParams();
  const initialQuery = (searchParams.get("q") || "").trim();
  const lastQueryRef = useRef("");

  const [input, setInput] = useState(initialQuery);
  const [entry, setEntry] = useState(null);
  const [loading, setLoading] = useState(false);
  const [aiNote, setAiNote] = useState("");
  const [error, setError] = useState("");

  const [history, setHistory] = useState([]);
  const [activeDays, setActiveDays] = useState([]);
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
  const [displayStreak, setDisplayStreak] = useState(0);

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (streak <= 0 || prefersReduced) {
      const id = requestAnimationFrame(() => setDisplayStreak(streak));
      return () => cancelAnimationFrame(id);
    }

    const duration = 300;
    const startTime = performance.now();
    let frameId;

    function tick(now) {
      const progress = Math.min((now - startTime) / duration, 1);
      setDisplayStreak(Math.round(progress * streak));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    }

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [streak]);

  async function runSearch(word) {
    setLoading(true);
    setError("");
    setAiNote("");
    setEntry(null);

    try {
      const data = await fetchWord(word);
      let enriched = data;

      // Request AI help on demand if the cached row does not have it yet
      if (!data.plain_meaning || !data.example) {
        try {
          const help = await getWordHelp(data.word);
          enriched = {
            ...data,
            plain_meaning: help.plain_meaning,
            example: help.example,
            memory_trick: help.memory_trick,
          };
        } catch (aiErr) {
          setAiNote(
            aiErr.message ||
              "AI explanation is unavailable right now. Showing dictionary definitions only."
          );
        }
      }

      setEntry(enriched);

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

  useEffect(() => {
    if (initialQuery && lastQueryRef.current !== initialQuery) {
      lastQueryRef.current = initialQuery;
      setInput(initialQuery);
      runSearch(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  function handleSubmit(event) {
    event.preventDefault();
    const word = input.trim();
    if (!word) return;
    runSearch(word);
  }

  function searchWord(word) {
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

  const meanings = entry?.meanings || [];
  const firstMeaning = meanings[0];
  const primaryDefinition = firstMeaning?.definitions?.[0]?.definition;
  const audioUrl = entry?.phonetics?.find((p) => p.audio)?.audio;
  const synonyms = extractSynonyms(entry);
  const isSaved = entry
    ? deck.some((c) => c.word.toLowerCase() === entry.word.toLowerCase())
    : false;

  async function saveToDeck() {
    const meaningToSave = entry?.plain_meaning || primaryDefinition;
    if (!entry || !meaningToSave || isSaved) return;
    const today = dayKey();
    setError("");

    try {
      const savedCard = await addDeckCard({
        word: entry.word,
        meaning: meaningToSave,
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
    <div className="inner-page aura-section aura-hero">
      <div className="container-narrow stack-lg">
        <div className="page-top-row">
          <Link to="/" className="text-link">
            Back to home
          </Link>
          <p className="streak-pill glass-card">
            Streak: <strong>{displayStreak}</strong> {streak === 1 ? "day" : "days"}
          </p>
        </div>

        <section className="glass-card panel-pad fade-rise">
          <p className="eyebrow">Dictionary &amp; world phrases</p>
          <h1 className="page-title">Search any word or phrase</h1>
          <form className="search-form" onSubmit={handleSubmit}>
            <label htmlFor="word-search" className="sr-only">
              Search for a word or phrase
            </label>
            <input
              id="word-search"
              className="search-input"
              type="text"
              placeholder="Any word, idiom, or Latin phrase (e.g. carpe diem, quid pro quo)..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button className="btn btn-primary" type="submit" disabled={loading}>
              <span>{loading ? "Searching..." : "Search"}</span>
              {!loading && (
                <span className="btn-arrow">
                  <ArrowIcon />
                </span>
              )}
            </button>
          </form>

          {error && <p className="error-message">{error}</p>}
        </section>

        {entry && (
          <section className="glass-card panel-pad fade-rise" key={entry.word}>
            <div className="result-header">
              <h2 className="result-word">{entry.word}</h2>
              {(entry.phonetic ||
                entry.pronunciation_hint ||
                entry.origin_language ||
                firstMeaning?.partOfSpeech ||
                entry.is_phrase) && (
                <div className="result-meta">
                  {(entry.pronunciation_hint || entry.phonetic) && (
                    <span className="meta-pill">
                      {entry.pronunciation_hint || entry.phonetic}
                    </span>
                  )}
                  {entry.origin_language && (
                    <span className="meta-pill tint-violet">{entry.origin_language}</span>
                  )}
                  {entry.is_phrase ? (
                    <span className="meta-pill tint-blue">phrase</span>
                  ) : (
                    firstMeaning?.partOfSpeech && (
                      <span className="meta-pill tint-blue">
                        {firstMeaning.partOfSpeech}
                      </span>
                    )
                  )}
                </div>
              )}
            </div>

            {entry.literal_meaning && (
              <div className="plain-callout tint-blue">
                <span className="callout-label">Literal translation</span>
                <p>{entry.literal_meaning}</p>
              </div>
            )}

            {entry.plain_meaning && (
              <div className="plain-callout tint-mint">
                <span className="callout-label">In plain words</span>
                <p>{entry.plain_meaning}</p>
              </div>
            )}

            {aiNote && <p className="ai-note">{aiNote}</p>}

            {entry.memory_trick && (
              <div className="plain-callout tint-violet">
                <span className="callout-label">Memory trick</span>
                <p>{entry.memory_trick}</p>
              </div>
            )}

            <div className="result-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={playPronunciation}
              >
                Play pronunciation
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={saveToDeck}
                disabled={isSaved || (!entry.plain_meaning && !primaryDefinition)}
              >
                {isSaved ? "Saved" : "Save to deck"}
              </button>
            </div>

            <div className="meanings-stack">
              {meanings.map((m, mIndex) => {
                const defs = (m.definitions || []).slice(0, 2);
                if (defs.length === 0) return null;

                return (
                  <div className="result-subsection" key={`${m.partOfSpeech || "meaning"}-${mIndex}`}>
                    {m.partOfSpeech && (
                      <h3 className="pos-heading">{m.partOfSpeech}</h3>
                    )}

                    <ol className="definition-list">
                      {defs.map((d, dIndex) => {
                        const exampleText = d.example || entry.example;
                        return (
                          <li key={`${d.definition}-${dIndex}`} className="definition-item">
                            <span className="callout-label">
                              {entry.is_phrase
                                ? `Phrase meaning & example ${dIndex + 1}`
                                : `Dictionary definition ${dIndex + 1}`}
                            </span>
                            <p className="result-definition">{d.definition}</p>
                            {entry.plain_meaning && mIndex === 0 && dIndex === 0 && (
                              <p className="inline-plain">
                                <strong>In plain words:</strong> {entry.plain_meaning}
                              </p>
                            )}
                            <p className="definition-example">
                              <strong>How it is used:</strong>{" "}
                              {exampleText
                                ? exampleText
                                : "No example sentence found for this word."}
                            </p>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                );
              })}
            </div>

            {entry.word_breakdown?.length > 0 && (
              <div className="result-subsection">
                <h3>Meaning of each word</h3>
                <div className="tone-grid">
                  {entry.word_breakdown.map((item) => (
                    <div key={item.word} className="plain-callout tint-blue">
                      <div className="section-row">
                        <strong className="rec-word">{item.word}</strong>
                        {item.part_of_speech && (
                          <span className="meta-pill">{item.part_of_speech}</span>
                        )}
                      </div>
                      <p>{item.meaning}</p>
                      {item.example && (
                        <p className="muted">
                          <em>{item.example}</em>
                        </p>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary btn-compact"
                        onClick={() => searchWord(item.word)}
                      >
                        Search &ldquo;{item.word}&rdquo;
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {synonyms.length > 0 && (
              <div className="result-subsection">
                <h3>Similar words</h3>
                <div className="tag-list">
                  {synonyms.map((word) => (
                    <button
                      key={word}
                      type="button"
                      className="tag-pill"
                      onClick={() => searchWord(word)}
                    >
                      {word}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <WordAiTools key={entry.word} word={entry.word} />

            <div className="result-footer">
              <Link to="/flashcards" className="btn btn-primary">
                <span>Generate flashcards</span>
                <span className="btn-arrow">
                  <ArrowIcon />
                </span>
              </Link>
            </div>
          </section>
        )}

        {history.length > 0 && (
          <section className="glass-card panel-pad fade-rise">
            <div className="section-row">
              <h3>Recent searches</h3>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={handleClearHistory}
              >
                Clear
              </button>
            </div>
            <ul className="history-list">
              {history.map((word) => (
                <li key={word}>
                  <button
                    type="button"
                    className="tag-pill"
                    onClick={() => searchWord(word)}
                  >
                    {word}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {profile && (
          <section className="glass-card panel-pad fade-rise">
            <h3>This week</h3>
            <ul className="profile-list">
              <li>
                <span>Words searched</span>
                <strong>{profile.words_searched_this_week}</strong>
              </li>
              <li>
                <span>Words saved</span>
                <strong>{profile.words_saved_this_week}</strong>
              </li>
              <li>
                <span>Cards reviewed</span>
                <strong>{profile.cards_reviewed_this_week}</strong>
              </li>
              <li>
                <span>Study days</span>
                <strong>{profile.study_days_this_week}</strong>
              </li>
              <li>
                <span>Current streak</span>
                <strong>
                  {profile.current_streak}{" "}
                  {profile.current_streak === 1 ? "day" : "days"}
                </strong>
              </li>
            </ul>
            <p className="muted">
              {profile.total_active_days >= 3 && profile.most_active_weekday
                ? `You study most on ${profile.most_active_weekday}s.`
                : "Keep studying to see your pattern."}
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
