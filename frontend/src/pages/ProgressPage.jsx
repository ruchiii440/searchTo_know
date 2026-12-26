import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { getMyProgress } from "../api";

const TYPE_TINTS = {
  "Word Search": "tint-violet",
  "Saved Word": "tint-mint",
  "Speech & Grammar": "tint-blue",
};

export default function ProgressPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const res = await getMyProgress();
        setData(res);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const today = data?.today_summary;
  const week = data?.week_summary;
  const breakdown = data?.daily_breakdown || [];
  const activity = data?.recent_activity || [];

  const maxDailyTotal = Math.max(
    1,
    ...breakdown.map((d) => d.searches + d.saves + d.speeches)
  );

  return (
    <div className="inner-page aura-section aura-blue">
      <div className="container-wide stack-lg">
        <section className="glass-card panel-pad fade-rise">
          <p className="eyebrow">Daily &amp; weekly log</p>
          <h1 className="page-title">My Progress</h1>
          <p className="muted">
            Every word you search, card you save, and speech or grammar correction you complete appears here.
          </p>
          {error && <p className="error-message">{error}</p>}
        </section>

        {loading && (
          <section className="glass-card panel-pad">
            <p className="muted">Loading your activity...</p>
          </section>
        )}

        {!loading && data && (
          <>
            {/* Today */}
            <section className="progress-section fade-rise">
              <div className="section-heading">
                <p className="eyebrow">{data.today}</p>
                <h2>Today&apos;s activity</h2>
              </div>
              <div className="stats-grid">
                <div className="glass-card stat-card tint-violet">
                  <span className="stat-value">{today.words_searched}</span>
                  <span className="stat-label">Words searched</span>
                  <span className="stat-sub">Unique today</span>
                </div>
                <div className="glass-card stat-card tint-mint">
                  <span className="stat-value">{today.words_saved}</span>
                  <span className="stat-label">Words saved</span>
                  <span className="stat-sub">Added to deck</span>
                </div>
                <div className="glass-card stat-card tint-blue">
                  <span className="stat-value">{today.speeches_completed}</span>
                  <span className="stat-label">Speeches delivered</span>
                  <span className="stat-sub">Completed today</span>
                </div>
                <div className="glass-card stat-card tint-blush">
                  <span className="stat-value">{today.corrections_practiced}</span>
                  <span className="stat-label">Grammar corrections</span>
                  <span className="stat-sub">Reviewed today</span>
                </div>
              </div>
            </section>

            {/* This week */}
            <section className="progress-section fade-rise">
              <div className="section-heading">
                <p className="eyebrow">Last 7 days</p>
                <h2>This week</h2>
                <p className="section-note">
                  {week.total_active_days >= 3 && week.most_active_weekday
                    ? `You study most on ${week.most_active_weekday}s.`
                    : "Keep studying to see your most active weekday."}
                </p>
              </div>
              <div className="stats-grid">
                <div className="glass-card stat-card">
                  <span className="stat-value">{week.words_searched}</span>
                  <span className="stat-label">Words searched</span>
                  <span className="stat-sub">This week</span>
                </div>
                <div className="glass-card stat-card">
                  <span className="stat-value">{week.words_saved}</span>
                  <span className="stat-label">Words saved</span>
                  <span className="stat-sub">{week.cards_reviewed} reviewed</span>
                </div>
                <div className="glass-card stat-card">
                  <span className="stat-value">{week.speeches_completed}</span>
                  <span className="stat-label">Speeches</span>
                  <span className="stat-sub">
                    {week.corrections_practiced} corrections
                  </span>
                </div>
                <div className="glass-card stat-card">
                  <span className="stat-value">{week.current_streak}</span>
                  <span className="stat-label">Current streak</span>
                  <span className="stat-sub">
                    {week.study_days} active {week.study_days === 1 ? "day" : "days"} this week
                  </span>
                </div>
              </div>
            </section>

            {/* 7-day breakdown */}
            <section className="glass-card panel-pad fade-rise">
              <h3>7-day breakdown</h3>
              <ul className="day-breakdown">
                {breakdown.map((item) => {
                  const total = item.searches + item.saves + item.speeches;
                  const widthPct = Math.round((total / maxDailyTotal) * 100);
                  return (
                    <li key={item.day} className="day-row">
                      <span className="day-name">
                        <strong>{item.label}</strong>
                        <span className="muted"> {item.day.slice(5)}</span>
                      </span>
                      <div className="day-bar-track" aria-hidden="true">
                        <div
                          className="day-bar-fill"
                          style={{ width: `${total > 0 ? Math.max(widthPct, 6) : 0}%` }}
                        />
                      </div>
                      <span className="day-counts muted">
                        {item.searches} search · {item.saves} save · {item.speeches} speech
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* Recent activity feed */}
            <section className="glass-card panel-pad fade-rise">
              <div className="section-row">
                <h3>Recent daily activity</h3>
                <div className="rec-actions">
                  <Link to="/search" className="btn btn-secondary btn-compact">
                    Search word
                  </Link>
                  <Link to="/spin" className="btn btn-primary btn-compact">
                    Deliver speech
                  </Link>
                </div>
              </div>

              {activity.length === 0 ? (
                <p className="muted">
                  No activity recorded yet. Search a word, save a flashcard, or deliver a speech to start tracking.
                </p>
              ) : (
                <ul className="activity-list">
                  {activity.map((item) => (
                    <li key={item.id} className="activity-row">
                      <div className="activity-main">
                        <span
                          className={`meta-pill ${TYPE_TINTS[item.type] || ""}`}
                        >
                          {item.type}
                        </span>
                        <div>
                          <strong className="activity-title">{item.title}</strong>
                          <p className="muted activity-detail">{item.detail}</p>
                        </div>
                      </div>
                      <span className="muted activity-date">{item.date}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
