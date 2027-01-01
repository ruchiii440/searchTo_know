import { useState, useRef, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { ArrowIcon, CloseIcon } from "../components/Icons";
import SpeechCoach from "../components/SpeechCoach";
import {
  getRandomTopics,
  getRandomTopicHistory,
  saveRandomTopicHistory,
  deleteRandomTopicHistory,
} from "../api";

const SHUFFLE_INTERVAL_MS = 85;
const SHUFFLE_DURATION_MS = 1600;
const TIMER_TOTAL_SECONDS = 10 * 60; // 10 minutes
const SEEN_BACKUP_KEY = "stk_seen_topics";
const HISTORY_BACKUP_KEY = "stk_topic_history";
const ORIGINAL_TITLE = "Search To Know";

const LEVELS = [
  { id: "intermediate", label: "Intermediate" },
  { id: "advanced", label: "Advanced" },
  { id: "ielts", label: "IELTS" },
];

const SPEECH_DURATIONS = [1, 2, 5];

function loadSeenBackup() {
  try {
    const raw = localStorage.getItem(SEEN_BACKUP_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSeenBackup(list) {
  try {
    localStorage.setItem(SEEN_BACKUP_KEY, JSON.stringify(list.slice(-300)));
  } catch {
    // ignore storage quota errors
  }
}

function loadHistoryBackup() {
  try {
    const raw = localStorage.getItem(HISTORY_BACKUP_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistoryBackup(list) {
  try {
    localStorage.setItem(HISTORY_BACKUP_KEY, JSON.stringify(list.slice(0, 150)));
  } catch {
    // ignore storage quota errors
  }
}

function mergeHistory(serverRows, localRows) {
  const byKey = new Map();
  // Seed with local backup first, then let server rows supply authoritative IDs/flags
  for (const item of localRows || []) {
    const key = (item?.topic || "").trim().toLowerCase();
    if (!key) continue;
    byKey.set(key, item);
  }
  for (const item of serverRows || []) {
    const key = (item?.topic || "").trim().toLowerCase();
    if (!key) continue;
    const existing = byKey.get(key);
    byKey.set(key, {
      ...existing,
      ...item,
      recorded: Boolean(item.recorded || existing?.recorded),
    });
  }
  return Array.from(byKey.values());
}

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

function playAlarmRing(audioCtx) {
  if (!audioCtx) return;
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }

  const now = audioCtx.currentTime;
  const pattern = [
    { freq: 880, offset: 0, dur: 0.18 },
    { freq: 1174.66, offset: 0.2, dur: 0.2 },
    { freq: 880, offset: 0.45, dur: 0.18 },
    { freq: 1174.66, offset: 0.65, dur: 0.28 },
  ];

  pattern.forEach(({ freq, offset, dur }) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now + offset);

    gain.gain.setValueAtTime(0.001, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.32, now + offset + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + dur + 0.04);
  });

  if (typeof navigator !== "undefined" && navigator.vibrate) {
    try {
      navigator.vibrate([300, 150, 300]);
    } catch {
      // ignore vibration errors
    }
  }
}

export default function SpinPage() {
  const [level, setLevel] = useState("advanced");
  const [speechDuration, setSpeechDuration] = useState(1); // 1, 2, or 5 min
  const [shuffling, setShuffling] = useState(false);
  const [displayWord, setDisplayWord] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [revealKey, setRevealKey] = useState(0);

  const [secondsLeft, setSecondsLeft] = useState(null);
  const [alarmRinging, setAlarmRinging] = useState(false);
  const [showCoach, setShowCoach] = useState(false);
  const [autoStartCoach, setAutoStartCoach] = useState(false);

  const [topicHistory, setTopicHistory] = useState(loadHistoryBackup);
  const [historyFilter, setHistoryFilter] = useState("all");
  const [historyLoading, setHistoryLoading] = useState(true);

  const seenRef = useRef(loadSeenBackup());
  const shuffleTimer = useRef(null);
  const stopTimer = useRef(null);
  const countdownTimer = useRef(null);
  const alarmInterval = useRef(null);
  const titleBlinkInterval = useRef(null);
  const audioCtxRef = useRef(null);
  const coachWrapRef = useRef(null);

  const rememberSeen = useCallback((topicText) => {
    const key = (topicText || "").trim().toLowerCase();
    if (!key) return;
    if (!seenRef.current.includes(key)) {
      seenRef.current = [...seenRef.current, key];
      saveSeenBackup(seenRef.current);
    }
  }, []);

  const ensureAudioUnlocked = useCallback(() => {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContextClass();
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const stopAlarm = useCallback(() => {
    if (alarmInterval.current) {
      clearInterval(alarmInterval.current);
      alarmInterval.current = null;
    }
    if (titleBlinkInterval.current) {
      clearInterval(titleBlinkInterval.current);
      titleBlinkInterval.current = null;
    }
    document.title = ORIGINAL_TITLE;
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      try {
        navigator.vibrate(0);
      } catch {
        // ignore vibration cancel errors
      }
    }
    setAlarmRinging(false);
  }, []);

  const clearCountdown = useCallback(() => {
    if (countdownTimer.current) {
      clearInterval(countdownTimer.current);
      countdownTimer.current = null;
    }
  }, []);

  // Load saved random topic history on mount so topics never repeat or vanish across refreshes
  useEffect(() => {
    async function loadHistory() {
      const localRows = loadHistoryBackup();
      localRows.forEach((row) => rememberSeen(row.topic));
      try {
        const rows = await getRandomTopicHistory(100);
        const merged = mergeHistory(rows, localRows);
        setTopicHistory(merged);
        saveHistoryBackup(merged);
        merged.forEach((row) => rememberSeen(row.topic));
      } catch {
        // Keep local backup history if backend is temporarily unreachable
      } finally {
        setHistoryLoading(false);
      }
    }
    loadHistory();
  }, [rememberSeen]);

  const triggerAlarm = useCallback(() => {
    stopAlarm();
    setAlarmRinging(true);
    // Show the speaking studio so the user can immediately start recording,
    // WITHOUT auto-starting the microphone over the ringing alarm.
    setAutoStartCoach(false);
    setShowCoach(true);

    const ctx = ensureAudioUnlocked();
    playAlarmRing(ctx);

    // Keep ringing every 1.5s until the user starts recording (or clicks Silence alarm)
    alarmInterval.current = setInterval(() => {
      playAlarmRing(audioCtxRef.current);
    }, 1500);

    // Flash browser tab title so the user notices even on another tab
    let flash = false;
    titleBlinkInterval.current = setInterval(() => {
      flash = !flash;
      document.title = flash ? "TIME UP! — Start recording" : ORIGINAL_TITLE;
    }, 900);

    // Optional browser notification if permission granted
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        new Notification("Time is up — Search To Know", {
          body: "Your 10-minute prep timer ended. Start recording your speech now.",
        });
      } catch {
        // ignore notification errors
      }
    }
  }, [stopAlarm, ensureAudioUnlocked]);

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
  }, [clearCountdown, stopAlarm]);

  async function persistChosenTopic(chosen) {
    rememberSeen(chosen.topic);
    try {
      const saved = await saveRandomTopicHistory({
        topic: chosen.topic,
        search_word: chosen.search_word || chosen.topic,
        kind: chosen.kind || "Word",
        prompt: chosen.prompt || "",
        level,
      });
      setTopicHistory((prev) => {
        const withoutDup = prev.filter(
          (item) => item.topic.toLowerCase() !== saved.topic.toLowerCase()
        );
        const next = [saved, ...withoutDup];
        saveHistoryBackup(next);
        return next;
      });
    } catch {
      // Save locally so forgotten/unrecorded words still stay listed below across refreshes
      setTopicHistory((prev) => {
        const key = chosen.topic.toLowerCase();
        if (prev.some((item) => item.topic.toLowerCase() === key)) return prev;
        const next = [
          {
            id: `local-${Date.now()}`,
            topic: chosen.topic,
            search_word: chosen.search_word || chosen.topic,
            kind: chosen.kind || "Word",
            prompt: chosen.prompt || "",
            level,
            recorded: false,
            created_on: new Date().toISOString().slice(0, 10),
          },
          ...prev,
        ];
        saveHistoryBackup(next);
        return next;
      });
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

    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let topics;
    try {
      topics = await getRandomTopics(seenRef.current, {
        level,
        aiFirst: true,
      });
    } catch (err) {
      // Never wipe seenRef here — doing so caused duplicate topics!
      setError(err.message || "Could not load a new unique random topic right now.");
      setShuffling(false);
      return;
    }

    const seenSet = new Set(seenRef.current);
    const unseenTopics = (topics || []).filter(
      (item) => item?.topic && !seenSet.has(item.topic.trim().toLowerCase())
    );
    const chosen = unseenTopics[0] || topics?.[0];

    if (!chosen) {
      setError("No new unique topics available right now. Please try again.");
      setShuffling(false);
      return;
    }

    const visualShuffle = shuffleList(topics);

    if (prefersReduced) {
      setDisplayWord(chosen.topic);
      setResult(chosen);
      setRevealKey((k) => k + 1);
      setShuffling(false);
      persistChosenTopic(chosen);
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
      persistChosenTopic(chosen);
      startTenMinuteTimer();
    }, SHUFFLE_DURATION_MS);
  }

  function handleSpeakNow(autoStart = false) {
    ensureAudioUnlocked();
    stopAlarm();
    setAutoStartCoach(autoStart);
    setShowCoach(true);
    setTimeout(() => {
      coachWrapRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }

  function handleRecordPreviousTopic(item) {
    ensureAudioUnlocked();
    stopAlarm();
    clearCountdown();
    setSecondsLeft(null);
    setError("");
    setResult({
      topic: item.topic,
      search_word: item.search_word || item.topic,
      kind: item.kind || "Word",
      prompt: item.prompt || `Speak about "${item.topic}".`,
    });
    setDisplayWord(item.topic);
    setRevealKey((k) => k + 1);
    setAutoStartCoach(false);
    setShowCoach(true);
    setTimeout(() => {
      coachWrapRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }

  function handleSpeechAnalyzed(finishedTopic) {
    const key = (finishedTopic || "").trim().toLowerCase();
    setTopicHistory((prev) => {
      const next = prev.map((item) =>
        item.topic.toLowerCase() === key ? { ...item, recorded: true } : item
      );
      saveHistoryBackup(next);
      return next;
    });
  }

  async function handleDeleteHistoryItem(item) {
    if (String(item.id).startsWith("local-")) {
      setTopicHistory((prev) => {
        const next = prev.filter((row) => row.id !== item.id);
        saveHistoryBackup(next);
        return next;
      });
      return;
    }
    try {
      await deleteRandomTopicHistory(item.id);
      setTopicHistory((prev) => {
        const next = prev.filter((row) => row.id !== item.id);
        saveHistoryBackup(next);
        return next;
      });
    } catch (err) {
      setError(err.message);
    }
  }

  function handleTestAlarm() {
    const ctx = ensureAudioUnlocked();
    playAlarmRing(ctx);
  }

  const timerProgress =
    secondsLeft !== null ? Math.round((secondsLeft / TIMER_TOTAL_SECONDS) * 100) : 0;

  const pendingCount = topicHistory.filter((item) => !item.recorded).length;
  const filteredHistory = topicHistory.filter((item) => {
    if (historyFilter === "pending") return !item.recorded;
    if (historyFilter === "recorded") return item.recorded;
    return true;
  });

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

                <div className="spotlight-links">
                  <Link
                    to={`/search?q=${encodeURIComponent(result.topic)}`}
                    className="btn btn-secondary btn-compact"
                  >
                    Look up meaning
                  </Link>
                </div>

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
                      <div className="alarm-banner" role="alert">
                        <p>Time is up — alarm is ringing until you start recording.</p>
                        <div className="alarm-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-compact"
                            onClick={() => handleSpeakNow(true)}
                          >
                            Start recording &amp; stop alarm
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-compact"
                            onClick={stopAlarm}
                          >
                            Silence alarm
                          </button>
                        </div>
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
          {SPEECH_DURATIONS.map((mins) => (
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
          <button
            type="button"
            className="level-pill"
            onClick={handleTestAlarm}
            title="Preview the alarm ringtone"
          >
            Test alarm
          </button>
        </div>

        {result && !showCoach && (
          <button
            type="button"
            className="btn btn-secondary btn-compact"
            onClick={() => handleSpeakNow(false)}
          >
            Start speaking now
          </button>
        )}

        {error && <p className="error-message">{error}</p>}

        {showCoach && (
          <div ref={coachWrapRef} className="coach-anchor">
            <SpeechCoach
              key={`${result?.topic || "practice"}-${revealKey}-${speechDuration}`}
              topic={result?.topic || "Daily speaking practice"}
              initialDuration={speechDuration}
              autoStart={autoStartCoach}
              onRecordingStart={stopAlarm}
              onAnalysisDone={handleSpeechAnalyzed}
            />
          </div>
        )}

        <section className="glass-card panel-pad topic-history-card fade-rise">
          <div className="section-row">
            <div className="topic-history-heading">
              <p className="eyebrow">Never lose a word</p>
              <h2>Random topic history</h2>
            </div>
            <div className="tag-list">
              {pendingCount > 0 && (
                <span className="meta-pill tint-blush">
                  {pendingCount} waiting to record
                </span>
              )}
              <span className="meta-pill tint-violet">
                {topicHistory.length} unique {topicHistory.length === 1 ? "topic" : "topics"}
              </span>
            </div>
          </div>

          {topicHistory.length > 0 && (
            <div className="level-row" role="group" aria-label="Filter topic history">
              <button
                type="button"
                className={`level-pill${historyFilter === "all" ? " is-active" : ""}`}
                onClick={() => setHistoryFilter("all")}
              >
                All ({topicHistory.length})
              </button>
              <button
                type="button"
                className={`level-pill${historyFilter === "pending" ? " is-active" : ""}`}
                onClick={() => setHistoryFilter("pending")}
              >
                Not recorded ({pendingCount})
              </button>
              <button
                type="button"
                className={`level-pill${historyFilter === "recorded" ? " is-active" : ""}`}
                onClick={() => setHistoryFilter("recorded")}
              >
                Recorded ({topicHistory.length - pendingCount})
              </button>
            </div>
          )}

          {historyLoading && topicHistory.length === 0 ? (
            <p className="muted">Loading your topic history...</p>
          ) : filteredHistory.length === 0 ? (
            <p className="muted">
              {historyFilter === "pending"
                ? "Every word in your history has been recorded. Great work."
                : historyFilter === "recorded"
                  ? "No recorded speeches yet. Click Record this word on any topic to begin."
                  : "Your past random words will appear here so you can come back and record them anytime."}
            </p>
          ) : (
            <ul className="topic-history-list">
              {filteredHistory.map((item) => (
                <li key={item.id} className="topic-history-item">
                  <div className="topic-history-main">
                    <div className="topic-history-title-row">
                      <strong>{item.topic}</strong>
                      <span
                        className={`meta-pill ${item.recorded ? "tint-mint" : "tint-blush"}`}
                      >
                        {item.recorded ? "Recorded" : "Not recorded yet"}
                      </span>
                    </div>
                    <p className="muted topic-history-prompt">{item.prompt}</p>
                    <span className="muted topic-history-date">
                      {item.kind} · {item.created_on}
                    </span>
                  </div>
                  <div className="topic-history-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-compact"
                      onClick={() => handleRecordPreviousTopic(item)}
                    >
                      {item.recorded ? "Record again" : "Record this word"}
                    </button>
                    <Link
                      to={`/search?q=${encodeURIComponent(item.topic)}`}
                      className="btn btn-secondary btn-compact"
                    >
                      Meaning
                    </Link>
                    <button
                      type="button"
                      className="chip-delete-btn"
                      onClick={() => handleDeleteHistoryItem(item)}
                      aria-label={`Remove ${item.topic} from history`}
                      title="Remove from history"
                    >
                      <CloseIcon />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
