"""
Database connection setup using SQLAlchemy.

SQLAlchemy uses an 'engine' to talk to the database, a 'SessionLocal'
factory to create individual database sessions, and a 'Base' class that
all our models will inherit from so SQLAlchemy knows about our tables.
"""

import os

from dotenv import load_dotenv
from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

# Load environment variables from a .env file (e.g. DATABASE_URL)
load_dotenv()


def normalize_database_url(url: str) -> str:
    """
    Point plain PostgreSQL URLs at the psycopg (v3) driver.

    SQLAlchemy assumes the older psycopg2 driver for "postgresql://", but
    requirements.txt installs psycopg 3. Rewriting the scheme lets you paste
    a normal connection string (e.g. postgresql://user:pass@localhost/tracker).
    """
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


# Read the database URL from the environment.
# Falls back to a local SQLite file so the app works out of the box
# before PostgreSQL is configured.
DATABASE_URL = normalize_database_url(os.getenv("DATABASE_URL", "sqlite:///./tracker.db"))


def make_engine(url: str) -> Engine:
    """
    Create an engine for the given URL.

    check_same_thread=False is only needed for SQLite (FastAPI may use the
    connection from a different thread than the one that created it).
    """
    is_sqlite = url.startswith("sqlite")
    new_engine = create_engine(
        url,
        connect_args={"check_same_thread": False} if is_sqlite else {},
    )

    if is_sqlite:
        # SQLite ignores foreign keys (including ON DELETE SET NULL) unless
        # this pragma is switched on for every new connection.
        @event.listens_for(new_engine, "connect")
        def _enable_sqlite_foreign_keys(dbapi_connection, _record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    return new_engine


# The engine is the low-level connection to the database.
engine = make_engine(DATABASE_URL)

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
