"""
Pydantic schemas define the shape of data flowing in and out of the API.

For each resource we define three schemas:
  - Create   : fields required when creating a new record
  - Update   : same fields but all Optional (supports partial updates)
  - Response : what we send back, including DB-generated fields like id

Pydantic validates incoming data automatically -- if a required field is
missing or has the wrong type, FastAPI returns a clear 400 error before
our code even runs.
"""

from datetime import date, datetime, time
from typing import Optional

from pydantic import BaseModel, model_validator

from .models import MealType


# ---------------------------------------------------------------------------
# Goal Profile
# ---------------------------------------------------------------------------

class GoalProfileCreate(BaseModel):
    name: str
    cal_target: float
    protein_target: float
    carbs_target: float
    fat_target: float
    fiber_target: float


class GoalProfileUpdate(BaseModel):
    """All fields optional -- only the ones sent will be updated."""
    name: Optional[str] = None
    cal_target: Optional[float] = None
    protein_target: Optional[float] = None
    carbs_target: Optional[float] = None
    fat_target: Optional[float] = None
    fiber_target: Optional[float] = None


class GoalProfileResponse(GoalProfileCreate):
    id: int
    is_active: bool

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Recipe
# ---------------------------------------------------------------------------

class RecipeCreate(BaseModel):
    name: str
    description: Optional[str] = None
    total_servings: float
    cal_per_serving: float
    protein_per_serving: float
    carbs_per_serving: float
    fat_per_serving: float
    fiber_per_serving: float
    ingredients_raw: Optional[str] = None
    ingredients_url: Optional[str] = None


class RecipeUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    total_servings: Optional[float] = None
    cal_per_serving: Optional[float] = None
    protein_per_serving: Optional[float] = None
    carbs_per_serving: Optional[float] = None
    fat_per_serving: Optional[float] = None
    fiber_per_serving: Optional[float] = None
    ingredients_raw: Optional[str] = None
    ingredients_url: Optional[str] = None


class RecipeResponse(RecipeCreate):
    id: int
    created_at: datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Meal Log
# ---------------------------------------------------------------------------

class MealLogCreate(BaseModel):
    date: date
    time: Optional[time] = None     # defaults to current time in the router
    meal_type: MealType
    servings: float = 1.0

    # --- Recipe mode ---
    # Provide recipe_id and the router will look up + calculate macros.
    recipe_id: Optional[int] = None

    # --- Manual mode ---
    # Provide name + all macro values directly.
    name: Optional[str] = None
    calories: Optional[float] = None
    protein: Optional[float] = None
    carbs: Optional[float] = None
    fat: Optional[float] = None
    fiber: Optional[float] = None

    @model_validator(mode="after")
    def check_entry_mode(self) -> "MealLogCreate":
        """
        Ensure the request is valid for one of the two entry modes.

        If no recipe_id is given (manual mode), all five macro fields
        and name must be provided. Otherwise the router would have no
        data to store.
        """
        if self.recipe_id is None:
            missing = [
                f for f in ["name", "calories", "protein", "carbs", "fat", "fiber"]
                if getattr(self, f) is None
            ]
            if missing:
                raise ValueError(
                    f"Manual entries require: {', '.join(missing)}. "
                    "Alternatively, provide a recipe_id to auto-fill macros."
                )
        return self


class MealLogUpdate(BaseModel):
    """Partial update -- any subset of fields may be sent."""
    date: Optional[date] = None
    time: Optional[time] = None
    meal_type: Optional[MealType] = None
    name: Optional[str] = None
    servings: Optional[float] = None
    calories: Optional[float] = None
    protein: Optional[float] = None
    carbs: Optional[float] = None
    fat: Optional[float] = None
    fiber: Optional[float] = None


class MealLogResponse(BaseModel):
    id: int
    date: date
    time: time
    meal_type: MealType
    recipe_id: Optional[int]
    name: str
    servings: float
    calories: float
    protein: float
    carbs: float
    fat: float
    fiber: float
    created_at: datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Daily Summary (computed -- not a DB table)
# ---------------------------------------------------------------------------

class MacroTotals(BaseModel):
    """Summed macro values for a set of meal log entries."""
    calories: float
    protein: float
    carbs: float
    fat: float
    fiber: float


class MacroDeltas(BaseModel):
    """
    Difference between what was consumed and the goal target.
    Positive = over target, negative = still under target.
    """
    calories: float
    protein: float
    carbs: float
    fat: float
    fiber: float


class DailySummary(BaseModel):
    date: date
    meals: list[MealLogResponse]
    totals: MacroTotals
    goal: Optional[MacroTotals]    # None when no profile is active
    deltas: Optional[MacroDeltas]  # None when no profile is active
