from typing import Optional
from sqlalchemy.orm import Session
from app.models.ai import ActivityLog


def log_activity(db: Session, user_id: Optional[int], action: str, details: Optional[str] = None) -> None:
    """Record a system or user activity entry for admin monitoring."""
    entry = ActivityLog(user_id=user_id, action=action, details=details[:500] if details else None)
    db.add(entry)
    db.commit()
