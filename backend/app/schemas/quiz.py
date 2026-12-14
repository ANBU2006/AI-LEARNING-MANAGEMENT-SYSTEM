from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class QuestionCreate(BaseModel):
    question_text: str = Field(..., min_length=5)
    option_a: str = Field(..., min_length=1, max_length=500)
    option_b: str = Field(..., min_length=1, max_length=500)
    option_c: str = Field(..., min_length=1, max_length=500)
    option_d: str = Field(..., min_length=1, max_length=500)
    correct_answer: Literal["A", "B", "C", "D"]
    explanation: str = Field(..., min_length=3)
    difficulty: Literal["Beginner", "Intermediate", "Advanced"] = "Beginner"


class ManualQuizCreate(BaseModel):
    course_id: int
    topic: str = Field(..., min_length=2, max_length=150)
    title: str = Field(..., min_length=3, max_length=200)
    difficulty: Literal["Beginner", "Intermediate", "Advanced"] = "Beginner"
    time_limit_minutes: int = Field(15, ge=2, le=180)
    questions: List[QuestionCreate] = Field(..., min_length=1, max_length=30)


class AIQuizGenerateRequest(BaseModel):
    course_id: int
    subject: Optional[str] = Field(None, max_length=150)
    topic: str = Field(..., min_length=2, max_length=150)
    difficulty: Literal["Beginner", "Intermediate", "Advanced"] = "Intermediate"
    num_questions: int = Field(5, ge=1, le=20)
    time_limit_minutes: Optional[int] = Field(None, ge=2, le=180)


class QuestionStudentView(BaseModel):
    """Strict student-safe question view: never exposes correct_answer or explanation."""
    id: int
    question_text: str
    option_a: str
    option_b: str
    option_c: str
    option_d: str
    difficulty: str

    model_config = {"from_attributes": True}


class QuizStudentView(BaseModel):
    id: int
    course_id: int
    course_title: Optional[str] = None
    topic: str
    title: str
    difficulty: str
    time_limit_minutes: int
    is_ai_generated: bool
    created_at: datetime
    questions: List[QuestionStudentView] = []

    model_config = {"from_attributes": True}


class QuizSummary(BaseModel):
    id: int
    course_id: int
    course_title: Optional[str] = None
    topic: str
    title: str
    difficulty: str
    time_limit_minutes: int
    is_ai_generated: bool
    question_count: int = 0
    created_at: datetime

    model_config = {"from_attributes": True}


class AnswerSubmission(BaseModel):
    question_id: int
    selected_answer: Optional[Literal["A", "B", "C", "D"]] = None


class QuizSubmitRequest(BaseModel):
    quiz_id: int
    answers: List[AnswerSubmission]
    time_taken_seconds: int = Field(0, ge=0)


class QuestionResultReview(BaseModel):
    question_id: int
    question_text: str
    option_a: str
    option_b: str
    option_c: str
    option_d: str
    selected_answer: Optional[str] = None
    correct_answer: str
    is_correct: bool
    explanation: str


class QuizAttemptResultResponse(BaseModel):
    attempt_id: int
    quiz_id: int
    quiz_title: str
    topic: str
    course_id: int
    score: int
    total_questions: int
    percentage: float
    time_taken_seconds: int
    completed_at: datetime
    reviews: List[QuestionResultReview] = []


class QuizHistoryItem(BaseModel):
    attempt_id: int
    quiz_id: int
    quiz_title: str
    course_id: int
    course_title: str
    topic: str
    difficulty: str
    score: int
    total_questions: int
    percentage: float
    time_taken_seconds: int
    completed_at: datetime
