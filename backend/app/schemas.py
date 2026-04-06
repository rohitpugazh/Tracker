"""
Pydantic schemas -- define the shape of data coming IN and going OUT of the API.

Think of schemas as contracts:
  - Request schemas validate what the client sends us.
  - Response schemas control what we send back to the client.

Pydantic automatically validates types and raises clear errors if data
does not match the expected shape.
"""

from pydantic import BaseModel


class MealCreate(BaseModel):
    """
    Schema for creating a new meal.
    This is what the client must send in the request body.
    """
    name: str
    calories: int


class MealResponse(MealCreate):
    """
    Schema for returning a meal to the client.
    Extends MealCreate and adds the id assigned by the database.
    """
    id: int

    # model_config tells Pydantic to read data from SQLAlchemy model
    # objects (ORM instances), not just plain dictionaries.
    model_config = {"from_attributes": True}
