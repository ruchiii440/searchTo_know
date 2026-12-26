import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowIcon } from "../components/Icons";
import { generateSmartQuiz } from "../api";

export default function QuizPage() {
  const [questions, setQuestions] = useState([]);
  const [source, setSource] = useState("");
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleStart() {
    setLoading(true);
    setError("");
    setPicked(null);
    setIndex(0);
    setScore(0);

    try {
      const data = await generateSmartQuiz();
      setQuestions(data.questions || []);
      setSource(data.source || "");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const finished = questions.length > 0 && index >= questions.length;
  const current = questions[index];

  function chooseOption(option) {
    if (picked || !current) return;
    setPicked(option);
    if (option === current.answer) {
      setScore((s) => s + 1);
    }
  }

  function nextQuestion() {
    setIndex((i) => i + 1);
    setPicked(null);
  }

  return (
    <div className="inner-page aura-section aura-mint">
      <div className="container-narrow stack-lg">
        <div className="page-top-row">
          <Link to="/flashcards" className="text-link">
            Back to flashcards
          </Link>
        </div>

        <section className="glass-card panel-pad fade-rise">
          <p className="eyebrow">Smart quiz</p>
          <h1 className="page-title">Practice in context</h1>
          <p className="muted">
            Fill-in-the-blank and scenario questions built from the words saved in your deck.
          </p>

          {questions.length === 0 && (
            <div className="generator-row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleStart}
                disabled={loading}
              >
                <span>{loading ? "Generating quiz..." : "Start smart quiz"}</span>
                {!loading && (
                  <span className="btn-arrow">
                    <ArrowIcon />
                  </span>
                )}
              </button>
            </div>
          )}

          {error && <p className="error-message">{error}</p>}
        </section>

        {finished && (
          <section className="glass-card panel-pad fade-rise">
            <div className="session-summary">
              <p className="eyebrow">Quiz complete</p>
              <h2>
                Score: {score} / {questions.length}
              </h2>
              <p className="muted">
                {source === "ai"
                  ? "Questions generated with AI from your saved deck."
                  : "Questions built from your saved deck definitions."}
              </p>
              <button type="button" className="btn btn-primary" onClick={handleStart} disabled={loading}>
                {loading ? "Generating..." : "New quiz"}
              </button>
            </div>
          </section>
        )}

        {!finished && current && (
          <section className="glass-card panel-pad fade-rise" key={index}>
            <div className="section-row">
              <span className="meta-pill">
                Question {index + 1} of {questions.length}
              </span>
              <span className="muted">Score: {score}</span>
            </div>

            <h2 className="quiz-question">{current.question}</h2>

            <div className="quiz-options">
              {current.options.map((option) => {
                let stateClass = "";
                if (picked) {
                  if (option === current.answer) stateClass = "correct";
                  else if (option === picked) stateClass = "wrong";
                }
                return (
                  <button
                    key={option}
                    type="button"
                    className={stateClass}
                    onClick={() => chooseOption(option)}
                  >
                    {option}
                  </button>
                );
              })}
            </div>

            {picked && (
              <div className="quiz-next">
                <p className={picked === current.answer ? "feedback-good" : "feedback-miss"}>
                  {picked === current.answer
                    ? "Correct."
                    : `Not quite. The answer is "${current.answer}".`}
                </p>
                {current.explanation && <p className="muted">{current.explanation}</p>}
                <button type="button" className="btn btn-primary" onClick={nextQuestion}>
                  {index + 1 === questions.length ? "See score" : "Next question"}
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
