import { useState } from "react";

function toKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function shuffle(items) {
  return [...items].sort(() => Math.random() - 0.5);
}

export default function Quiz({ deck }) {
  const [questions, setQuestions] = useState(null);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState(null);

  // Words saved in the last 7 days (saved cards without a date are skipped)
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - 6);
  const cutoff = toKey(cutoffDate);
  const thisWeek = deck.filter((c) => c.savedOn && c.savedOn >= cutoff);

  function startQuiz() {
    const built = shuffle(thisWeek).map((card) => {
      const others = shuffle(
        deck.filter((c) => c.word !== card.word).map((c) => c.word)
      ).slice(0, 3);
      return {
        meaning: card.meaning,
        answer: card.word,
        options: shuffle([card.word, ...others]),
      };
    });
    setQuestions(built);
    setIndex(0);
    setScore(0);
    setPicked(null);
  }

  if (thisWeek.length < 2) {
    return (
      <div className="quiz">
        <h3>Weekly quiz</h3>
        <p className="muted">Save at least 2 words this week to unlock the quiz.</p>
      </div>
    );
  }

  if (!questions) {
    return (
      <div className="quiz">
        <h3>Weekly quiz</h3>
        <p className="muted">{thisWeek.length} words from this week</p>
        <button onClick={startQuiz}>Start quiz</button>
      </div>
    );
  }

  if (index >= questions.length) {
    return (
      <div className="quiz">
        <h3>Weekly quiz</h3>
        <p>
          You scored <strong>{score}</strong> out of {questions.length}.
        </p>
        <button onClick={startQuiz}>Try again</button>
      </div>
    );
  }

  const q = questions[index];

  function choose(option) {
    if (picked) return;
    setPicked(option);
    if (option === q.answer) setScore((s) => s + 1);
  }

  function next() {
    setIndex((i) => i + 1);
    setPicked(null);
  }

  return (
    <div className="quiz">
      <h3>Weekly quiz</h3>
      <p className="muted">
        Question {index + 1} of {questions.length}
      </p>
      <p>Which word means: <em>{q.meaning}</em></p>

      <div className="quiz-options">
        {q.options.map((option) => {
          let className = "";
          if (picked) {
            if (option === q.answer) className = "correct";
            else if (option === picked) className = "wrong";
          }
          return (
            <button key={option} className={className} onClick={() => choose(option)}>
              {option}
            </button>
          );
        })}
      </div>

      {picked && (
        <div className="quiz-next">
          <p>{picked === q.answer ? "Correct!" : `Not quite. The answer is "${q.answer}".`}</p>
          <button onClick={next}>
            {index + 1 === questions.length ? "See score" : "Next"}
          </button>
        </div>
      )}
    </div>
  );
}