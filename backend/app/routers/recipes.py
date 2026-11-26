"""
Recipe routes.

Endpoints:
  GET    /recipes        -- list all recipes
  POST   /recipes        -- create a recipe
  GET    /recipes/{id}   -- get one recipe
  PATCH  /recipes/{id}   -- update a recipe (partial)
  DELETE /recipes/{id}   -- delete a recipe
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Recipe
from ..schemas import RecipeCreate, RecipeUpdate, RecipeResponse

router = APIRouter(prefix="/recipes", tags=["Recipes"])


@router.get("/", response_model=list[RecipeResponse])
def list_recipes(db: Session = Depends(get_db)):
    """Return all recipes sorted alphabetically."""
    return db.query(Recipe).order_by(Recipe.name).all()


@router.post("/", response_model=RecipeResponse, status_code=status.HTTP_201_CREATED)
def create_recipe(payload: RecipeCreate, db: Session = Depends(get_db)):
    recipe = Recipe(**payload.model_dump())
    db.add(recipe)
    db.commit()
    db.refresh(recipe)
    return recipe


@router.get("/{recipe_id}", response_model=RecipeResponse)
def get_recipe(recipe_id: int, db: Session = Depends(get_db)):
    recipe = db.get(Recipe, recipe_id)
    if not recipe:
        raise HTTPException(status_code=404, detail="Recipe not found")
    return recipe


@router.patch("/{recipe_id}", response_model=RecipeResponse)
def update_recipe(
    recipe_id: int, payload: RecipeUpdate, db: Session = Depends(get_db)
):
    """
    Partially update a recipe.
    Note: editing a recipe does NOT retroactively change past meal log entries
    because macros are stored as a snapshot on each log row at the time of logging.
    """
    recipe = db.get(Recipe, recipe_id)
    if not recipe:
        raise HTTPException(status_code=404, detail="Recipe not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(recipe, field, value)

    db.commit()
    db.refresh(recipe)
    return recipe


@router.delete("/{recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_recipe(recipe_id: int, db: Session = Depends(get_db)):
    """
    Delete a recipe.
    Existing meal log entries that referenced this recipe are preserved --
    their recipe_id is set to NULL by the database (ondelete=SET NULL),
    but all stored macros remain intact.
    """
    recipe = db.get(Recipe, recipe_id)
    if not recipe:
        raise HTTPException(status_code=404, detail="Recipe not found")
    db.delete(recipe)
    db.commit()
