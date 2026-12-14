from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, require_teacher
from app.database.session import get_db
from app.models.course import Course, Enrollment, Lesson, LessonProgress
from app.models.user import User
from app.schemas.course import LessonCreate, LessonResponse, LessonUpdate
from app.services.activity_service import log_activity

router = APIRouter(prefix="/lessons", tags=["Lessons"])


@router.post("", response_model=LessonResponse, status_code=status.HTTP_201_CREATED)
def create_lesson(
    payload: LessonCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_teacher),
):
    course = db.query(Course).filter(Course.id == payload.course_id).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    if current_user.role != "admin" and course.teacher_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only add lessons to your own courses.",
        )

    lesson = Lesson(**payload.model_dump())
    db.add(lesson)
    db.commit()
    db.refresh(lesson)
    log_activity(db, current_user.id, "LESSON_CREATED", f"Added lesson '{lesson.title}' to '{course.title}'")
    return LessonResponse(
        id=lesson.id,
        course_id=lesson.course_id,
        title=lesson.title,
        topic=lesson.topic,
        content=lesson.content,
        video_url=lesson.video_url,
        lesson_order=lesson.lesson_order,
        duration_minutes=lesson.duration_minutes,
        created_at=lesson.created_at,
        is_completed=False,
    )


@router.put("/{lesson_id}", response_model=LessonResponse)
def update_lesson(
    lesson_id: int,
    payload: LessonUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_teacher),
):
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found.")
    course = db.query(Course).filter(Course.id == lesson.course_id).first()
    if current_user.role != "admin" and course.teacher_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(lesson, field, value)
    db.commit()
    db.refresh(lesson)
    return LessonResponse(
        id=lesson.id,
        course_id=lesson.course_id,
        title=lesson.title,
        topic=lesson.topic,
        content=lesson.content,
        video_url=lesson.video_url,
        lesson_order=lesson.lesson_order,
        duration_minutes=lesson.duration_minutes,
        created_at=lesson.created_at,
        is_completed=False,
    )


@router.delete("/{lesson_id}")
def delete_lesson(
    lesson_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_teacher),
):
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found.")
    course = db.query(Course).filter(Course.id == lesson.course_id).first()
    if current_user.role != "admin" and course.teacher_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    db.delete(lesson)
    db.commit()
    return {"message": "Lesson deleted successfully."}


@router.post("/{lesson_id}/complete")
def mark_lesson_complete(
    lesson_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found.")

    enrollment = (
        db.query(Enrollment)
        .filter(Enrollment.student_id == current_user.id, Enrollment.course_id == lesson.course_id)
        .first()
    )
    if not enrollment:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enroll in the course before marking lessons complete.",
        )

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    progress = (
        db.query(LessonProgress)
        .filter(LessonProgress.student_id == current_user.id, LessonProgress.lesson_id == lesson_id)
        .first()
    )
    if not progress:
        progress = LessonProgress(
            student_id=current_user.id,
            lesson_id=lesson_id,
            is_completed=True,
            completed_at=now,
        )
        db.add(progress)
    else:
        progress.is_completed = True
        progress.completed_at = now
    db.flush()

    total_lessons = db.query(Lesson).filter(Lesson.course_id == lesson.course_id).count()
    course_lesson_ids = [
        l.id for l in db.query(Lesson.id).filter(Lesson.course_id == lesson.course_id).all()
    ]
    completed_count = (
        db.query(LessonProgress)
        .filter(
            LessonProgress.student_id == current_user.id,
            LessonProgress.lesson_id.in_(course_lesson_ids),
            LessonProgress.is_completed.is_(True),
        )
        .count()
    )
    pct = round((completed_count / total_lessons) * 100, 2) if total_lessons > 0 else 0.0
    enrollment.completion_percentage = pct
    enrollment.last_accessed_at = now
    if pct >= 100.0:
        enrollment.status = "completed"

    db.commit()
    log_activity(db, current_user.id, "LESSON_COMPLETED", f"Completed lesson '{lesson.title}'")
    return {
        "lesson_id": lesson_id,
        "is_completed": True,
        "completion_percentage": pct,
        "course_status": enrollment.status,
    }
