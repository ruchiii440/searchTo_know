import { useState, useEffect, useRef, useCallback } from "react";
import { analyzeSpeech, getSpeechHistory } from "../api";

const ACCENT_OPTIONS = [
  { code: "en-IN", label: "English (India)" },
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
];

const DURATION_OPTIONS = [1, 2, 5];

function getDefaultAccent() {
  if (typeof navigator !== "undefined" && navigator.language) {
    const lang = navigator.language.toLowerCase();
    if (lang.startsWith("en-in")) return "en-IN";
    if (lang.startsWith("en-gb")) return "en-GB";
  }
  return "en-US";
}

function formatClock(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function SpeechCoach({
  topic = "Daily speaking practice",
  initialDuration = 1,
  autoStart = false,
  onRecordingStart,
  onAnalysisDone,
}) {
  const [durationMinutes, setDurationMinutes] = useState(initialDuration);
  const [accentLang, setAccentLang] = useState(getDefaultAccent);
  const [useCamera, setUseCamera] = useState(false);
  const [recording, setRecording] = useState(false);
  const [micStatus, setMicStatus] = useState("");
  const [interimText, setInterimText] = useState("");
  const [unclearWords, setUnclearWords] = useState([]);
  const [elapsed, setElapsed] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState("");

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const recognitionRef = useRef(null);
  const timerRef = useRef(null);
  const startedRef = useRef(false);
  const elapsedRef = useRef(0);
  const transcriptRef = useRef("");
  const finalTranscriptRef = useRef("");
  const unclearSetRef = useRef(new Set());
  const isRecordingRef = useRef(false);

  const stopMedia = useCallback(() => {
    isRecordingRef.current = false;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recorderRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setInterimText("");
    setRecording(false);
  }, []);

  const runAnalysis = useCallback(async () => {
    stopMedia();
    setMicStatus("");
    setError("");

    const text = transcriptRef.current.trim();
    if (text.length < 8) {
      setError(
        "Recording finished, but not enough speech text was captured. Try switching the accent dropdown above (or use Chrome/Edge or Wispr Flow), then click Analyze my speech."
      );
      return;
    }

    setAnalyzing(true);
    try {
      const result = await analyzeSpeech({
        topic,
        transcript: text,
        durationSeconds: elapsedRef.current,
        unclearWords: Array.from(unclearSetRef.current).slice(0, 12),
      });
      setFeedback(result);
      setHistory((prev) => [result, ...prev].slice(0, 10));
      if (onAnalysisDone) {
        onAnalysisDone(topic, result);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setAnalyzing(false);
    }
  }, [stopMedia, topic, onAnalysisDone]);

  useEffect(() => {
    async function loadHistory() {
      try {
        const rows = await getSpeechHistory(10);
        setHistory(rows);
      } catch {
        // Leave empty if server is unreachable
      }
    }
    loadHistory();
  }, []);

  useEffect(() => {
    return () => stopMedia();
  }, [stopMedia]);

  const startRecording = useCallback(async () => {
    if (isRecordingRef.current) return;
    if (onRecordingStart) {
      onRecordingStart();
    }

    setError("");
    setFeedback(null);
    setElapsed(0);
    setInterimText("");
    setUnclearWords([]);
    setMicStatus("Starting microphone...");
    elapsedRef.current = 0;
    finalTranscriptRef.current = "";
    transcriptRef.current = "";
    unclearSetRef.current = new Set();
    setTranscript("");

    const hasMedia = Boolean(navigator.mediaDevices?.getUserMedia);
    if (hasMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: useCamera,
        });
        streamRef.current = stream;
        if (useCamera && videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        if (typeof MediaRecorder !== "undefined") {
          const recorder = new MediaRecorder(stream);
          recorderRef.current = recorder;
          recorder.start();
        }
      } catch {
        setError(
          "Could not access microphone/camera. Please allow mic permission in your browser, or dictate below with Wispr Flow."
        );
      }
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 3;
      rec.lang = accentLang;

      rec.onstart = () => {
        setMicStatus(`Listening clearly (${accentLang}) — speak naturally`);
      };

      rec.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const resultObj = event.results[i];
          const best = resultObj[0];
          const chunk = (best?.transcript || "").trim();
          if (!chunk) continue;

          if (resultObj.isFinal) {
            finalTranscriptRef.current += `${chunk} `;
            // Track low-confidence phrases so the user knows which pronounced words sounded unclear
            if (typeof best.confidence === "number" && best.confidence > 0 && best.confidence < 0.72) {
              unclearSetRef.current.add(chunk);
              setUnclearWords(Array.from(unclearSetRef.current).slice(0, 12));
            }
          } else {
            interim += `${chunk} `;
          }
        }
        const combined = `${finalTranscriptRef.current}${interim}`.trim();
        transcriptRef.current = combined;
        setInterimText(interim.trim());
        setTranscript(combined);
        setMicStatus(`Listening clearly (${accentLang}) — capturing your words`);
      };

      rec.onerror = (event) => {
        if (event.error === "no-speech") {
          setMicStatus("No speech detected yet — speak closer to your mic");
        } else if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setMicStatus("Microphone permission blocked in browser");
        } else if (event.error === "network") {
          setMicStatus("Voice recognition network hiccup — reconnecting...");
        } else {
          setMicStatus(`Mic note: ${event.error} (you can also type or use Wispr Flow)`);
        }
      };

      rec.onend = () => {
        if (isRecordingRef.current && recognitionRef.current === rec) {
          try {
            rec.start();
          } catch {
            // ignore restart error
          }
        }
      };

      try {
        rec.start();
        recognitionRef.current = rec;
      } catch {
        setMicStatus("Could not start live speech recognition — use Wispr Flow or type below");
      }
    } else {
      setMicStatus(
        "Live speech-to-text is unavailable in this browser. Use Chrome/Edge or dictate with Wispr Flow below."
      );
    }

    isRecordingRef.current = true;
    setRecording(true);
    const limitSeconds = durationMinutes * 60;
    const startMs = Date.now();
    timerRef.current = setInterval(() => {
      const secs = Math.floor((Date.now() - startMs) / 1000);
      elapsedRef.current = secs;
      setElapsed(secs);
      if (secs >= limitSeconds) {
        runAnalysis();
      }
    }, 500);
  }, [useCamera, accentLang, durationMinutes, runAnalysis, onRecordingStart]);

  useEffect(() => {
    if (autoStart && !startedRef.current) {
      startedRef.current = true;
      const id = requestAnimationFrame(() => startRecording());
      return () => cancelAnimationFrame(id);
    }
  }, [autoStart, startRecording]);

  const limitSeconds = durationMinutes * 60;
  const remaining = Math.max(0, limitSeconds - elapsed);
  const progressPct = Math.round((remaining / limitSeconds) * 100);

  return (
    <section className="glass-card panel-pad coach-panel fade-rise">
      <div className="section-row">
        <div>
          <p className="eyebrow">Speaking studio</p>
          <h2>Deliver your speech</h2>
        </div>
        <span className="meta-pill tint-blue">{topic}</span>
      </div>

      <div className="coach-controls">
        <div className="duration-group" role="group" aria-label="Speech length">
          {DURATION_OPTIONS.map((mins) => (
            <button
              key={mins}
              type="button"
              className={`btn btn-compact ${durationMinutes === mins ? "btn-primary" : "btn-secondary"}`}
              disabled={recording}
              onClick={() => setDurationMinutes(mins)}
            >
              {mins} min
            </button>
          ))}
        </div>

        <label className="accent-select-wrap">
          <span className="sr-only">Speech recognition accent</span>
          <select
            className="accent-select"
            value={accentLang}
            disabled={recording}
            onChange={(e) => setAccentLang(e.target.value)}
            aria-label="Speech recognition accent"
          >
            {ACCENT_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="camera-toggle">
          <input
            type="checkbox"
            checked={useCamera}
            disabled={recording}
            onChange={(e) => setUseCamera(e.target.checked)}
          />
          <span>Include camera</span>
        </label>
      </div>

      {recording && (
        <div className="plain-callout tint-violet">
          <span className="callout-label">
            Recording live — stops &amp; analyzes automatically at 00:00
          </span>
          <p className="timer-readout">{formatClock(remaining)}</p>
          <div className="timer-track">
            <div className="timer-fill" style={{ width: `${progressPct}%` }} />
          </div>
          {micStatus && <p className="mic-status-line">{micStatus}</p>}
          {interimText && (
            <p className="interim-preview">
              <span className="muted">Hearing now: </span>
              {interimText}
            </p>
          )}
        </div>
      )}

      {!recording && micStatus && (
        <p className="ai-note">{micStatus}</p>
      )}

      {useCamera && (
        <div className="camera-preview-wrap">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="camera-preview"
          />
        </div>
      )}

      <div className="coach-recorder-row">
        {!recording ? (
          <button type="button" className="btn btn-primary" onClick={startRecording}>
            Start {durationMinutes}-min recording
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              stopMedia();
              setMicStatus("Recording stopped. Review your words below, then click Analyze my speech.");
            }}
          >
            Stop recording
          </button>
        )}

        <button
          type="button"
          className="btn btn-primary"
          onClick={runAnalysis}
          disabled={analyzing}
        >
          {analyzing ? "Analyzing..." : "Analyze my speech"}
        </button>
      </div>

      {unclearWords.length > 0 && (
        <div className="plain-callout tint-blush">
          <span className="callout-label">
            Pronounced phrases that sounded unclear (say slowly next time)
          </span>
          <div className="tag-list">
            {unclearWords.map((word, idx) => (
              <span key={idx} className="tag-pill">
                {word}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="field-group">
        <label htmlFor="speech-transcript">
          Speech transcript (auto-captured clearly — edit or dictate with Wispr Flow)
        </label>
        <textarea
          id="speech-transcript"
          className="coach-textarea"
          rows={5}
          placeholder={`Speak for ${durationMinutes} minute${durationMinutes > 1 ? "s" : ""}. Your words appear live here, and analysis runs automatically when the timer ends.`}
          value={transcript}
          onChange={(e) => {
            transcriptRef.current = e.target.value;
            finalTranscriptRef.current = `${e.target.value} `;
            setTranscript(e.target.value);
          }}
        />
      </div>

      {error && <p className="error-message">{error}</p>}

      {feedback && (
        <div className="coach-report fade-rise">
          <div className="report-top">
            <div>
              <span className="callout-label">Today&apos;s speaking score</span>
              <p className="report-score">{feedback.score} / 100</p>
              {feedback.score_reason && (
                <p className="muted score-reason-text">{feedback.score_reason}</p>
              )}
            </div>
            <span className="meta-pill">{feedback.practiced_on}</span>
          </div>

          <div className="rubric-grid">
            <div className="rubric-card tint-violet">
              <span className="rubric-label">Clarity</span>
              <strong className="rubric-value">{feedback.clarity_score ?? 0}/25</strong>
              <div className="rubric-bar">
                <div style={{ width: `${Math.round(((feedback.clarity_score ?? 0) / 25) * 100)}%` }} />
              </div>
            </div>
            <div className="rubric-card tint-blue">
              <span className="rubric-label">Grammar</span>
              <strong className="rubric-value">{feedback.grammar_score ?? 0}/25</strong>
              <div className="rubric-bar">
                <div style={{ width: `${Math.round(((feedback.grammar_score ?? 0) / 25) * 100)}%` }} />
              </div>
            </div>
            <div className="rubric-card tint-mint">
              <span className="rubric-label">Fluency</span>
              <strong className="rubric-value">{feedback.fluency_score ?? 0}/25</strong>
              <div className="rubric-bar">
                <div style={{ width: `${Math.round(((feedback.fluency_score ?? 0) / 25) * 100)}%` }} />
              </div>
            </div>
            <div className="rubric-card tint-blush">
              <span className="rubric-label">Vocabulary</span>
              <strong className="rubric-value">{feedback.vocabulary_score ?? 0}/25</strong>
              <div className="rubric-bar">
                <div style={{ width: `${Math.round(((feedback.vocabulary_score ?? 0) / 25) * 100)}%` }} />
              </div>
            </div>
          </div>

          {feedback.summary && (
            <div className="plain-callout tint-blue">
              <span className="callout-label">Summary</span>
              <p>{feedback.summary}</p>
            </div>
          )}

          <div className="plain-callout tint-violet">
            <span className="callout-label">Progress compared to previous speech</span>
            <p>{feedback.progress_vs_previous}</p>
          </div>

          {feedback.unclear_words?.length > 0 && (
            <div className="plain-callout tint-blush">
              <span className="callout-label">Pronunciation clarity check</span>
              <p>
                Practice pronouncing these clearly and slowly:{" "}
                <strong>{feedback.unclear_words.join(", ")}</strong>
              </p>
            </div>
          )}

          <div className="report-two-col">
            <div className="plain-callout tint-blush">
              <span className="callout-label">Filler words &amp; mumbling</span>
              {feedback.filler_words?.length > 0 ? (
                <ul className="simple-bullets">
                  {feedback.filler_words.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p>No noticeable filler words or repeated words detected.</p>
              )}
            </div>

            <div className="plain-callout tint-mint">
              <span className="callout-label">Vocabulary gaps</span>
              {feedback.vocabulary_gaps?.length > 0 ? (
                <ul className="simple-bullets">
                  {feedback.vocabulary_gaps.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p>Strong vocabulary variety in this session.</p>
              )}
            </div>
          </div>

          <div className="plain-callout tint-mint">
            <span className="callout-label">Corrected version</span>
            <p>{feedback.corrected_text}</p>
          </div>

          {feedback.corrections?.length > 0 && (
            <div className="report-block">
              <h3>Grammar, word structure &amp; sentence making</h3>
              <ul className="correction-list">
                {feedback.corrections.map((item, idx) => (
                  <li key={idx} className="correction-item">
                    <p className="corr-old">{item.original}</p>
                    <p className="corr-new">{item.corrected}</p>
                    <p className="muted">{item.reason}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="report-two-col">
            <div className="plain-callout tint-blue">
              <span className="callout-label">Exactly what to improve for this speech</span>
              <ul className="simple-bullets">
                {(feedback.lacks || []).map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="plain-callout tint-blush">
              <span className="callout-label">Action drills for tomorrow</span>
              <ul className="simple-bullets">
                {(feedback.tomorrow_plan || []).map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          {feedback.strengths?.length > 0 && (
            <div className="report-block">
              <h3>What went well</h3>
              <ul className="simple-bullets">
                {feedback.strengths.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {history.length > 0 && (
        <div className="result-subsection">
          <h3>Your speaking progress</h3>
          <ul className="speech-history-list">
            {history.map((item) => (
              <li key={item.id} className="speech-history-item">
                <div>
                  <strong>{item.topic}</strong>
                  <span className="muted"> — {item.practiced_on}</span>
                </div>
                <span className="meta-pill tint-blue">{item.score}/100</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
