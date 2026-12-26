import { useState, useEffect, useRef, useCallback } from "react";
import { analyzeSpeech, getSpeechHistory } from "../api";

function formatClock(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function SpeechCoach({
  topic = "Daily speaking practice",
  initialDuration = 1,
  autoStart = false,
}) {
  const [durationMinutes, setDurationMinutes] = useState(initialDuration);
  const [useCamera, setUseCamera] = useState(false);
  const [recording, setRecording] = useState(false);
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

  const stopMedia = useCallback(() => {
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
    setRecording(false);
  }, []);

  const runAnalysis = useCallback(async () => {
    stopMedia();
    setError("");

    const text = transcriptRef.current.trim();
    if (text.length < 8) {
      setError(
        "Recording finished, but not enough speech text was captured. Type or dictate your speech below with Wispr Flow and click Analyze my speech."
      );
      return;
    }

    setAnalyzing(true);
    try {
      const result = await analyzeSpeech({
        topic,
        transcript: text,
        durationSeconds: elapsedRef.current,
      });
      setFeedback(result);
      setHistory((prev) => [result, ...prev].slice(0, 10));
    } catch (err) {
      setError(err.message);
    } finally {
      setAnalyzing(false);
    }
  }, [stopMedia, topic]);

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
    if (recording) return;
    setError("");
    setFeedback(null);
    setElapsed(0);
    elapsedRef.current = 0;
    finalTranscriptRef.current = "";
    transcriptRef.current = "";
    setTranscript("");

    const hasMedia = Boolean(navigator.mediaDevices?.getUserMedia);
    if (hasMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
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
          "Could not access microphone/camera. You can still type or dictate your speech below with Wispr Flow."
        );
      }
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";
      rec.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const chunk = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscriptRef.current += `${chunk} `;
          } else {
            interim += chunk;
          }
        }
        const combined = `${finalTranscriptRef.current}${interim}`.trim();
        transcriptRef.current = combined;
        setTranscript(combined);
      };
      rec.onerror = () => {
        // Fallback: user can still type or dictate with Wispr Flow
      };
      rec.onend = () => {
        if (recognitionRef.current === rec) {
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
        // ignore start error
      }
    }

    setRecording(true);
    const limitSeconds = durationMinutes * 60;
    const startMs = Date.now();
    timerRef.current = setInterval(() => {
      const secs = Math.floor((Date.now() - startMs) / 1000);
      elapsedRef.current = secs;
      setElapsed(secs);
      // Automatically stop and analyze when the 1- or 2-minute timer ends
      if (secs >= limitSeconds) {
        runAnalysis();
      }
    }, 500);
  }, [recording, useCamera, durationMinutes, runAnalysis]);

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
          <button
            type="button"
            className={`btn btn-compact ${durationMinutes === 1 ? "btn-primary" : "btn-secondary"}`}
            disabled={recording}
            onClick={() => setDurationMinutes(1)}
          >
            1 min
          </button>
          <button
            type="button"
            className={`btn btn-compact ${durationMinutes === 2 ? "btn-primary" : "btn-secondary"}`}
            disabled={recording}
            onClick={() => setDurationMinutes(2)}
          >
            2 min
          </button>
        </div>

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
          <span className="callout-label">Recording live — stops automatically at 00:00</span>
          <p className="timer-readout">{formatClock(remaining)}</p>
          <div className="timer-track">
            <div className="timer-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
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
          <button type="button" className="btn btn-secondary" onClick={stopMedia}>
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

      <div className="field-group">
        <label htmlFor="speech-transcript">
          Speech transcript (auto-captured or dictate with Wispr Flow)
        </label>
        <textarea
          id="speech-transcript"
          className="coach-textarea"
          rows={5}
          placeholder={`Speak for ${durationMinutes} minute${durationMinutes > 1 ? "s" : ""}. Your words appear here, and analysis runs automatically when the timer ends.`}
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
            </div>
            <span className="meta-pill">{feedback.practiced_on}</span>
          </div>

          {feedback.summary && (
            <div className="plain-callout tint-blue">
              <span className="callout-label">Summary</span>
              <p>{feedback.summary}</p>
            </div>
          )}

          <div className="plain-callout tint-violet">
            <span className="callout-label">Progress compared to previous day</span>
            <p>{feedback.progress_vs_previous}</p>
          </div>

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
              <span className="callout-label">Areas to improve today</span>
              <ul className="simple-bullets">
                {(feedback.lacks || []).map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="plain-callout tint-blush">
              <span className="callout-label">Build this tomorrow</span>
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
