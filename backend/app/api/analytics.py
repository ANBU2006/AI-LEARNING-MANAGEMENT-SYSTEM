from collections import defaultdict
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.ai.recommendation_engine import compute_student_performance
from app.core.deps import get_current_user, require_admin, require_teacher
from app.database.session import get_db
from app.models.ai import ActivityLog, LearningGoal, Recommendation
from app.models.course import COURSE_CATEGORIES, Course, Document, Enrollment, Lesson, LessonProgress
from app.models.quiz import Quiz, QuizAttempt
from app.models.user import User

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/student")
def get_student_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    enrollments = (
        db.query(Enrollment, Course)
        .join(Course, Enrollment.course_id == Course.id)
        .filter(Enrollment.student_id == current_user.id)
        .all()
    )
    total_enrolled = len(enrollments)
    courses_completed = sum(1 for e, _ in enrollments if e.status == "completed")
    overall_progress = (
        round(sum(float(e.completion_percentage) for e, _ in enrollments) / total_enrolled, 1)
        if total_enrolled > 0
        else 0.0
    )

    course_progress = [
        {
            "course_id": c.id,
            "course_title": c.title,
            "category": c.category,
            "completion_percentage": float(e.completion_percentage),
            "status": e.status,
        }
        for e, c in enrollments
    ]

    attempts = (
        db.query(QuizAttempt, Quiz, Course)
        .join(Quiz, QuizAttempt.quiz_id == Quiz.id)
        .join(Course, Quiz.course_id == Course.id)
        .filter(QuizAttempt.student_id == current_user.id)
        .order_by(QuizAttempt.completed_at.asc())
        .all()
    )
    average_quiz_score = (
        round(sum(float(a.percentage) for a, _, _ in attempts) / len(attempts), 1)
        if attempts
        else 0.0
    )

    score_trend = [
        {
            "attempt_id": a.id,
            "label": a.completed_at.strftime("%b %d"),
            "quiz_title": q.title,
            "topic": q.topic,
            "percentage": float(a.percentage),
            "completed_at": a.completed_at.isoformat(),
        }
        for a, q, _ in attempts[-12:]
    ]

    quiz_history = [
        {
            "attempt_id": a.id,
            "quiz_id": q.id,
            "quiz_title": q.title,
            "course_title": c.title,
            "topic": q.topic,
            "difficulty": q.difficulty,
            "score": a.score,
            "total_questions": a.total_questions,
            "percentage": float(a.percentage),
            "completed_at": a.completed_at.isoformat(),
        }
        for a, q, c in reversed(attempts)
    ]

    # Weekly learning activity over the last 7 days (lessons completed + quizzes taken)
    today = datetime.now(timezone.utc).replace(tzinfo=None).date()
    day_counts = {today - timedelta(days=offset): {"lessons": 0, "quizzes": 0} for offset in range(6, -1, -1)}

    seven_days_ago = datetime.combine(today - timedelta(days=6), datetime.min.time())
    recent_lessons = (
        db.query(LessonProgress)
        .filter(
            LessonProgress.student_id == current_user.id,
            LessonProgress.is_completed.is_(True),
            LessonProgress.completed_at >= seven_days_ago,
        )
        .all()
    )
    for lp in recent_lessons:
        if lp.completed_at:
            d = lp.completed_at.date()
            if d in day_counts:
                day_counts[d]["lessons"] += 1

    for a, _, _ in attempts:
        d = a.completed_at.date()
        if d in day_counts:
            day_counts[d]["quizzes"] += 1

    weekly_activity = [
        {
            "date": d.isoformat(),
            "day": d.strftime("%a"),
            "lessons_completed": counts["lessons"],
            "quizzes_taken": counts["quizzes"],
            "total_activities": counts["lessons"] + counts["quizzes"],
        }
        for d, counts in sorted(day_counts.items())
    ]

    perf = compute_student_performance(db, current_user)
    goals = (
        db.query(LearningGoal)
        .filter(LearningGoal.student_id == current_user.id)
        .order_by(LearningGoal.is_completed.asc(), LearningGoal.created_at.desc())
        .all()
    )
    recs = (
        db.query(Recommendation)
        .filter(Recommendation.student_id == current_user.id)
        .order_by(Recommendation.priority.asc())
        .limit(5)
        .all()
    )

    return {
        "summary": {
            "total_enrolled_courses": total_enrolled,
            "courses_completed": courses_completed,
            "overall_progress": overall_progress,
            "average_quiz_score": average_quiz_score,
            "total_quizzes_taken": len(attempts),
            "lessons_completed_total": db.query(LessonProgress)
            .filter(LessonProgress.student_id == current_user.id, LessonProgress.is_completed.is_(True))
            .count(),
        },
        "course_progress": course_progress,
        "topic_performance": perf["topic_averages"],
        "weakest_topics": perf["weak_topics"],
        "strongest_topics": perf["strong_topics"],
        "score_trend": score_trend,
        "weekly_activity": weekly_activity,
        "quiz_history": quiz_history[:10],
        "learning_goals": [
            {
                "id": g.id,
                "title": g.title,
                "target_date": g.target_date.isoformat() if g.target_date else None,
                "is_completed": g.is_completed,
            }
            for g in goals
        ],
        "recommendations": [
            {
                "id": r.id,
                "topic": r.topic,
                "course_id": r.course_id,
                "lesson_id": r.lesson_id,
                "recommendation_text": r.recommendation_text,
                "recommendation_type": r.recommendation_type,
            }
            for r in recs
        ],
    }


