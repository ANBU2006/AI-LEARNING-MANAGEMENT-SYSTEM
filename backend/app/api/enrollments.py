from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.database.session import get_db
from app.models.course import Course, Enrollment, Lesson, LessonProgress
from app.models.user import User
from app.schemas.course import EnrollmentCreate, EnrollmentResponse, LessonResponse
from app.services.activity_service import log_activity

router = APIRouter(prefix="/enrollments", tags=["Enrollments"])


def _serialize_enrollment(db: Session, enrollment: Enrollment) -> EnrollmentResponse:
    course = db.query(Course).filter(Course.id == enrollment.course_id).first()
    teacher = db.query(User).filter(User.id == course.teacher_id).first() if course else None
    lessons = (
        db.query(Lesson)
        .filter(Lesson.course_id == enrollment.course_id)
        .order_by(Lesson.lesson_order.asc())
        .all()
    )
    completed_ids = {
        lp.lesson_id
        for lp in db.query(LessonProgress)
        .filter(
            LessonProgress.student_id == enrollment.student_id,
            LessonProgress.is_completed.is_(True),
        )
        .all()
    }
    completed_count = sum(1 for l in lessons if l.id in completed_ids)
    next_lesson = next((l for l in lessons if l.id not in completed_ids), lessons[0] if lessons else None)

    return EnrollmentResponse(
        id=enrollment.id,
        student_id=enrollment.student_id,
        course_id=enrollment.course_id,
        enrollment_date=enrollment.enrollment_date,
        completion_percentage=float(enrollment.completion_percentage),
        status=enrollment.status,
        last_accessed_at=enrollment.last_accessed_at,
        course_title=course.title if course else None,
        course_category=course.category if course else None,
        course_difficulty=course.difficulty if course else None,
        course_thumbnail=course.thumbnail if course else None,
        course_duration=course.duration if course else None,
        teacher_name=teacher.name if teacher else None,
        total_lessons=len(lessons),
        completed_lessons=completed_count,
        next_lesson_id=next_lesson.id if next_lesson else None,
        next_lesson_title=next_lesson.title if next_lesson else None,
    )


@router.post("", response_model=EnrollmentResponse, status_code=status.HTTP_201_CREATED)
def enroll_in_course(
    payload: EnrollmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    course = db.query(Course).filter(Course.id == payload.course_id).first()
    if not course or not course.is_published:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not available.")

    existing = (
        db.query(Enrollment)
        .filter(Enrollment.student_id == current_user.id, Enrollment.course_id == payload.course_id)
        .first()
    )
    if existing:
        return _serialize_enrollment(db, existing)

    enrollment = Enrollment(
        student_id=current_user.id,
        course_id=payload.course_id,
        completion_percentage=0.0,
        status="active",
        last_accessed_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(enrollment)
    db.commit()
    db.refresh(enrollment)
    log_activity(db, current_user.id, "COURSE_ENROLLED", f"Enrolled in '{course.title}'")
    return _serialize_enrollment(db, enrollment)


@router.get("/my-courses", response_model=List[EnrollmentResponse])
def get_my_courses(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    enrollments = (
        db.query(Enrollment)
        .filter(Enrollment.student_id == current_user.id)
        .order_by(Enrollment.last_accessed_at.desc())
        .all()
    )
    return [_serialize_enrollment(db, e) for e in enrollments]


@router.get("/{enrollment_id}/progress")
def get_enrollment_progress(
    enrollment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    enrollment = db.query(Enrollment).filter(Enrollment.id == enrollment_id).first()
    if not enrollment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enrollment not found.")
    if current_user.role == "student" and enrollment.student_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    lessons = (
        db.query(Lesson)
        .filter(Lesson.course_id == enrollment.course_id)
        .order_by(Lesson.lesson_order.asc())
        .all()
    )
    completed_ids = {
        lp.lesson_id
        for lp in db.query(LessonProgress)
        .filter(
            LessonProgress.student_id == enrollment.student_id,
            LessonProgress.is_completed.is_(True),
        )
        .all()
    }
    return {
        "enrollment": _serialize_enrollment(db, enrollment),
        "lessons": [
            LessonResponse(
                id=l.id,
                course_id=l.course_id,
                title=l.title,
                topic=l.topic,
                content=l.content,
                video_url=l.video_url,
                lesson_order=l.lesson_order,
                duration_minutes=l.duration_minutes,
                created_at=l.created_at,
                is_completed=l.id in completed_ids,
            )
            for l in lessons
        ],
    }
