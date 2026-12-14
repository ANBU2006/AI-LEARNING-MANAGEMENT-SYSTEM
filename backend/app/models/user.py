from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, Enum, Integer, JSON, String, Text
from sqlalchemy.orm import relationship

from app.database.session import Base


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(120), nullable=False)
    email = Column(String(191), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(
        Enum("student", "teacher", "admin", name="user_role_enum"),
        nullable=False,
        default="student",
        index=True,
    )
    account_status = Column(
        Enum("active", "pending", "deactivated", name="account_status_enum"),
        nullable=False,
        default="active",
        index=True,
    )
    bio = Column(Text, nullable=True)
    interests = Column(JSON, nullable=True)
    avatar_url = Column(String(500), nullable=True)
    reset_token = Column(String(255), nullable=True)
    reset_token_expires_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=False, default=utcnow)
    updated_at = Column(DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    # Relationships
    courses_taught = relationship("Course", back_populates="teacher", cascade="all, delete-orphan")
    enrollments = relationship("Enrollment", back_populates="student", cascade="all, delete-orphan")
    lesson_progress = relationship("LessonProgress", back_populates="student", cascade="all, delete-orphan")
    documents_uploaded = relationship("Document", back_populates="teacher", cascade="all, delete-orphan")
    quizzes_created = relationship("Quiz", back_populates="creator", cascade="all, delete-orphan")
    quiz_attempts = relationship("QuizAttempt", back_populates="student", cascade="all, delete-orphan")
    recommendations = relationship("Recommendation", back_populates="student", cascade="all, delete-orphan")
    chat_sessions = relationship("ChatSession", back_populates="student", cascade="all, delete-orphan")
    learning_goals = relationship("LearningGoal", back_populates="student", cascade="all, delete-orphan")
