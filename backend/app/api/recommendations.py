from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.ai.recommendation_engine import (
    compute_student_performance,
    generate_and_save_recommendations,
)
from app.core.deps import get_current_user
from app.database.session import get_db
from app.models.ai import Recommendation
from app.models.course import Course, Lesson
from app.models.user import User
from app.schemas.ai import RecommendationResponse
from app.services.activity_service import log_activity

router = APIRouter(prefix="/recommendations", tags=["Recommendations"])


def _serialize_rec(db: Session, rec: Recommendation) -> RecommendationResponse:
    course = db.query(Course).filter(Course.id == rec.course_id).first() if rec.course_id else None
    lesson = db.query(Lesson).filter(Lesson.id == rec.lesson_id).first() if rec.lesson_id else None
    return RecommendationResponse(
        id=rec.id,
        student_id=rec.student_id,
        topic=rec.topic,
        course_id=rec.course_id,
        lesson_id=rec.lesson_id,
        recommendation_text=rec.recommendation_text,
        recommendation_type=rec.recommendation_type,
        priority=rec.priority,
        is_read=rec.is_read,
        created_at=rec.created_at,
        course_title=course.title if course else None,
        lesson_title=lesson.title if lesson else None,
    )


@router.get("")
def get_recommendations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    recs = (
        db.query(Recommendation)
        .filter(Recommendation.student_id == current_user.id)
        .order_by(Recommendation.priority.asc(), Recommendation.created_at.desc())
        .all()
    )
    if not recs:
        recs = generate_and_save_recommendations(db, current_user)

    perf = compute_student_performance(db, current_user)
    return {
        "recommendations": [_serialize_rec(db, r) for r in recs],
        "performance_summary": {
            "topic_averages": perf["topic_averages"],
            "weak_topics": perf["weak_topics"],
            "strong_topics": perf["strong_topics"],
            "interests": perf["interests"],
        },
    }


@router.post("/generate")
def regenerate_recommendations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    recs = generate_and_save_recommendations(db, current_user)
    perf = compute_student_performance(db, current_user)
    log_activity(db, current_user.id, "RECOMMENDATIONS_GENERATED", "Refreshed AI learning path")
    return {
        "recommendations": [_serialize_rec(db, r) for r in recs],
        "performance_summary": {
            "topic_averages": perf["topic_averages"],
            "weak_topics": perf["weak_topics"],
            "strong_topics": perf["strong_topics"],
            "interests": perf["interests"],
        },
    }


@router.patch("/{rec_id}/read")
def mark_recommendation_read(
    rec_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rec = db.query(Recommendation).filter(Recommendation.id == rec_id).first()
    if not rec or rec.student_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recommendation not found.")
    rec.is_read = True
    db.commit()
    return {"id": rec.id, "is_read": True}
