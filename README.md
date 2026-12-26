# Search To Know

A full-stack English vocabulary and speaking practice app built with React + Vite, FastAPI, SQLite, and Groq AI.

## Features

- **Account Login (`/login`)** — minimal sign-in and account creation stored in SQLite with `scrypt` password hashing.
- **Home Hub (`/`)** — quick access to **Know a New Word**, **Search random topic**, **Flashcards**, and live weekly progress stats.
- **Dictionary & AI Word Help (`/search`)** — up to 2 meanings per part of speech, AI **In plain words** explanation, example sentences, memory trick, pronunciation audio, **Tone variations** (casual, formal, interview), **Sentence checker**, search history (with Clear), and weekly study profile.
- **Get a Random Topic & Speaking Coach (`/spin`)** — AI-first unseen vocabulary or refined idioms by level (*Intermediate*, *Advanced*, *IELTS*), automatic **10-minute prep timer & alarm**, **1–2 minute microphone (+ optional camera) recording**, AI grammar/word corrections, today's lacks, tomorrow's practice plan, and day-over-day progress comparison against your previous speech.
- **Interactive Flashcards (`/flashcards`)** — 3D flip cards, keyboard shortcuts (`Space`, arrows, `Enter`), phone swipe support, spaced repetition (`[0, 1, 3, 7, 14]` days), shuffle, session summary, individual **`X`** delete and **`Clear all`** controls, and **Adaptive AI recommendations**.
- **Smart AI Quiz (`/quiz`)** — fill-in-the-blank and scenario multiple-choice questions generated from your saved deck (with automatic deck fallback if AI is offline).
- **Help & Guide (`/help`)** — complete instructions for every feature, Wispr Flow voice dictation, and daily improvement tips.

## Running Locally

You need two terminals running at the same time: one for the backend and one for the frontend.

### 1. Backend (FastAPI)

```bash
cd Backend
py -m pip install fastapi uvicorn httpx sqlalchemy groq python-dotenv
py -m uvicorn main:app --reload
```

Add your Groq API key to `Backend/.env` (copy from `Backend/.env.example`):

```env
GROQ_API_KEY=your-key-here
```

The backend runs at `http://localhost:8000` and automatically creates `Backend/word_app.db` (SQLite) tables (`words`, `search_history`, `active_days`, `deck_cards`, `users`, `speech_sessions`) on startup.
- Interactive API docs: `http://localhost:8000/docs`
- Test word endpoint: `http://localhost:8000/api/word/hello`

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
```

The frontend runs at `http://localhost:5173`.
