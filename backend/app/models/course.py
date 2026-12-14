from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database.session import Base
from app.models.user import utcnow


COURSE_CATEGORIES = (
    "Python Programming",
    "Java Programming",
    "SQL and DBMS",
    "Data Structures and Algorithms",
    "Web Development",
    "Artificial Intelligence",
    "Machine Learning",
    "Computer Networks",
)

DIFFICULTY_LEVELS = ("Beginner", "Intermediate", "Advanced")


class Course(Base):
    __tablename__ = "courses"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    title = Column(String(200), nullable=False, index=True)
    description = Column(Text, nullable=False)
    category = Column(
        Enum(*COURSE_CATEGORIES, name="course_category_enum"),
        nullable=False,
        index=True,
    )
    difficulty = Column(
        Enum(*DIFFICULTY_LEVELS, name="difficulty_enum"),
        nullable=False,
        default="Beginner",
        index=True,
    )
    duration = Column(String(80), nullable=False, default="4 weeks")
    thumbnail = Column(String(500), nullable=True)
    teacher_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    is_published = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime, nullable=False, default=utcnow)
    updated_at = Column(DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    teacher = relationship("User", back_populates="courses_taught")
    lessons = relationship(
        "Lesson",
        back_populates="course",
        cascade="all, delete-orphan",
        order_by="Lesson.lesson_order",
    )
    enrollments = relationship("Enrollment", back_populates="course", cascade="all, delete-orphan")
    documents = relationship("Document", back_populates="course", cascade="all, delete-orphan")
    quizzes = relationship("Quiz", back_populates="course", cascade="all, delete-orphan")


class Lesson(Base):
    __tablename__ = "lessons"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    topic = Column(String(150), nullable=False, index=True)
    content = Column(Text, nullable=False)
    video_url = Column(String(500), nullable=True)
    lesson_order = Column(Integer, nullable=False, default=1)
    duration_minutes = Column(Integer, nullable=False, default=15)
    created_at = Column(DateTime, nullable=False, default=utcnow)

    course = relationship("Course", back_populates="lessons")
    progress_records = relationship("LessonProgress", back_populates="lesson", cascade="all, delete-orphan")


class Enrollment(Base):
    __tablename__ = "enrollments"
    __table_args__ = (UniqueConstraint("student_id", "course_id", name="uq_student_course"),)

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    student_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    enrollment_date = Column(DateTime, nullable=False, default=utcnow)
    completion_percentage = Column(Numeric(5, 2), nullable=False, default=0.00)
    status = Column(
        Enum("active", "completed", name="enrollment_status_enum"),
        nullable=False,
        default="active",
    )
    last_accessed_at = Column(DateTime, nullable=False, default=utcnow)

    student = relationship("User", back_populates="enrollments")
    course = relationship("Course", back_populates="enrollments")


class LessonProgress(Base):
    __tablename__ = "lesson_progress"
    __table_args__ = (UniqueConstraint("student_id", "lesson_id", name="uq_student_lesson"),)

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    student_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    lesson_id = Column(Integer, ForeignKey("lessons.id", ondelete="CASCADE"), nullable=False, index=True)
    is_completed = Column(Boolean, nullable=False, default=False)
    completed_at = Column(DateTime, nullable=True)

    student = relationship("User", back_populates="lesson_progress")
    lesson = relationship("Lesson", back_populates="progress_records")


class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    teacher_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    file_name = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_size = Column(Integer, nullable=False, default=0)
    upload_date = Column(DateTime, nullable=False, default=utcnow)
    processing_status = Column(
        Enum("pending", "processing", "completed", "failed", name="doc_status_enum"),
        nullable=False,
        default="pending",
        index=True,
    )
    chunk_count = Column(Integer, nullable=False, default=0)
    error_message = Column(Text, nullable=True)

    course = relationship("Course", back_populates="documents")
    teacher = relationship("User", back_populates="documents_uploaded")
