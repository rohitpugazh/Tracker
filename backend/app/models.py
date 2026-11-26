"""
SQLAlchemy database models.

Each class maps to one table in the database. The attributes annotated
with Mapped[] become columns. Relationships let us navigate between
related rows in Python without writing SQL joins manually.
"""

import enum
from datetime import date, datetime, time, timezone
from typing import Optional

from sqlalchemy import Date, Enum, Float, ForeignKey, String, Text, Time
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def utcnow() -> datetime:
    """Current UTC time as a naive datetime (datetime.utcnow is deprecated)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


# ---------------------------------------------------------------------------
# Enums
# ---------------------------------------------------------------------------

class MealType(str, enum.Enum):
    """
    The four meal slots in a day.
    Inheriting from str means the value is stored as a plain string in the DB,
    which makes it human-readable and easy to work with in JSON responses.
    """
    BREAKFAST = "breakfast"
    LUNCH = "lunch"
    DINNER = "dinner"
    SNACKS = "snacks"


# ---------------------------------------------------------------------------
# GoalProfile
# ---------------------------------------------------------------------------

class GoalProfile(Base):
    """
    A named set of daily macro targets (e.g. "Cutting", "Maintenance").
    Only one profile should be active at a time -- enforced in the API layer.
    """

    __tablename__ = "goal_profiles"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)

    # Only one profile may be active; the API ensures mutual exclusivity.
    is_active: Mapped[bool] = mapped_column(default=False, nullable=False)

    # Daily targets -- stored in kcal (calories) or grams (macros).
    cal_target: Mapped[float] = mapped_column(Float, nullable=False)
    protein_target: Mapped[float] = mapped_column(Float, nullable=False)
    carbs_target: Mapped[float] = mapped_column(Float, nullable=False)
    fat_target: Mapped[float] = mapped_column(Float, nullable=False)
    fiber_target: Mapped[float] = mapped_column(Float, nullable=False)


# ---------------------------------------------------------------------------
# Recipe
# ---------------------------------------------------------------------------

class Recipe(Base):
    """
    A reusable meal-prep template with a known number of servings.
    Macros are stored per serving so that logging a recipe just requires
    specifying how many servings were eaten.

    The ingredients fields are left as free text for now -- a future AI
    agent will parse them to auto-fill the macro fields.
    """

    __tablename__ = "recipes"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # How many equal portions this batch makes.
    total_servings: Mapped[float] = mapped_column(Float, nullable=False)

    # Nutritional values for a single serving.
    cal_per_serving: Mapped[float] = mapped_column(Float, nullable=False)
    protein_per_serving: Mapped[float] = mapped_column(Float, nullable=False)
    carbs_per_serving: Mapped[float] = mapped_column(Float, nullable=False)
    fat_per_serving: Mapped[float] = mapped_column(Float, nullable=False)
    fiber_per_serving: Mapped[float] = mapped_column(Float, nullable=False)

    # Future AI feature: paste raw ingredients or a recipe URL here.
    ingredients_raw: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    ingredients_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)

    created_at: Mapped[datetime] = mapped_column(default=utcnow, nullable=False)

    # One recipe can appear in many meal log entries.
    meal_logs: Mapped[list["MealLog"]] = relationship("MealLog", back_populates="recipe")


# ---------------------------------------------------------------------------
# MealLog
# ---------------------------------------------------------------------------

class MealLog(Base):
    """
    A single food entry recorded by the user on a given day.

    Two ways to create an entry:
      1. From a recipe  -- set recipe_id; name + macros are copied from the recipe.
      2. Manual entry   -- leave recipe_id null; enter name and macros directly.

    Macros are always stored directly on the log row (not looked up from the
    recipe at query time). This means editing a recipe later never corrupts
    historical data.
    """

    __tablename__ = "meal_logs"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)

    # When the meal was eaten.
    date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    time: Mapped[time] = mapped_column(Time, nullable=False)

    meal_type: Mapped[MealType] = mapped_column(Enum(MealType), nullable=False)

    # Optional link to the recipe this entry was logged from.
    # Null for manual entries.
    recipe_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("recipes.id", ondelete="SET NULL"), nullable=True
    )

    # Human-readable label for the entry (mirrors recipe name or user-entered).
    name: Mapped[str] = mapped_column(String(200), nullable=False)

    # How many servings of this item were eaten.
    servings: Mapped[float] = mapped_column(Float, nullable=False)

    # Snapshot of macros at time of logging -- history-safe.
    calories: Mapped[float] = mapped_column(Float, nullable=False)
    protein: Mapped[float] = mapped_column(Float, nullable=False)
    carbs: Mapped[float] = mapped_column(Float, nullable=False)
    fat: Mapped[float] = mapped_column(Float, nullable=False)
    fiber: Mapped[float] = mapped_column(Float, nullable=False)

    created_at: Mapped[datetime] = mapped_column(default=utcnow, nullable=False)

    # Navigation back to the source recipe (may be None for manual entries).
    recipe: Mapped[Optional["Recipe"]] = relationship("Recipe", back_populates="meal_logs")
