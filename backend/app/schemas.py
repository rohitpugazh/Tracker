"""
Pydantic schemas define the shape of data flowing in and out of the API.

For each resource we define three schemas:
  - Create   : fields required when creating a new record
  - Update   : same fields but all Optional (supports partial updates)
  - Response : what we send back, including DB-generated fields like id

Pydantic validates incoming data automatically -- if a required field is
missing or has the wrong type, FastAPI returns a clear 422 error before
our code even runs.

Note: we import the datetime module as `dt` (rather than `from datetime
import date`) because several schemas have a field literally called `date`
or `time`. Writing `date: date` makes the field name shadow the type, which
Pydantic can trip over on newer Python versions.
"""

import datetime as dt
from typing import Annotated, ClassVar, Optional

from pydantic import BaseModel, Field, StringConstraints, model_validator

from .models import MealType


# ---------------------------------------------------------------------------
# Reusable field types
# ---------------------------------------------------------------------------

# Calories and grams can be zero (e.g. 0 g fiber) but never negative.
NonNegative = Annotated[float, Field(ge=0)]

# Servings must be a real amount -- 0 servings would make no sense and
# would break the per-serving maths.
Positive = Annotated[float, Field(gt=0)]

# Names are trimmed and must contain at least one character.
ShortName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Url = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]


class PartialUpdate(BaseModel):
    """
    Base class for PATCH schemas.

    Every field is optional so the client can send only what changed. But a
    client must not send an explicit `null` for a column that the database
    requires (e.g. {"name": null}) -- that would crash on commit. Subclasses
    list the columns that genuinely may be cleared in `nullable_fields`.
    """

    nullable_fields: ClassVar[frozenset[str]] = frozenset()

    @model_validator(mode="after")
    def reject_nulls_for_required_columns(self):
        bad = sorted(
            f for f in self.model_fields_set
            if getattr(self, f) is None and f not in self.nullable_fields
        )
        if bad:
            raise ValueError(f"These fields cannot be null: {', '.join(bad)}")
        return self


# ---------------------------------------------------------------------------
# Goal Profile
# ---------------------------------------------------------------------------

class GoalProfileCreate(BaseModel):
    name: ShortName
    cal_target: NonNegative
    protein_target: NonNegative
    carbs_target: NonNegative
    fat_target: NonNegative
    fiber_target: NonNegative


class GoalProfileUpdate(PartialUpdate):
    """All fields optional -- only the ones sent will be updated."""
    name: Optional[ShortName] = None
    cal_target: Optional[NonNegative] = None
    protein_target: Optional[NonNegative] = None
    carbs_target: Optional[NonNegative] = None
    fat_target: Optional[NonNegative] = None
    fiber_target: Optional[NonNegative] = None


class GoalProfileResponse(GoalProfileCreate):
    id: int
    is_active: bool

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Recipe
# ---------------------------------------------------------------------------

class RecipeCreate(BaseModel):
    name: Name
    description: Optional[str] = None
    total_servings: Positive
    cal_per_serving: NonNegative
    protein_per_serving: NonNegative
    carbs_per_serving: NonNegative
    fat_per_serving: NonNegative
    fiber_per_serving: NonNegative
    ingredients_raw: Optional[str] = None
    ingredients_url: Optional[Url] = None


class RecipeUpdate(PartialUpdate):
    # These text fields may be cleared by sending null.
    nullable_fields: ClassVar[frozenset[str]] = frozenset(
        {"description", "ingredients_raw", "ingredients_url"}
    )

    name: Optional[Name] = None
    description: Optional[str] = None
    total_servings: Optional[Positive] = None
    cal_per_serving: Optional[NonNegative] = None
    protein_per_serving: Optional[NonNegative] = None
    carbs_per_serving: Optional[NonNegative] = None
    fat_per_serving: Optional[NonNegative] = None
    fiber_per_serving: Optional[NonNegative] = None
    ingredients_raw: Optional[str] = None
    ingredients_url: Optional[Url] = None


class RecipeResponse(RecipeCreate):
    id: int
    created_at: dt.datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Meal Log
# ---------------------------------------------------------------------------
#
# The macro fields on a meal log (calories, protein, ...) are always the
# TOTAL for the entry -- i.e. already multiplied by `servings`. That is true
# for what you send and for what you get back, so the API is symmetric.
#
# (The frontend's manual-entry form asks for macros *per serving* plus a
# quantity, and multiplies them before sending.)

class MealLogCreate(BaseModel):
    date: dt.date
    time: Optional[dt.time] = None     # defaults to current time in the router
    meal_type: MealType
    servings: Positive = 1.0

    # --- Recipe mode ---
    # Provide recipe_id and the router will look up + calculate macros.
    recipe_id: Optional[int] = None

    # --- Manual mode ---
    # Provide name + all macro values (totals for this entry) directly.
    name: Optional[Name] = None
    calories: Optional[NonNegative] = None
    protein: Optional[NonNegative] = None
    carbs: Optional[NonNegative] = None
    fat: Optional[NonNegative] = None
    fiber: Optional[NonNegative] = None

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


class MealLogUpdate(PartialUpdate):
    """
    Partial update -- any subset of fields may be sent.

    If `servings` changes, the router scales every macro field you did NOT
    send proportionally (2 -> 3 servings multiplies them by 1.5).
    """
    date: Optional[dt.date] = None
    time: Optional[dt.time] = None
    meal_type: Optional[MealType] = None
    name: Optional[Name] = None
    servings: Optional[Positive] = None
    calories: Optional[NonNegative] = None
    protein: Optional[NonNegative] = None
    carbs: Optional[NonNegative] = None
    fat: Optional[NonNegative] = None
    fiber: Optional[NonNegative] = None


class MealLogResponse(BaseModel):
    id: int
    date: dt.date
    time: dt.time
    meal_type: MealType
    recipe_id: Optional[int]
    name: str
    servings: float
    calories: float
    protein: float
    carbs: float
    fat: float
    fiber: float
    created_at: dt.datetime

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
    date: dt.date
    meals: list[MealLogResponse]
    totals: MacroTotals
    goal: Optional[MacroTotals]    # None when no profile is active
    goal_name: Optional[str] = None  # name of the active profile, if any
    deltas: Optional[MacroDeltas]  # None when no profile is active


class DayTotals(MacroTotals):
    """
    One row of the calendar overview: the totals for a single day that has
    at least one logged entry. Used to mark days with data on the calendar.
    """
    date: dt.date
    entries: int
