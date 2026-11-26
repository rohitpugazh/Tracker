"""
Meal Log routes.

Endpoints:
  GET    /meal-logs           -- list entries, optionally filtered by date
  POST   /meal-logs           -- log a meal (recipe mode or manual mode)
  GET    /meal-logs/{id}      -- get one entry
  PATCH  /meal-logs/{id}      -- update an entry
  DELETE /meal-logs/{id}      -- delete an entry

The POST endpoint supports two modes:
  Recipe mode  -- supply recipe_id + servings; macros are calculated automatically.
  Manual mode  -- supply name + all five macro values (entry totals) directly.
"""

from datetime import date, datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import MealLog, Recipe
from ..schemas import MealLogCreate, MealLogUpdate, MealLogResponse

router = APIRouter(prefix="/meal-logs", tags=["Meal Logs"])

# The nutrition columns stored on every log row (totals for the entry).
MACRO_FIELDS = ("calories", "protein", "carbs", "fat", "fiber")


@router.get("/", response_model=list[MealLogResponse])
def list_meal_logs(
    target_date: Optional[date] = Query(default=None, alias="date"),
    db: Session = Depends(get_db),
):
    """
    List meal log entries.
    Pass ?date=YYYY-MM-DD to filter to a single day (most common use case).
    Omit the parameter to return all entries ever logged.
    """
    query = db.query(MealLog)
    if target_date:
        query = query.filter(MealLog.date == target_date)
    return query.order_by(MealLog.date.desc(), MealLog.time).all()


@router.post("/", response_model=MealLogResponse, status_code=status.HTTP_201_CREATED)
def create_meal_log(payload: MealLogCreate, db: Session = Depends(get_db)):
    """
    Log a meal.

    Recipe mode  (recipe_id provided):
      The router fetches the recipe, multiplies its per-serving macros by
      the requested number of servings, and stores the result on the log entry.
      If no name is provided, the recipe name is used automatically.

    Manual mode  (no recipe_id):
      The Pydantic schema already validates that name + all macros are present,
      so the router can store them directly. The macros sent are the totals
      for the entry (the UI multiplies per-serving values by the quantity).
    """
    data = payload.model_dump()

    # Default to the current time if the client did not send one.
    if data["time"] is None:
        data["time"] = datetime.now().time()

    if payload.recipe_id is not None:
        recipe = db.get(Recipe, payload.recipe_id)
        if not recipe:
            raise HTTPException(status_code=404, detail="Recipe not found")

        s = payload.servings
        # Use the recipe name unless the client overrode it.
        data["name"] = data["name"] or recipe.name
        # Multiply per-serving values by the number of servings eaten.
        data["calories"] = recipe.cal_per_serving * s
        data["protein"]  = recipe.protein_per_serving * s
        data["carbs"]    = recipe.carbs_per_serving * s
        data["fat"]      = recipe.fat_per_serving * s
        data["fiber"]    = recipe.fiber_per_serving * s

    log = MealLog(**data)
    db.add(log)
    db.commit()
    db.refresh(log)
    return log


@router.get("/{log_id}", response_model=MealLogResponse)
def get_meal_log(log_id: int, db: Session = Depends(get_db)):
    log = db.get(MealLog, log_id)
    if not log:
        raise HTTPException(status_code=404, detail="Meal log entry not found")
    return log


@router.patch("/{log_id}", response_model=MealLogResponse)
def update_meal_log(
    log_id: int, payload: MealLogUpdate, db: Session = Depends(get_db)
):
    """
    Partially update a meal log entry.
    For example, you can correct the calorie count without touching any other field.

    Changing servings rescales the entry's stored macros proportionally
    (2 -> 3 servings multiplies them by 1.5). Any macro you send explicitly in
    the same request wins over the scaled value. Scaling uses the snapshot on
    the log row, never the current recipe, so editing a recipe later still
    can't change history.
    """
    log = db.get(MealLog, log_id)
    if not log:
        raise HTTPException(status_code=404, detail="Meal log entry not found")

    updates = payload.model_dump(exclude_unset=True)

    if "servings" in updates and log.servings > 0:
        factor = updates["servings"] / log.servings
        for field in MACRO_FIELDS:
            if field not in updates:
                updates[field] = getattr(log, field) * factor

    for field, value in updates.items():
        setattr(log, field, value)

    db.commit()
    db.refresh(log)
    return log


@router.delete("/{log_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_meal_log(log_id: int, db: Session = Depends(get_db)):
    log = db.get(MealLog, log_id)
    if not log:
        raise HTTPException(status_code=404, detail="Meal log entry not found")
    db.delete(log)
    db.commit()
