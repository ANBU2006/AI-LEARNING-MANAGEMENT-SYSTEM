from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, require_teacher
from app.database.session import get_db
from app.models.course import Course
from app.models.quiz import Question, Quiz, QuizAnswer, QuizAttempt
from app.models.user import User
from app.schemas.quiz import (
    ManualQuizCreate,
    QuestionResultReview,
    QuestionStudentView,
    QuizAttemptResultResponse,
    QuizHistoryItem,
    QuizStudentView,
    QuizSubmitRequest,
    QuizSummary,
)
from app.services.activity_service import log_activity

router = APIRouter(prefix="/quizzes", tags=["Quizzes"])


@router.post("", response_model=QuizSummary, status_code=status.HTTP_201_CREATED)
def create_manual_quiz(
    payload: ManualQuizCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_teacher),
):
    course = db.query(Course).filter(Course.id == payload.course_id).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    if current_user.role != "admin" and course.teacher_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only create quizzes for your own courses.",
        )

    quiz = Quiz(
        course_id=course.id,
        topic=payload.topic.strip(),
        title=payload.title.strip(),
        difficulty=payload.difficulty,
        time_limit_minutes=payload.time_limit_minutes,
        is_ai_generated=False,
        created_by=current_user.id,
    )
    db.add(quiz)
    db.flush()

    for q_data in payload.questions:
        db.add(Question(quiz_id=quiz.id, **q_data.model_dump()))

    db.commit()
    db.refresh(quiz)
    log_activity(db, current_user.id, "QUIZ_CREATED", f"Created manual quiz '{quiz.title}'")

    return QuizSummary(
        id=quiz.id,
        course_id=quiz.course_id,
        course_title=course.title,
        topic=quiz.topic,
        title=quiz.title,
        difficulty=quiz.difficulty,
        time_limit_minutes=quiz.time_limit_minutes,
        is_ai_generated=quiz.is_ai_generated,
        question_count=len(payload.questions),
        created_at=quiz.created_at,
    )


@router.get("/history", response_model=List[QuizHistoryItem])
def get_quiz_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    attempts = (
        db.query(QuizAttempt, Quiz, Course)
        .join(Quiz, QuizAttempt.quiz_id == Quiz.id)
        .join(Course, Quiz.course_id == Course.id)
        .filter(QuizAttempt.student_id == current_user.id)
        .order_by(QuizAttempt.completed_at.desc())
        .all()
    )
    return [
        QuizHistoryItem(
            attempt_id=attempt.id,
            quiz_id=quiz.id,
            quiz_title=quiz.title,
            course_id=course.id,
            course_title=course.title,
            topic=quiz.topic,
            difficulty=quiz.difficulty,
            score=attempt.score,
            total_questions=attempt.total_questions,
            percentage=float(attempt.percentage),
            time_taken_seconds=attempt.time_taken_seconds,
            completed_at=attempt.completed_at,
        )
        for attempt, quiz, course in attempts
    ]


@router.get("/course/{course_id}", response_model=List[QuizSummary])
def list_quizzes_by_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    quizzes = db.query(Quiz).filter(Quiz.course_id == course_id).order_by(Quiz.created_at.desc()).all()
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


