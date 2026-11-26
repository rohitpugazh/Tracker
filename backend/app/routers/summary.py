"""
Daily summary endpoints.

Aggregates meal log entries and computes:
  - totals  : sum of every macro across all meals
  - goal    : the active goal profile targets (None if no profile is active)
  - deltas  : totals minus goal (positive = over, negative = under)

Endpoints:
  GET /summary?date=YYYY-MM-DD                     -- one day in full detail
  GET /summary/days?start=YYYY-MM-DD&end=YYYY-MM-DD -- per-day totals for a
                                                      date range (calendar view)
"""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import GoalProfile, MealLog
from ..schemas import DailySummary, DayTotals, MacroDeltas, MacroTotals, MealLogResponse

router = APIRouter(prefix="/summary", tags=["Summary"])

# Longest range /summary/days will return in one call (about a year).
MAX_RANGE_DAYS = 366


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
        .order_by(MealLog.time, MealLog.id)
        .all()
    )

    # Sum up every macro across all meals logged that day.
    totals = MacroTotals(
        calories=round(sum(m.calories for m in meals), 2),
        protein=round(sum(m.protein for m in meals), 2),
        carbs=round(sum(m.carbs for m in meals), 2),
        fat=round(sum(m.fat for m in meals), 2),
        fiber=round(sum(m.fiber for m in meals), 2),
    )

    active_profile = (
        db.query(GoalProfile).filter(GoalProfile.is_active == True).first()  # noqa: E712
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
        goal_name=active_profile.name if active_profile else None,
        deltas=deltas,
    )


@router.get("/days", response_model=list[DayTotals])
def get_day_totals(
    start: date = Query(..., description="First day of the range (inclusive)"),
    end: date = Query(..., description="Last day of the range (inclusive)"),
    db: Session = Depends(get_db),
):
    """
    Return one row per day that has at least one logged entry in the range.

    Days with nothing logged are simply absent. The calendar uses this to
    mark which past days have history, so the SQL does the grouping rather
    than loading every meal row into Python.
    """
    if end < start:
        raise HTTPException(status_code=422, detail="end must be on or after start")
    if (end - start).days >= MAX_RANGE_DAYS:
        raise HTTPException(
            status_code=422, detail=f"Range may cover at most {MAX_RANGE_DAYS} days"
        )

    rows = (
        db.query(
            MealLog.date,
            func.count(MealLog.id),
            func.sum(MealLog.calories),
            func.sum(MealLog.protein),
            func.sum(MealLog.carbs),
            func.sum(MealLog.fat),
            func.sum(MealLog.fiber),
        )
        .filter(MealLog.date >= start, MealLog.date <= end)
        .group_by(MealLog.date)
        .order_by(MealLog.date)
        .all()
    )

    return [
        DayTotals(
            date=day,
            entries=entries,
            calories=round(cal, 2),
            protein=round(protein, 2),
            carbs=round(carbs, 2),
            fat=round(fat, 2),
            fiber=round(fiber, 2),
        )
        for day, entries, cal, protein, carbs, fat, fiber in rows
    ]
