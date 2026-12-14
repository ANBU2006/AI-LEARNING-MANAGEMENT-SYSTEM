from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.database.session import get_db
from app.models.ai import LearningGoal
from app.models.user import User
from app.schemas.ai import LearningGoalCreate, LearningGoalResponse, LearningGoalUpdate

router = APIRouter(prefix="/goals", tags=["Learning Goals"])


@router.get("", response_model=List[LearningGoalResponse])
def list_goals(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(LearningGoal)
        .filter(LearningGoal.student_id == current_user.id)
        .order_by(LearningGoal.is_completed.asc(), LearningGoal.created_at.desc())
        .all()
    )


@router.post("", response_model=LearningGoalResponse, status_code=status.HTTP_201_CREATED)
def create_goal(
    payload: LearningGoalCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    goal = LearningGoal(
        student_id=current_user.id,
        title=payload.title.strip(),
        target_date=payload.target_date,
    )
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return goal


@router.patch("/{goal_id}", response_model=LearningGoalResponse)
def update_goal(
    goal_id: int,
    payload: LearningGoalUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    goal = db.query(LearningGoal).filter(LearningGoal.id == goal_id).first()
    if not goal or goal.student_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found.")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(goal, field, val)
    db.commit()
    db.refresh(goal)
    return goal


@router.delete("/{goal_id}")
def delete_goal(
    goal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    goal = db.query(LearningGoal).filter(LearningGoal.id == goal_id).first()
    if not goal or goal.student_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found.")
    db.delete(goal)
    db.commit()
    return {"message": "Goal deleted."}
