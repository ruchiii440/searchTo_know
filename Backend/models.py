from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Integer, String, Text

from db import Base


def utc_now():
    return datetime.now(timezone.utc)


class Word(Base):
    __tablename__ = "words"

    id = Column(Integer, primary_key=True, index=True)
    word = Column(String, unique=True, index=True, nullable=False)
    phonetic = Column(String, nullable=True)
    meaning = Column(Text, nullable=True)
    part_of_speech = Column(String, nullable=True)
    audio_url = Column(String, nullable=True)
    meanings_json = Column(Text, nullable=True)
    plain_meaning = Column(Text, nullable=True)
    example = Column(Text, nullable=True)
    memory_trick = Column(Text, nullable=True)
    word_breakdown_json = Column(Text, nullable=True)
    origin_language = Column(String, nullable=True)
    literal_meaning = Column(Text, nullable=True)
    pronunciation_hint = Column(String, nullable=True)
    cached_at = Column(DateTime, default=utc_now, nullable=False)


class SearchHistory(Base):
    __tablename__ = "search_history"

    id = Column(Integer, primary_key=True, index=True)
    word = Column(String, index=True, nullable=False)
    searched_at = Column(DateTime, default=utc_now, nullable=False)


class ActiveDay(Base):
    __tablename__ = "active_days"

    id = Column(Integer, primary_key=True, index=True)
    day = Column(String, unique=True, index=True, nullable=False)


class DeckCard(Base):
    __tablename__ = "deck_cards"

    id = Column(Integer, primary_key=True, index=True)
    word = Column(String, unique=True, index=True, nullable=False)
    meaning = Column(Text, nullable=False)
    box = Column(Integer, default=0, nullable=False)
    next_review = Column(String, nullable=False)
    saved_on = Column(String, nullable=False)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    password_salt = Column(String, nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)


class RandomTopicHistory(Base):
    __tablename__ = "random_topic_history"

    id = Column(Integer, primary_key=True, index=True)
    topic_key = Column(String, unique=True, index=True, nullable=False)
    topic = Column(String, nullable=False)
    search_word = Column(String, nullable=False)
    kind = Column(String, default="Word", nullable=False)
    prompt = Column(Text, nullable=False)
    level = Column(String, default="advanced", nullable=False)
    recorded = Column(Integer, default=0, nullable=False)
    created_on = Column(String, index=True, nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)


class SpeechSession(Base):
    __tablename__ = "speech_sessions"

    id = Column(Integer, primary_key=True, index=True)
    topic = Column(String, nullable=False)
    duration_seconds = Column(Integer, default=0, nullable=False)
    transcript = Column(Text, nullable=False)
    corrected_text = Column(Text, nullable=False)
    summary = Column(Text, default="", nullable=False)
    corrections_json = Column(Text, default="[]", nullable=False)
    filler_words_json = Column(Text, default="[]", nullable=False)
    unclear_words_json = Column(Text, default="[]", nullable=False)
    vocabulary_gaps_json = Column(Text, default="[]", nullable=False)
    strengths_json = Column(Text, default="[]", nullable=False)
    lacks_json = Column(Text, default="[]", nullable=False)
    tomorrow_plan_json = Column(Text, default="[]", nullable=False)
    progress_vs_previous = Column(Text, nullable=False)
    score = Column(Integer, default=0, nullable=False)
    clarity_score = Column(Integer, default=0, nullable=False)
    grammar_score = Column(Integer, default=0, nullable=False)
    fluency_score = Column(Integer, default=0, nullable=False)
    vocabulary_score = Column(Integer, default=0, nullable=False)
    score_reason = Column(Text, default="", nullable=False)
    practiced_on = Column(String, index=True, nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)
