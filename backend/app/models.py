"""
SQLAlchemy database models.

A model maps a Python class to a database table.
Each class attribute annotated with Mapped becomes a column.
"""

from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


class Meal(Base):
    """
    Represents a single meal entry logged by the user.

    __tablename__ tells SQLAlchemy which table in the database this
    class corresponds to.
    """

    __tablename__ = "meals"

    # primary_key=True means this column uniquely identifies each row.
    # SQLAlchemy will auto-increment it for us.
    id: Mapped[int] = mapped_column(primary_key=True, index=True)

    # The name of the meal, e.g. "Chicken salad"
    name: Mapped[str] = mapped_column(nullable=False)

    # Number of calories -- must be provided (not nullable)
    calories: Mapped[int] = mapped_column(nullable=False)
