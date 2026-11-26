"""
Daily summary endpoint.

Aggregates all meal log entries for a given day and computes:
  - totals  : sum of every macro across all meals
  - goal    : the active goal profile targets (None if no profile is active)
  - deltas  : totals minus goal (positive = over, negative = under)

Endpoint:
  GET /summary?date=YYYY-MM-DD
"""

from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import GoalProfile, MealLog
from ..schemas import DailySummary, MacroDeltas, MacroTotals, MealLogResponse

router = APIRouter(prefix="/summary", tags=["Summary"])


@router.get("/", response_model=DailySummary)
def get_daily_summary(
    target_date: date = Query(default_factory=date.today, alias="date"),
    db: Session = Depends(get_db),
):
    """
    Return a full nutritional summary for the requested day.

    The date defaults to today if omitted.
    Deltas are only included when a goal profile is active.
    """
    meals = (
        db.query(MealLog)
        .filter(MealLog.date == target_date)
        .order_by(MealLog.time)
        .all()
    )

    # Sum up every macro across all meals logged that day.
    totals = MacroTotals(
        calories=sum(m.calories for m in meals),
        protein=sum(m.protein for m in meals),
        carbs=sum(m.carbs for m in meals),
        fat=sum(m.fat for m in meals),
        fiber=sum(m.fiber for m in meals),
    )

    active_profile = (
        db.query(GoalProfile).filter(GoalProfile.is_active == True).first()
    )

    goal = None
    deltas = None

    if active_profile:
        goal = MacroTotals(
            calories=active_profile.cal_target,
            protein=active_profile.protein_target,
            carbs=active_profile.carbs_target,
            fat=active_profile.fat_target,
            fiber=active_profile.fiber_target,
        )
        # Positive delta means over target; negative means under target.
        deltas = MacroDeltas(
            calories=round(totals.calories - goal.calories, 2),
            protein=round(totals.protein - goal.protein, 2),
            carbs=round(totals.carbs - goal.carbs, 2),
            fat=round(totals.fat - goal.fat, 2),
            fiber=round(totals.fiber - goal.fiber, 2),
        )

    return DailySummary(
        date=target_date,
        meals=[MealLogResponse.model_validate(m) for m in meals],
        totals=totals,
        goal=goal,
        deltas=deltas,
    )