@router.get("/course/{course_id}")
def get_course_analytics(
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
    total_students = len(enrollments)
    completed_students = sum(1 for e, _ in enrollments if e.status == "completed")
    avg_completion = (
        round(sum(float(e.completion_percentage) for e, _ in enrollments) / total_students, 1)
        if total_students > 0
        else 0.0
    )

    quizzes = db.query(Quiz).filter(Quiz.course_id == course_id).all()
    quiz_ids = [q.id for q in quizzes]

    attempts = []
    if quiz_ids:
        attempts = (
            db.query(QuizAttempt, Quiz, User)
            .join(Quiz, QuizAttempt.quiz_id == Quiz.id)
            .join(User, QuizAttempt.student_id == User.id)
            .filter(QuizAttempt.quiz_id.in_(quiz_ids))
            .order_by(QuizAttempt.completed_at.desc())
            .all()
        )

    avg_quiz_score = (
        round(sum(float(a.percentage) for a, _, _ in attempts) / len(attempts), 1)
        if attempts
        else 0.0
    )

    topic_map = defaultdict(list)
    for a, q, _ in attempts:
        topic_map[q.topic].append(float(a.percentage))

    topic_averages = [
        {"topic": t, "average_score": round(sum(vals) / len(vals), 1), "attempts": len(vals)}
        for t, vals in topic_map.items()
    ]

    return {
        "course": {
            "id": course.id,
            "title": course.title,
            "category": course.category,
            "difficulty": course.difficulty,
            "lessons_count": db.query(Lesson).filter(Lesson.course_id == course_id).count(),
            "documents_count": db.query(Document).filter(Document.course_id == course_id).count(),
            "quizzes_count": len(quizzes),
        },
        "metrics": {
            "total_enrolled": total_students,
            "completed_students": completed_students,
            "average_completion": avg_completion,
            "average_quiz_score": avg_quiz_score,
            "total_quiz_attempts": len(attempts),
        },
        "topic_averages": topic_averages,
        "student_performance": [
            {
                "student_id": u.id,
                "name": u.name,
                "email": u.email,
                "completion_percentage": float(e.completion_percentage),
                "status": e.status,
                "enrollment_date": e.enrollment_date.isoformat(),
            }
            for e, u in enrollments
        ],
        "recent_quiz_results": [
            {
                "attempt_id": a.id,
                "student_name": u.name,
                "quiz_title": q.title,
                "topic": q.topic,
                "score": a.score,
                "total_questions": a.total_questions,
                "percentage": float(a.percentage),
                "completed_at": a.completed_at.isoformat(),
            }
            for a, q, u in attempts[:15]
        ],
    }


@router.get("/admin")
def get_admin_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    total_students = db.query(User).filter(User.role == "student").count()
    total_teachers = db.query(User).filter(User.role == "teacher").count()
    pending_teachers = (
        db.query(User).filter(User.role == "teacher", User.account_status == "pending").count()
    )
    total_courses = db.query(Course).count()
    total_enrollments = db.query(Enrollment).count()
    total_quiz_attempts = db.query(QuizAttempt).count()
    total_documents = db.query(Document).count()

    category_breakdown = []
    for cat in COURSE_CATEGORIES:
        count = db.query(Course).filter(Course.category == cat).count()
        if count > 0:
            category_breakdown.append({"category": cat, "count": count})

    # Activity trend for last 7 days
    today = datetime.now(timezone.utc).replace(tzinfo=None).date()
    start_dt = datetime.combine(today - timedelta(days=6), datetime.min.time())
    logs = db.query(ActivityLog).filter(ActivityLog.created_at >= start_dt).all()
    daily_activity = {today - timedelta(days=i): 0 for i in range(6, -1, -1)}
    for log in logs:
        d = log.created_at.date()
        if d in daily_activity:
            daily_activity[d] += 1

    recent_logs = (
        db.query(ActivityLog, User)
        .outerjoin(User, ActivityLog.user_id == User.id)
        .order_by(ActivityLog.created_at.desc())
        .limit(20)
        .all()
    )

    return {
        "totals": {
            "total_students": total_students,
            "total_teachers": total_teachers,
            "pending_teachers": pending_teachers,
            "total_courses": total_courses,
            "total_enrollments": total_enrollments,
            "total_quiz_attempts": total_quiz_attempts,
            "total_documents": total_documents,
        },
        "category_breakdown": category_breakdown,
        "daily_activity": [
            {"date": d.isoformat(), "day": d.strftime("%a"), "events": cnt}
            for d, cnt in sorted(daily_activity.items())
        ],
        "recent_activity": [
            {
                "id": log.id,
                "user_name": user.name if user else "System",
                "user_role": user.role if user else "system",
                "action": log.action,
                "details": log.details,
                "created_at": log.created_at.isoformat(),
            }
            for log, user in recent_logs
        ],
    }
