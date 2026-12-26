import { Link } from "react-router-dom";
import {
  ArrowIcon,
  BookIcon,
  CompassIcon,
  LayersIcon,
  SearchIcon,
} from "../components/Icons";

const FEATURES = [
  {
    title: "Know a New Word",
    description: "Search dictionary meanings, AI plain-words lines, tone variations, and sentence checks.",
    icon: SearchIcon,
    tint: "tint-violet",
  },
  {
    title: "Speaking Coach",
    description: "Prep with a 10-minute timer, record a 1–2 minute speech, and get daily AI progress feedback.",
    icon: CompassIcon,
    tint: "tint-blue",
  },
  {
    title: "Flashcards & Suggestions",
    description: "Review with spaced repetition, delete or clear cards, and get AI recommendations.",
    icon: LayersIcon,
    tint: "tint-mint",
  },
  {
    title: "Smart AI Quiz",
    description: "Test your saved deck with fill-in-the-blank and real-world scenario questions.",
    icon: BookIcon,
    tint: "tint-blush",
  },
];

const STEPS = [
  { number: "1", title: "Search", text: "Look up a word and check its tones." },
  { number: "2", title: "Practice", text: "Write and check your own sentence." },
  { number: "3", title: "Speak", text: "Deliver a 1–2 min timed speech." },
  { number: "4", title: "Review", text: "Flip flashcards and take the quiz." },
  { number: "5", title: "Grow", text: "Track lacks and daily progress." },
];