@router.get("/attempt/{attempt_id}", response_model=QuizAttemptResultResponse)
def get_quiz_attempt_result(
    attempt_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    attempt = db.query(QuizAttempt).filter(QuizAttempt.id == attempt_id).first()
    if not attempt:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz attempt not found.")
    quiz = db.query(Quiz).filter(Quiz.id == attempt.quiz_id).first()
    course = db.query(Course).filter(Course.id == quiz.course_id).first() if quiz else None

    # Only the student who submitted, the course teacher, or an admin can inspect attempt details
    is_owner = attempt.student_id == current_user.id
    is_course_teacher = current_user.role == "teacher" and course and course.teacher_id == current_user.id
    if not (is_owner or is_course_teacher or current_user.role == "admin"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    answer_rows = (
        db.query(QuizAnswer, Question)
        .join(Question, QuizAnswer.question_id == Question.id)
        .filter(QuizAnswer.attempt_id == attempt.id)
        .all()
    )
    reviews = [
        QuestionResultReview(
            question_id=q.id,
            question_text=q.question_text,
            option_a=q.option_a,
            option_b=q.option_b,
            option_c=q.option_c,
            option_d=q.option_d,
            selected_answer=ans.selected_answer,
            correct_answer=q.correct_answer,
            is_correct=ans.is_correct,
            explanation=q.explanation,
        )
        for ans, q in answer_rows
    ]

    return QuizAttemptResultResponse(
        attempt_id=attempt.id,
        quiz_id=quiz.id,
        quiz_title=quiz.title,
        topic=quiz.topic,
        course_id=quiz.course_id,
        score=attempt.score,
        total_questions=attempt.total_questions,
        percentage=float(attempt.percentage),
        time_taken_seconds=attempt.time_taken_seconds,
        completed_at=attempt.completed_at,
        reviews=reviews,
    )


@router.get("/{quiz_id}", response_model=QuizStudentView)
def get_quiz_for_attempt(
    quiz_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return quiz and questions WITHOUT correct_answer or explanation prior to submission."""
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found.")

    course = db.query(Course).filter(Course.id == quiz.course_id).first()
    questions = db.query(Question).filter(Question.quiz_id == quiz.id).order_by(Question.id.asc()).all()

    return QuizStudentView(
        id=quiz.id,
        course_id=quiz.course_id,
        course_title=course.title if course else None,
        topic=quiz.topic,
        title=quiz.title,
        difficulty=quiz.difficulty,
        time_limit_minutes=quiz.time_limit_minutes,
        is_ai_generated=quiz.is_ai_generated,
        created_at=quiz.created_at,
        questions=[QuestionStudentView.model_validate(q) for q in questions],
    )


@router.post("/submit", response_model=QuizAttemptResultResponse, status_code=status.HTTP_201_CREATED)
def submit_quiz(
    payload: QuizSubmitRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    quiz = db.query(Quiz).filter(Quiz.id == payload.quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found.")

    questions = db.query(Question).filter(Question.quiz_id == quiz.id).order_by(Question.id.asc()).all()
    if not questions:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Quiz has no questions.")

    answer_map = {a.question_id: a.selected_answer for a in payload.answers}

    score = 0
    total = len(questions)
    attempt = QuizAttempt(
        student_id=current_user.id,
        quiz_id=quiz.id,
        score=0,
        total_questions=total,
        percentage=0.0,
        time_taken_seconds=payload.time_taken_seconds,
    )
    db.add(attempt)
    db.flush()

    reviews: List[QuestionResultReview] = []
    for q in questions:
        selected = answer_map.get(q.id)
        is_correct = bool(selected and selected == q.correct_answer)
        if is_correct:
            score += 1
        db.add(
            QuizAnswer(
                attempt_id=attempt.id,
                question_id=q.id,
                selected_answer=selected,
                is_correct=is_correct,
            )
        )
        reviews.append(
            QuestionResultReview(
                question_id=q.id,
                question_text=q.question_text,
                option_a=q.option_a,
                option_b=q.option_b,
                option_c=q.option_c,
                option_d=q.option_d,
                selected_answer=selected,
                correct_answer=q.correct_answer,
                is_correct=is_correct,
                explanation=q.explanation,
            )
        )

    percentage = round((score / total) * 100, 2) if total > 0 else 0.0
    attempt.score = score
    attempt.percentage = percentage
    db.commit()
    db.refresh(attempt)

    log_activity(
        db,
        current_user.id,
        "QUIZ_SUBMITTED",
        f"Submitted '{quiz.title}' with score {score}/{total} ({percentage}%)",
    )

    return QuizAttemptResultResponse(
        attempt_id=attempt.id,
        quiz_id=quiz.id,
        quiz_title=quiz.title,
        topic=quiz.topic,
        course_id=quiz.course_id,
        score=attempt.score,
        total_questions=attempt.total_questions,
        percentage=float(attempt.percentage),
        time_taken_seconds=attempt.time_taken_seconds,
        completed_at=attempt.completed_at,
        reviews=reviews,
    )


@router.delete("/{quiz_id}")
def delete_quiz(
    quiz_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_teacher),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found.")
    course = db.query(Course).filter(Course.id == quiz.course_id).first()
    if current_user.role != "admin" and course and course.teacher_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    db.delete(quiz)
    db.commit()
    return {"message": "Quiz deleted successfully."}
