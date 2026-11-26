"""
Goal Profile routes.

Endpoints:
  GET    /goal-profiles           -- list all profiles
  POST   /goal-profiles           -- create a profile
  GET    /goal-profiles/{id}      -- get one profile
  PATCH  /goal-profiles/{id}      -- update a profile (partial)
  DELETE /goal-profiles/{id}      -- delete a profile
  PATCH  /goal-profiles/{id}/activate  -- set as the active profile
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import GoalProfile
from ..schemas import GoalProfileCreate, GoalProfileUpdate, GoalProfileResponse

router = APIRouter(prefix="/goal-profiles", tags=["Goal Profiles"])


@router.get("/", response_model=list[GoalProfileResponse])
def list_goal_profiles(db: Session = Depends(get_db)):
    """Return all goal profiles, active one first."""
    return (
        db.query(GoalProfile)
        .order_by(GoalProfile.is_active.desc(), GoalProfile.name)
        .all()
    )


@router.post("/", response_model=GoalProfileResponse, status_code=status.HTTP_201_CREATED)
def create_goal_profile(payload: GoalProfileCreate, db: Session = Depends(get_db)):
    """
    Create a new goal profile.
    New profiles start as inactive -- use the /activate endpoint to set one active.
    """
    profile = GoalProfile(**payload.model_dump())
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile


@router.get("/{profile_id}", response_model=GoalProfileResponse)
def get_goal_profile(profile_id: int, db: Session = Depends(get_db)):
    profile = db.get(GoalProfile, profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Goal profile not found")
    return profile


@router.patch("/{profile_id}", response_model=GoalProfileResponse)
def update_goal_profile(
    profile_id: int, payload: GoalProfileUpdate, db: Session = Depends(get_db)
):
    """
    Partially update a profile.
    Only the fields included in the request body are changed.
    model_dump(exclude_unset=True) is the key -- it skips any field the
    client did not send, so they keep their existing values.
    """
    profile = db.get(GoalProfile, profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Goal profile not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(profile, field, value)

    db.commit()
    db.refresh(profile)
    return profile


@router.delete("/{profile_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_goal_profile(profile_id: int, db: Session = Depends(get_db)):
    profile = db.get(GoalProfile, profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Goal profile not found")
    db.delete(profile)
    db.commit()


@router.patch("/{profile_id}/activate", response_model=GoalProfileResponse)
def activate_goal_profile(profile_id: int, db: Session = Depends(get_db)):
    """
    Set a profile as the active one.

    We first deactivate ALL profiles in a single query, then activate
    just the requested one. This guarantees only one is ever active,
    regardless of the current state.
    """
    profile = db.get(GoalProfile, profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Goal profile not found")

    db.query(GoalProfile).update({"is_active": False})
    profile.is_active = True
    db.commit()
    db.refresh(profile)
    return profile
