from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict


class PhoneticItem(BaseModel):
    text: Optional[str] = None
    audio: Optional[str] = None


class DefinitionItem(BaseModel):
    definition: str
    example: Optional[str] = None
    synonyms: list[str] = []


class MeaningItem(BaseModel):
    partOfSpeech: Optional[str] = None
    definitions: list[DefinitionItem] = []
    synonyms: list[str] = []


class WordBreakdownItem(BaseModel):
    word: str
    part_of_speech: Optional[str] = None
    meaning: str
    example: Optional[str] = None


class WordResponse(BaseModel):
    word: str
    phonetic: Optional[str] = None
    phonetics: list[PhoneticItem] = []
    meanings: list[MeaningItem] = []
    plain_meaning: Optional[str] = None
    example: Optional[str] = None
    memory_trick: Optional[str] = None
    is_phrase: bool = False
    word_breakdown: list[WordBreakdownItem] = []
    origin_language: Optional[str] = None
    literal_meaning: Optional[str] = None
    pronunciation_hint: Optional[str] = None


class WordHelpResponse(BaseModel):
    word: str
    plain_meaning: str
    example: str
    memory_trick: str


class HistoryCreate(BaseModel):
    word: str


class HistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    word: str
    searched_at: datetime


class ActivityCreate(BaseModel):
    day: str


class ActivityResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    day: str


class DeckCardCreate(BaseModel):
    word: str
    meaning: str
    box: int = 0
    next_review: Optional[str] = None
    saved_on: Optional[str] = None


class DeckCardUpdate(BaseModel):
    box: int
    next_review: str


class DeckCardResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    word: str
    meaning: str
    box: int
    next_review: str
    saved_on: str


class ProfileResponse(BaseModel):
    words_searched_this_week: int
    words_saved_this_week: int
    cards_reviewed_this_week: int
    study_days_this_week: int
    current_streak: int
    total_active_days: int
    most_active_weekday: Optional[str] = None


class RandomTopicItem(BaseModel):
    topic: str
    search_word: str
    kind: str
    prompt: str


class RandomTopicHistoryCreate(BaseModel):
    topic: str
    search_word: str
    kind: str = "Word"
    prompt: str
    level: str = "advanced"


class RandomTopicHistoryItem(BaseModel):
    id: int
    topic: str
    search_word: str
    kind: str
    prompt: str
    level: str
    recorded: bool
    created_on: str
    created_at: datetime


class UserRegister(BaseModel):
    name: str
    email: str
    password: str


class UserLogin(BaseModel):
    email: str
    password: str


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str


class SpeechAnalyzeRequest(BaseModel):
    topic: str
    transcript: str
    duration_seconds: int = 0
    unclear_words: list[str] = []


class SpeechCorrection(BaseModel):
    original: str
    corrected: str
    reason: str


class SpeechSessionResponse(BaseModel):
    id: int
    topic: str
    duration_seconds: int
    transcript: str
    corrected_text: str
    summary: str = ""
    corrections: list[SpeechCorrection] = []
    filler_words: list[str] = []
    unclear_words: list[str] = []
    vocabulary_gaps: list[str] = []
    strengths: list[str] = []
    lacks: list[str] = []
    tomorrow_plan: list[str] = []
    progress_vs_previous: str
    score: int
    clarity_score: int = 0
    grammar_score: int = 0
    fluency_score: int = 0
    vocabulary_score: int = 0
    score_reason: str = ""
    practiced_on: str
    created_at: datetime


class SentenceCheckRequest(BaseModel):
    sentence: str


class SentenceCheckResponse(BaseModel):
    is_correct: bool
    feedback: str
    improved_sentence: str
    tip: str


class ToneVariationsResponse(BaseModel):
    word: str
    casual: str
    formal: str
    interview: str


class QuizQuestion(BaseModel):
    question: str
    options: list[str]
    answer: str
    explanation: str


class QuizGenerateResponse(BaseModel):
    questions: list[QuizQuestion]
    source: str


class RecommendationItem(BaseModel):
    word: str
    reason: str


class RecommendationsResponse(BaseModel):
    focus_note: str
    recommendations: list[RecommendationItem] = []


class TodayProgressSummary(BaseModel):
    words_searched: int
    words_saved: int
    speeches_completed: int
    corrections_practiced: int


class WeekProgressSummary(BaseModel):
    words_searched: int
    words_saved: int
    cards_reviewed: int
    speeches_completed: int
    corrections_practiced: int
    study_days: int
    current_streak: int
    total_active_days: int
    most_active_weekday: Optional[str] = None


class DailyProgressItem(BaseModel):
    day: str
    label: str
    searches: int
    saves: int
    speeches: int


class ActivityFeedItem(BaseModel):
    id: str
    type: str
    title: str
    detail: str
    date: str


class SpeechProgressOverview(BaseModel):
    total_speeches: int = 0
    average_score: int = 0
    latest_score: Optional[int] = None
    score_delta: Optional[int] = None


class SpeechProgressDetailItem(BaseModel):
    id: int
    topic: str
    practiced_on: str
    score: int
    clarity_score: int = 0
    grammar_score: int = 0
    fluency_score: int = 0
    vocabulary_score: int = 0
    score_reason: str = ""
    top_lack: str = ""
    next_action: str = ""
    progress_vs_previous: str = ""


class ProgressResponse(BaseModel):
    today: str
    today_summary: TodayProgressSummary
    week_summary: WeekProgressSummary
    daily_breakdown: list[DailyProgressItem] = []
    recent_activity: list[ActivityFeedItem] = []
    speech_overview: SpeechProgressOverview = SpeechProgressOverview()
    recent_speeches: list[SpeechProgressDetailItem] = []
