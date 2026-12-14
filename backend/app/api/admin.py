from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.deps import require_admin
from app.database.session import get_db
from app.models.ai import ActivityLog
from app.models.course import Course, Enrollment
from app.models.user import User
from app.schemas.auth import AdminUserStatusUpdate, UserResponse
from app.services.activity_service import log_activity

router = APIRouter(prefix="/admin", tags=["Administration"])


@router.get("/users", response_model=List[UserResponse])
def list_users(
    role: Optional[str] = Query(None),
    account_status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    query = db.query(User)
    if role and role != "all":
        query = query.filter(User.role == role)
    if account_status and account_status != "all":
        query = query.filter(User.account_status == account_status)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter((User.name.ilike(term)) | (User.email.ilike(term)))
    return query.order_by(User.created_at.desc()).all()


@router.patch("/users/{user_id}/status", response_model=UserResponse)
def update_user_status(
    user_id: int,
    payload: AdminUserStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if user.id == current_user.id and payload.account_status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrators cannot deactivate their own account.",
        )

    old_status = user.account_status
    user.account_status = payload.account_status
    db.commit()
    db.refresh(user)
    log_activity(
        db,
        current_user.id,
        "USER_STATUS_CHANGED",
        f"Changed {user.email} ({user.role}) status from {old_status} to {user.account_status}",
    )
    return user


@router.get("/courses")
def list_all_courses_admin(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    courses = db.query(Course).order_by(Course.created_at.desc()).all()
    result = []
    for c in courses:
        teacher = db.query(User).filter(User.id == c.teacher_id).first()
        enrolled_count = db.query(Enrollment).filter(Enrollment.course_id == c.id).count()
        result.append(
            {
                "id": c.id,
                "title": c.title,
                "category": c.category,
                "difficulty": c.difficulty,
                "duration": c.duration,
                "is_published": c.is_published,
                "teacher_id": c.teacher_id,
                "teacher_name": teacher.name if teacher else "Unknown",
                "enrolled_count": enrolled_count,
                "created_at": c.created_at.isoformat(),
            }
        )
    return result


@router.get("/activity")
def get_system_activity(
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    rows = (
        db.query(ActivityLog, User)
        .outerjoin(User, ActivityLog.user_id == User.id)
        .order_by(ActivityLog.created_at.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": log.id,
            "user_id": log.user_id,
            "user_name": user.name if user else "System",
            "user_email": user.email if user else None,
            "user_role": user.role if user else "system",
            "action": log.action,
            "details": log.details,
            "created_at": log.created_at.isoformat(),
        }
        for log, user in rows
    ]
