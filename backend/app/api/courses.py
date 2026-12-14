from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_optional_current_user, require_teacher
from app.database.session import get_db
from app.models.course import Course, Document, Enrollment, Lesson, LessonProgress
from app.models.quiz import Question, Quiz, QuizAttempt
from app.models.user import User
from app.schemas.course import (
    CourseCreate,
    CourseDetailResponse,
    CourseResponse,
    CourseUpdate,
    DocumentResponse,
    LessonResponse,
)
from app.schemas.quiz import QuizSummary
from app.services.activity_service import log_activity

router = APIRouter(prefix="/courses", tags=["Courses"])


def _build_course_response(
    db: Session,
    course: Course,
    current_user: Optional[User],
) -> CourseResponse:
    lesson_count = db.query(Lesson).filter(Lesson.course_id == course.id).count()
    enrolled_count = db.query(Enrollment).filter(Enrollment.course_id == course.id).count()
    teacher = db.query(User).filter(User.id == course.teacher_id).first()

    is_enrolled = False
    completion_pct = 0.0
    if current_user:
        enrollment = (
            db.query(Enrollment)
            .filter(Enrollment.course_id == course.id, Enrollment.student_id == current_user.id)
            .first()
        )
        if enrollment:
            is_enrolled = True
            completion_pct = float(enrollment.completion_percentage)

    return CourseResponse(
        id=course.id,
        title=course.title,
        description=course.description,
        category=course.category,
        difficulty=course.difficulty,
        duration=course.duration,
        thumbnail=course.thumbnail,
        teacher_id=course.teacher_id,
        teacher_name=teacher.name if teacher else "Instructor",
        is_published=course.is_published,
        created_at=course.created_at,
        lesson_count=lesson_count,
        enrolled_count=enrolled_count,
        is_enrolled=is_enrolled,
        completion_percentage=completion_pct,
    )


@router.get("", response_model=List[CourseResponse])
def list_courses(
    search: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    difficulty: Optional[str] = Query(None),
    mine: bool = Query(False),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    query = db.query(Course)
    if mine and current_user and current_user.role == "teacher":
        query = query.filter(Course.teacher_id == current_user.id)
    elif not current_user or current_user.role == "student":
        query = query.filter(Course.is_published.is_(True))

    if search:
        query = query.filter(Course.title.ilike(f"%{search.strip()}%"))
    if category and category != "All":
        query = query.filter(Course.category == category)
    if difficulty and difficulty != "All":
        query = query.filter(Course.difficulty == difficulty)

    courses = query.order_by(Course.created_at.desc()).all()
    return [_build_course_response(db, c, current_user) for c in courses]


@router.get("/{course_id}", response_model=CourseDetailResponse)
def get_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    base = _build_course_response(db, course, current_user)
    lessons = (
        db.query(Lesson)
        .filter(Lesson.course_id == course_id)
        .order_by(Lesson.lesson_order.asc())
        .all()
    )

    completed_ids = set()
    if current_user:
        completed_ids = {
            lp.lesson_id
            for lp in db.query(LessonProgress)
            .filter(LessonProgress.student_id == current_user.id, LessonProgress.is_completed.is_(True))
            .all()
        }

    lesson_items = [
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
    ]

    docs = (
        db.query(Document)
        .filter(Document.course_id == course_id)
        .order_by(Document.upload_date.desc())
        .all()
    )

    return CourseDetailResponse(
        **base.model_dump(),
        lessons=lesson_items,
        documents=[DocumentResponse.model_validate(d) for d in docs],
    )


@router.post("", response_model=CourseResponse, status_code=status.HTTP_201_CREATED)
def create_course(
    payload: CourseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_teacher),
):
    course = Course(
        title=payload.title.strip(),
        description=payload.description.strip(),
        category=payload.category,
        difficulty=payload.difficulty,
        duration=payload.duration.strip(),
        thumbnail=payload.thumbnail,
        teacher_id=current_user.id,
        is_published=True,
    )
    db.add(course)
    db.commit()
    db.refresh(course)
    log_activity(db, current_user.id, "COURSE_CREATED", f"Created course '{course.title}'")
    return _build_course_response(db, course, current_user)


@router.put("/{course_id}", response_model=CourseResponse)
def update_course(
    course_id: int,
    payload: CourseUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_teacher),
):
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    if current_user.role != "admin" and course.teacher_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only edit courses you created.",
        )

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(course, field, value)

    db.commit()
    db.refresh(course)
    log_activity(db, current_user.id, "COURSE_UPDATED", f"Updated course '{course.title}'")
    return _build_course_response(db, course, current_user)


@router.delete("/{course_id}")
def delete_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_teacher),
):
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    if current_user.role != "admin" and course.teacher_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete courses you created.",
        )

    title = course.title
    db.delete(course)
    db.commit()
    log_activity(db, current_user.id, "COURSE_DELETED", f"Deleted course '{title}'")
    return {"message": f"Course '{title}' deleted."}


@router.get("/{course_id}/lessons", response_model=List[LessonResponse])
def get_course_lessons(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    lessons = (
        db.query(Lesson)
        .filter(Lesson.course_id == course_id)
        .order_by(Lesson.lesson_order.asc())
        .all()
    )
    completed_ids = {
        lp.lesson_id
        for lp in db.query(LessonProgress)
        .filter(LessonProgress.student_id == current_user.id, LessonProgress.is_completed.is_(True))
        .all()
    }
    return [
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
    ]


@router.get("/{course_id}/quizzes", response_model=List[QuizSummary])
def get_course_quizzes(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    quizzes = (
        db.query(Quiz)
        .filter(Quiz.course_id == course_id)
        .order_by(Quiz.created_at.desc())
        .all()
    )
    return [
        QuizSummary(
            id=q.id,
            course_id=q.course_id,
            course_title=course.title,
            topic=q.topic,
            title=q.title,
            difficulty=q.difficulty,
            time_limit_minutes=q.time_limit_minutes,
            is_ai_generated=q.is_ai_generated,
            question_count=db.query(Question).filter(Question.quiz_id == q.id).count(),
            created_at=q.created_at,
        )
        for q in quizzes
    ]


@router.get("/{course_id}/students")
def get_course_students(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_teacher),
):
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    if current_user.role != "admin" and course.teacher_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    enrollments = (
        db.query(Enrollment, User)
        .join(User, Enrollment.student_id == User.id)
        .filter(Enrollment.course_id == course_id)
        .all()
    )
    quiz_ids = [q.id for q in db.query(Quiz).filter(Quiz.course_id == course_id).all()]

    results = []
    for enrollment, student in enrollments:
        avg_score = 0.0
        attempts_count = 0
        if quiz_ids:
            attempts = (
                db.query(QuizAttempt)
                .filter(QuizAttempt.student_id == student.id, QuizAttempt.quiz_id.in_(quiz_ids))
                .all()
            )
            attempts_count = len(attempts)
            if attempts:
                avg_score = round(sum(float(a.percentage) for a in attempts) / len(attempts), 1)

        results.append(
            {
                "student_id": student.id,
                "name": student.name,
                "email": student.email,
                "enrollment_date": enrollment.enrollment_date,
                "completion_percentage": float(enrollment.completion_percentage),
                "status": enrollment.status,
                "quiz_attempts": attempts_count,
                "average_quiz_score": avg_score,
            }
        )
    return results