export default function HelpPage() {
  return (
    <div className="help-page">
      {/* Header & core guides */}
      <section className="aura-section aura-hero">
        <div className="container-wide">
          <div className="section-heading fade-rise">
            <p className="eyebrow">Help center</p>
            <h1 className="page-title">Help &amp; Guide</h1>
            <p className="section-note">
              Everything you need to know about using Search To Know, Wispr Flow, AI speaking feedback, and building your vocabulary day by day.
            </p>
          </div>

          <div className="help-grid fade-rise">
            <article className="glass-card help-card tint-violet">
              <h3>What this app is for</h3>
              <p>
                Search To Know helps you understand unfamiliar English words in plain
                language, practice using them in sentences and tones, record short timed
                speeches with AI feedback, and remember every word with spaced-repetition
                flashcards and smart quizzes.
              </p>
            </article>

            <article className="glass-card help-card tint-blue">
              <h3>How to use Wispr Flow</h3>
              <ol className="help-steps">
                <li>Click inside the search bar, <strong>Practice your own sentence</strong> box, or the <strong>Speech transcript</strong> box.</li>
                <li>Hold your Wispr Flow hotkey to start voice dictation.</li>
                <li>Speak clearly instead of typing, then release when finished.</li>
                <li>Click <strong>Search</strong>, <strong>Check sentence</strong>, or <strong>Analyze my speech</strong> to get instant feedback.</li>
              </ol>
            </article>

            <article className="glass-card help-card tint-mint">
              <h3>How to improve your word list</h3>
              <ol className="help-steps">
                <li>Focus on 2 to 3 new words per day instead of cramming.</li>
                <li>Read the <em>In plain words</em> line, memory trick, and examples aloud.</li>
                <li>Write one original sentence and check it with <strong>Check sentence</strong>.</li>
                <li>Review due flashcards daily, take the <strong>Smart Quiz</strong>, and remove mastered or unwanted cards anytime.</li>
              </ol>
            </article>
          </div>
        </div>
      </section>

      {/* Complete guide to all AI features */}
      <section className="aura-section aura-blue">
        <div className="container-wide">
          <div className="section-heading">
            <p className="eyebrow">How to use each feature</p>
            <h2>Feature guide</h2>
          </div>

          <div className="help-grid fade-rise">
            <article className="glass-card help-card tint-violet">
              <h3>Speaking Coach &amp; Timers</h3>
              <ol className="help-steps">
                <li>Open <strong>Get a Random Topic</strong>, choose a level, and pick <strong>1 min speech</strong> or <strong>2 min speech</strong>.</li>
                <li>Click <strong>Get a random topic</strong> to reveal an unseen word/phrase and start the 10:00 prep timer.</li>
                <li>When 10:00 ends, a brief chime plays and your <strong>1- or 2-minute timer + recording</strong> starts automatically (with optional camera).</li>
                <li>When the speaking timer hits 00:00, recording stops and AI automatically shows your <strong>Summary</strong>, <strong>Filler words &amp; mumbling</strong>, <strong>Vocabulary gaps</strong>, grammar &amp; sentence corrections, tomorrow&apos;s plan, and comparison against your previous day.</li>
              </ol>
            </article>

            <article className="glass-card help-card tint-blue">
              <h3>Tone Variations &amp; Sentence Checker</h3>
              <ol className="help-steps">
                <li>Search any word on <strong>Search</strong> to get dictionary meanings, plain words, examples, and a memory trick.</li>
                <li>Click <strong>Show tones</strong> to see how the word sounds in casual chat, formal writing, and interviews.</li>
                <li>Use <strong>Practice your own sentence</strong> to check grammar and word usage and get an improved version.</li>
              </ol>
            </article>

            <article className="glass-card help-card tint-mint">
              <h3>Flashcards, Suggestions &amp; Quiz</h3>
              <ol className="help-steps">
                <li>On <strong>Flashcards</strong>, click <strong>Generate flashcards</strong> to turn recent searches into flip cards.</li>
                <li>Use <strong>Space</strong> to flip, <strong>Left Arrow</strong> for Forgot, <strong>Right Arrow</strong> for Remembered, and <strong>Enter</strong> for next card (or swipe on phones).</li>
                <li>Click the <strong>X</strong> on any saved card to delete it, or <strong>Clear all</strong> to reset your deck.</li>
                <li>Click <strong>Get suggestions</strong> for AI word recommendations based on your tricky cards, then open <strong>Quiz</strong> for scenario questions.</li>
              </ol>
            </article>
          </div>
        </div>
      </section>

      {/* Why it helps */}
      <section className="aura-section compact-section">
        <div className="container-wide">
          <div className="glass-card info-drawer fade-rise">
            <h2>How daily speaking progress works</h2>
            <p>
              Every time you analyze a speech, Search To Know saves your transcript, score,
              corrections, and areas to improve inside your local SQLite database. On your next
              speech, the AI coach compares your new transcript against your previous session so
              you can clearly see what improved and what to focus on tomorrow.
            </p>
            <p>
              Because browser permissions control microphones and cameras, allow mic/camera access
              when prompted. If a browser does not support live speech-to-text, you can always
              dictate or type directly into the transcript box.
            </p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="aura-section aura-violet">
        <div className="container-wide">
          <div className="section-heading">
            <p className="eyebrow">Overview</p>
            <h2>What you can do</h2>
          </div>
          <div className="feature-grid">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article
                  key={feature.title}
                  className={`glass-card feature-card ${feature.tint} fade-rise`}
                >
                  <div className="icon-badge">
                    <Icon />
                  </div>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Workflow */}
      <section className="aura-section aura-mint">
        <div className="container-wide">
          <div className="section-heading">
            <p className="eyebrow">Workflow</p>
            <h2>How it works</h2>
          </div>
          <ol className="steps-row">
            {STEPS.map((step) => (
              <li key={step.number} className="step-item fade-rise">
                <span className="step-circle">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="aura-section aura-blush">
        <div className="container-wide">
          <div className="glass-card cta-panel fade-rise">
            <p className="eyebrow">Ready to practice</p>
            <h2>Turn every new word into one you speak naturally.</h2>
            <p className="cta-copy">
              Look up a word, practice it in your own sentence, or start a timed speaking session today.
            </p>
            <div className="hero-actions">
              <Link to="/search" className="btn btn-primary">
                <span>Know a New Word</span>
                <span className="btn-arrow">
                  <ArrowIcon />
                </span>
              </Link>
              <Link to="/spin" className="btn btn-secondary">
                Get a Random Topic
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
