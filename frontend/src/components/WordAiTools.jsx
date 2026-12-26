import { useState } from "react";
import { checkSentence, getWordTones } from "../api";

export default function WordAiTools({ word }) {
  const [tones, setTones] = useState(null);
  const [tonesLoading, setTonesLoading] = useState(false);
  const [tonesError, setTonesError] = useState("");

  const [sentence, setSentence] = useState("");
  const [checkResult, setCheckResult] = useState(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState("");

  async function handleLoadTones() {
    setTonesLoading(true);
    setTonesError("");
    try {
      const data = await getWordTones(word);
      setTones(data);
    } catch (err) {
      setTonesError(err.message);
    } finally {
      setTonesLoading(false);
    }
  }

  async function handleCheckSentence(event) {
    event.preventDefault();
    const cleaned = sentence.trim();
    if (!cleaned) return;
    setChecking(true);
    setCheckError("");
    setCheckResult(null);
    try {
      const data = await checkSentence(word, cleaned);
      setCheckResult(data);
    } catch (err) {
      setCheckError(err.message);
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="ai-tools-wrap">
      {/* Tone variations */}
      <div className="result-subsection">
        <div className="section-row">
          <h3>Tone variations</h3>
          {!tones && (
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={handleLoadTones}
              disabled={tonesLoading}
            >
              {tonesLoading ? "Loading..." : "Show tones"}
            </button>
          )}
        </div>
        {tonesError && <p className="error-message">{tonesError}</p>}
        {tones && (
          <div className="tone-grid fade-rise">
            <div className="plain-callout tint-violet">
              <span className="callout-label">Casual chat</span>
              <p>{tones.casual}</p>
            </div>
            <div className="plain-callout tint-blue">
              <span className="callout-label">Formal writing</span>
              <p>{tones.formal}</p>
            </div>
            <div className="plain-callout tint-mint">
              <span className="callout-label">Interview</span>
              <p>{tones.interview}</p>
            </div>
          </div>
        )}
      </div>

      {/* Sentence checker */}
      <div className="result-subsection">
        <h3>Practice your own sentence</h3>
        <form className="search-form" onSubmit={handleCheckSentence}>
          <label htmlFor={`sentence-${word}`} className="sr-only">
            Write a sentence using {word}
          </label>
          <input
            id={`sentence-${word}`}
            className="search-input"
            type="text"
            placeholder={`Write a sentence using "${word}"...`}
            value={sentence}
            onChange={(e) => setSentence(e.target.value)}
          />
          <button type="submit" className="btn btn-secondary" disabled={checking}>
            {checking ? "Checking..." : "Check sentence"}
          </button>
        </form>
        {checkError && <p className="error-message">{checkError}</p>}
        {checkResult && (
          <div
            className={`plain-callout fade-rise ${
              checkResult.is_correct ? "tint-mint" : "tint-blush"
            }`}
          >
            <span className="callout-label">
              {checkResult.is_correct ? "Well used" : "Needs a small tweak"}
            </span>
            <p>{checkResult.feedback}</p>
            <p>
              <strong>Better:</strong> {checkResult.improved_sentence}
            </p>
            <p className="muted">{checkResult.tip}</p>
          </div>
        )}
      </div>
    </div>
  );
}
