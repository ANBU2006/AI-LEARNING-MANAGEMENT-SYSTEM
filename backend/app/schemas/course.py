from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field

CategoryLiteral = Literal[
    "Python Programming",
    "Java Programming",
    "SQL and DBMS",
    "Data Structures and Algorithms",
    "Web Development",
    "Artificial Intelligence",
    "Machine Learning",
    "Computer Networks",
]

DifficultyLiteral = Literal["Beginner", "Intermediate", "Advanced"]


class LessonBase(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    topic: str = Field(..., min_length=2, max_length=150)
    content: str = Field(..., min_length=5)
    video_url: Optional[str] = Field(None, max_length=500)
    lesson_order: int = Field(1, ge=1)
    duration_minutes: int = Field(15, ge=1, le=600)


class LessonCreate(LessonBase):
    course_id: int


class LessonUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=200)
    topic: Optional[str] = Field(None, min_length=2, max_length=150)
    content: Optional[str] = Field(None, min_length=5)
    video_url: Optional[str] = Field(None, max_length=500)
    lesson_order: Optional[int] = Field(None, ge=1)
    duration_minutes: Optional[int] = Field(None, ge=1, le=600)


class LessonResponse(LessonBase):
    id: int
    course_id: int
    created_at: datetime
    is_completed: bool = False

    model_config = {"from_attributes": True}


class DocumentResponse(BaseModel):
    id: int
    course_id: int
    teacher_id: int
    file_name: str
    file_size: int
    upload_date: datetime
    processing_status: str
    chunk_count: int
    error_message: Optional[str] = None

    model_config = {"from_attributes": True}


class CourseCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=10)
    category: CategoryLiteral
    difficulty: DifficultyLiteral = "Beginner"
    duration: str = Field("4 weeks", min_length=2, max_length=80)
    thumbnail: Optional[str] = Field(None, max_length=500)


class CourseUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=3, max_length=200)
    description: Optional[str] = Field(None, min_length=10)
    category: Optional[CategoryLiteral] = None
    difficulty: Optional[DifficultyLiteral] = None
    duration: Optional[str] = Field(None, min_length=2, max_length=80)
    thumbnail: Optional[str] = Field(None, max_length=500)
    is_published: Optional[bool] = None


class CourseResponse(BaseModel):
    id: int
    title: str
    description: str
    category: str
    difficulty: str
    duration: str
    thumbnail: Optional[str] = None
    teacher_id: int
    teacher_name: Optional[str] = None
    is_published: bool
    created_at: datetime
    lesson_count: int = 0
    enrolled_count: int = 0
    is_enrolled: bool = False
    completion_percentage: float = 0.0

    model_config = {"from_attributes": True}


class CourseDetailResponse(CourseResponse):
    lessons: List[LessonResponse] = []
    documents: List[DocumentResponse] = []


class EnrollmentCreate(BaseModel):
    course_id: int


class EnrollmentResponse(BaseModel):
    id: int
    student_id: int
    course_id: int
    enrollment_date: datetime
    completion_percentage: float
    status: str
    last_accessed_at: datetime
    course_title: Optional[str] = None
    course_category: Optional[str] = None
    course_difficulty: Optional[str] = None
    course_thumbnail: Optional[str] = None
    course_duration: Optional[str] = None
    teacher_name: Optional[str] = None
    total_lessons: int = 0
    completed_lessons: int = 0
    next_lesson_id: Optional[int] = None
    next_lesson_title: Optional[str] = None

    model_config = {"from_attributes": True}
