import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { getDeck, getProfile } from "../api";
import {
  ArrowIcon,
  CompassIcon,
  LayersIcon,
  SearchIcon,
} from "../components/Icons";

function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function HomePage({ user }) {
  const [profile, setProfile] = useState(null);
  const [deck, setDeck] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [displayStreak, setDisplayStreak] = useState(0);

  useEffect(() => {
    async function loadStats() {
      try {
        const [savedProfile, savedDeck] = await Promise.all([
          getProfile(),
          getDeck(),
        ]);
        setProfile(savedProfile);
        setDeck(savedDeck);
      } catch {
        setLoadError(true);
      }
    }

    loadStats();
  }, []);

  const streak = profile?.current_streak ?? 0;

  useEffect(() => {
    if (!profile) return;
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
  }, [profile, streak]);

  const today = dayKey();
  const wordsSearched = profile ? profile.words_searched_this_week : "—";
  const wordsSaved = deck ? deck.length : "—";
  const streakLabel = profile ? displayStreak : "—";
  const dueToday = deck
    ? deck.filter((card) => (card.nextReview ?? today) <= today).length
    : "—";

  return (
    <div className="home-page">
      {/* Focused 3-card hub */}
      <section className="aura-section aura-hero">
        <div className="container-wide">
          <div className="hub-header fade-rise">
            <p className="eyebrow">
              {user?.name ? `Welcome, ${user.name}` : "Search To Know"}
            </p>
            <h1 className="hero-headline">
              Search Learn
              <br />
              <span className="hero-accent">& Remember</span>
            </h1>
          </div>

          <div className="quick-hub">
            <Link to="/search" className="glass-card hub-card tint-violet fade-rise">
              <div className="icon-badge">
                <SearchIcon />
              </div>
              <h2>Know a New Word</h2>
              <p>Look up meanings, plain words, and real examples.</p>
              <span className="hub-action">
                <span>Open</span>
                <ArrowIcon />
              </span>
            </Link>

            <Link to="/spin" className="glass-card hub-card tint-blue fade-rise">
              <div className="icon-badge">
                <CompassIcon />
              </div>
              <h2>Search random topic</h2>
              <p>Discover an uncommon word or refined phrase.</p>
              <span className="hub-action">
                <span>Open</span>
                <ArrowIcon />
              </span>
            </Link>

            <Link to="/flashcards" className="glass-card hub-card tint-mint fade-rise">
              <div className="icon-badge">
                <LayersIcon />
              </div>
              <h2>Flashcards</h2>
              <p>Review saved words with spaced repetition.</p>
              <span className="hub-action">
                <span>Open</span>
                <ArrowIcon />
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* Live progress overview */}
      <section className="aura-section aura-blue">
        <div className="container-wide">
          <div className="section-heading">
            <p className="eyebrow">Live overview</p>
            <h2>Your progress</h2>
            {loadError && (
              <p className="section-note">
                Connect the backend server to see your saved stats.
              </p>
            )}
          </div>
          <div className="stats-grid">
            <div className="glass-card stat-card fade-rise">
              <span className="stat-value">{wordsSearched}</span>
              <span className="stat-label">Words searched</span>
              <span className="stat-sub">This week</span>
            </div>
            <div className="glass-card stat-card fade-rise">
              <span className="stat-value">{wordsSaved}</span>
              <span className="stat-label">Words saved</span>
              <span className="stat-sub">In your deck</span>
            </div>
            <div className="glass-card stat-card fade-rise">
              <span className="stat-value">{streakLabel}</span>
              <span className="stat-label">Current streak</span>
              <span className="stat-sub">
                {profile?.current_streak === 1 ? "Day in a row" : "Days in a row"}
              </span>
            </div>
            <div className="glass-card stat-card fade-rise">
              <span className="stat-value">{dueToday}</span>
              <span className="stat-label">Cards due today</span>
              <span className="stat-sub">Ready to review</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
