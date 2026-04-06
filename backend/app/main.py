"""
Entry point for the Calorie Tracker FastAPI application.

FastAPI automatically generates interactive API docs at:
  - http://localhost:8000/docs   (Swagger UI)
  - http://localhost:8000/redoc  (ReDoc)
"""

from fastapi import FastAPI

# Create the FastAPI application instance.
# The title and version appear in the auto-generated docs.
app = FastAPI(
    title="Calorie Tracker API",
    version="0.1.0",
)


@app.get("/")
def root():
    """Health-check endpoint -- confirms the server is running."""
    return {"message": "Calorie Tracker API is running!"}
