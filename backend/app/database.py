"""
Database connection setup using SQLAlchemy.

SQLAlchemy uses an 'engine' to talk to the database, a 'SessionLocal'
factory to create individual database sessions, and a 'Base' class that
all our models will inherit from so SQLAlchemy knows about our tables.
"""

import os

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

# Load environment variables from a .env file (e.g. DATABASE_URL)
load_dotenv()

# Read the database URL from the environment.
# Falls back to a local SQLite file so the app works out of the box
# before PostgreSQL is configured.
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./tracker.db")

# The engine is the low-level connection to the database.
# check_same_thread=False is only needed for SQLite (harmless for Postgres).
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if "sqlite" in DATABASE_URL else {},
)

# SessionLocal is a factory: calling SessionLocal() gives us a new DB session.
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """All SQLAlchemy models inherit from this Base class."""
    pass


def get_db():
    """
    Dependency function used by FastAPI route handlers.

    FastAPI calls this automatically and passes the session in.
    The finally block ensures the session is always closed after
    the request finishes, even if an error occurs.
    """
    db = SessionLocal()
    try:
        yield db  # yield pauses here and gives the session to the route
    finally:
        db.close()
