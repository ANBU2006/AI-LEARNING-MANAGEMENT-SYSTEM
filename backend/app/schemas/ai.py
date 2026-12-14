from datetime import date, datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class ChatSessionCreate(BaseModel):
    course_id: Optional[int] = None
    mode: Literal["rag", "general"] = "rag"
    title: Optional[str] = Field(None, max_length=200)


class ChatSessionResponse(BaseModel):
    id: int
    student_id: int
    course_id: Optional[int] = None
    mode: str
    title: str
    created_at: datetime

    model_config = {"from_attributes": True}


class ChatRequest(BaseModel):
    session_id: Optional[int] = None
    course_id: Optional[int] = None
    mode: Literal["rag", "general"] = "rag"
    message: str = Field(..., min_length=1, max_length=4000)


class ChatMessageResponse(BaseModel):
    id: int
    session_id: int
    role: str
    message: str
    sources_json: Optional[List[Dict[str, Any]]] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ChatResponse(BaseModel):
    session_id: int
    user_message: ChatMessageResponse
    assistant_message: ChatMessageResponse
    sources: List[Dict[str, Any]] = []


class SummarizeRequest(BaseModel):
    document_id: Optional[int] = None
    course_id: Optional[int] = None
    focus: Optional[str] = Field(None, max_length=300)


class SummarizeResponse(BaseModel):
    title: str
    summary: str
    key_points: List[str] = []


class RecommendationResponse(BaseModel):
    id: int
    student_id: int
    topic: str
    course_id: Optional[int] = None
    lesson_id: Optional[int] = None
    recommendation_text: str
    recommendation_type: str
    priority: int
    is_read: bool
    created_at: datetime
    course_title: Optional[str] = None
    lesson_title: Optional[str] = None

    model_config = {"from_attributes": True}


class LearningGoalCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    target_date: Optional[date] = None


class LearningGoalUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=200)
    target_date: Optional[date] = None
    is_completed: Optional[bool] = None


class LearningGoalResponse(BaseModel):
    id: int
    student_id: int
    title: str
    target_date: Optional[date] = None
    is_completed: bool
    created_at: datetime

    model_config = {"from_attributes": True}
