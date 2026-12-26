import { useState, useRef, useEffect } from "react";
import { ArrowIcon } from "../components/Icons";
import SpeechCoach from "../components/SpeechCoach";
import { getRandomTopics } from "../api";

const SHUFFLE_INTERVAL_MS = 85;
const SHUFFLE_DURATION_MS = 1600;
const TIMER_TOTAL_SECONDS = 10 * 60; // 10 minutes
const LEVELS = [
  { id: "intermediate", label: "Intermediate" },
  { id: "advanced", label: "Advanced" },
  { id: "ielts", label: "IELTS" },
];

function shuffleList(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function playChimeBurst(audioCtx) {
  if (!audioCtx) return;
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }

  const now = audioCtx.currentTime;
  const notes = [659.25, 783.99, 1046.5];

  notes.forEach((freq, idx) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now + idx * 0.22);

    gain.gain.setValueAtTime(0.001, now + idx * 0.22);
    gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.22 + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.22 + 0.45);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now + idx * 0.22);
    osc.stop(now + idx * 0.22 + 0.48);
  });
}

export default function SpinPage() {
  const [level, setLevel] = useState("advanced");
  const [speechDuration, setSpeechDuration] = useState(1); // 1 or 2 min
  const [shuffling, setShuffling] = useState(false);
  const [displayWord, setDisplayWord] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [revealKey, setRevealKey] = useState(0);

  const [secondsLeft, setSecondsLeft] = useState(null);
  const [alarmRinging, setAlarmRinging] = useState(false);
  const [showCoach, setShowCoach] = useState(false);
  const [autoStartCoach, setAutoStartCoach] = useState(false);

  const seenRef = useRef([]);
  const shuffleTimer = useRef(null);
  const stopTimer = useRef(null);
  const countdownTimer = useRef(null);
  const alarmInterval = useRef(null);
  const audioCtxRef = useRef(null);

  function stopAlarm() {
    if (alarmInterval.current) {
      clearTimeout(alarmInterval.current);
      alarmInterval.current = null;
    }
    setAlarmRinging(false);
  }

  function clearCountdown() {
    if (countdownTimer.current) {
      clearInterval(countdownTimer.current);
      countdownTimer.current = null;
    }
  }

  function triggerAlarm() {
    setAlarmRinging(true);
    setAutoStartCoach(true);
    setShowCoach(true);
    playChimeBurst(audioCtxRef.current);
    // Stop chime cue automatically after one quick replay so the microphone stays clear
    if (alarmInterval.current) clearTimeout(alarmInterval.current);
    alarmInterval.current = setTimeout(() => {
      setAlarmRinging(false);
      alarmInterval.current = null;
    }, 2500);
  }

  function startTenMinuteTimer() {
    clearCountdown();
    stopAlarm();
    setSecondsLeft(TIMER_TOTAL_SECONDS);

    const endTime = Date.now() + TIMER_TOTAL_SECONDS * 1000;
    countdownTimer.current = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining === 0) {
        clearCountdown();
        triggerAlarm();
      }
    }, 250);
  }

  useEffect(() => {
    return () => {
      if (shuffleTimer.current) clearInterval(shuffleTimer.current);
      if (stopTimer.current) clearTimeout(stopTimer.current);
      clearCountdown();
      stopAlarm();
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  function ensureAudioUnlocked() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContextClass();
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
  }

  async function handleGetRandomTopic() {
    if (shuffling) return;
    ensureAudioUnlocked();
    stopAlarm();
    clearCountdown();
    setSecondsLeft(null);
    setShowCoach(false);
    setAutoStartCoach(false);
    setError("");
    setShuffling(true);
    setResult(null);

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let topics;
    try {
      const fetched = await getRandomTopics(seenRef.current, {
        level,
        aiFirst: true,
      });
      // Keep the freshly generated AI topic at index 0 when available
      topics = fetched;
    } catch (err) {
      try {
        seenRef.current = [];
        const retry = await getRandomTopics([], { level, aiFirst: true });
        topics = retry;
      } catch {
        setError(err.message || "Could not load a random topic right now.");
        setShuffling(false);
        return;
      }
    }

    if (!topics || topics.length === 0) {
      setError("No new topics available right now.");
      setShuffling(false);
      return;
    }

    const chosen = topics[0];
    const visualShuffle = shuffleList(topics);
    if (!seenRef.current.includes(chosen.topic.toLowerCase())) {
      seenRef.current.push(chosen.topic.toLowerCase());
    }

    if (prefersReduced) {
      setDisplayWord(chosen.topic);
      setResult(chosen);
      setRevealKey((k) => k + 1);
      setShuffling(false);
      startTenMinuteTimer();
      return;
    }

    let ticker = 0;
    setDisplayWord(visualShuffle[0].topic);
    shuffleTimer.current = setInterval(() => {
      ticker = (ticker + 1) % visualShuffle.length;
      setDisplayWord(visualShuffle[ticker].topic);
    }, SHUFFLE_INTERVAL_MS);

    stopTimer.current = setTimeout(() => {
      clearInterval(shuffleTimer.current);
      shuffleTimer.current = null;
      setDisplayWord(chosen.topic);
      setResult(chosen);
      setRevealKey((k) => k + 1);
      setShuffling(false);
      startTenMinuteTimer();
    }, SHUFFLE_DURATION_MS);
  }

  function handleSpeakNow() {
    ensureAudioUnlocked();
    stopAlarm();
    setAutoStartCoach(false);
    setShowCoach(true);
  }

  const timerProgress =
    secondsLeft !== null ? Math.round((secondsLeft / TIMER_TOTAL_SECONDS) * 100) : 0;

  return (
    <div className="topic-page aura-section aura-violet">
      <div className="container-narrow topic-stage">
        <section
          className={`glass-card spotlight-card${shuffling ? " is-shuffling" : ""}${
            alarmRinging ? " is-alarm" : ""
          }`}
          aria-live="polite"
        >
          <div className="spotlight-glow" aria-hidden="true" />
          <div className="spotlight-body">
            {result ? (
              <div className="spotlight-content fade-rise" key={revealKey}>
                <p className="spotlight-word">{result.topic}</p>
                <p className="spotlight-prompt">{result.prompt}</p>

                {secondsLeft !== null && (
                  <div className="topic-timer">
                    <p className={`timer-readout${alarmRinging ? " is-done" : ""}`}>
                      {formatTime(secondsLeft)}
                    </p>
                    <div
                      className="timer-track"
                      role="progressbar"
                      aria-valuenow={timerProgress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="10-minute countdown timer"
                    >
                      <div
                        className="timer-fill"
                        style={{ width: `${timerProgress}%` }}
                      />
                    </div>
                    {alarmRinging && (
                      <div className="alarm-banner">
                        <p>Time is up.</p>
                        <button
                          type="button"
                          className="btn btn-secondary btn-compact"
                          onClick={stopAlarm}
                        >
                          Stop alarm
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : shuffling ? (
              <div className="spotlight-content">
                <p className="spotlight-word is-cycling">{displayWord}</p>
              </div>
            ) : (
              <div className="spotlight-content">
                <p className="spotlight-word">Let&apos;s start.</p>
              </div>
            )}
          </div>
        </section>

        <div className="topic-action">
          <button
            type="button"
            className="btn btn-primary btn-spin-cta"
            onClick={handleGetRandomTopic}
            disabled={shuffling}
          >
            <span>{shuffling ? "Shuffling..." : "Get a random topic"}</span>
            {!shuffling && (
              <span className="btn-arrow">
                <ArrowIcon />
              </span>
            )}
          </button>
        </div>

        <div className="level-row" role="group" aria-label="Vocabulary level and speech length">
          {LEVELS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`level-pill${level === item.id ? " is-active" : ""}`}
              onClick={() => setLevel(item.id)}
              disabled={shuffling}
            >
              {item.label}
            </button>
          ))}
          {[1, 2].map((mins) => (
            <button
              key={mins}
              type="button"
              className={`level-pill${speechDuration === mins ? " is-active" : ""}`}
              onClick={() => setSpeechDuration(mins)}
              disabled={shuffling}
            >
              {mins} min speech
            </button>
          ))}
        </div>

        {result && !showCoach && (
          <button
            type="button"
            className="btn btn-secondary btn-compact"
            onClick={handleSpeakNow}
          >
            Start speaking now
          </button>
        )}

        {error && <p className="error-message">{error}</p>}

        {showCoach && (
          <SpeechCoach
            key={`${result?.topic || "practice"}-${revealKey}`}
            topic={result?.topic || "Daily speaking practice"}
            initialDuration={speechDuration}
            autoStart={autoStartCoach}
          />
        )}
      </div>
    </div>
  );
}
