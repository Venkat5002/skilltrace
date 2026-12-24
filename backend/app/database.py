"""Database connection and the session each request uses."""
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import settings

is_sqlite = settings.database_url.startswith("sqlite")

engine = create_engine(
    settings.database_url,
    # Neon closes idle connections, so test each one before using it.
    pool_pre_ping=True,
    # Neon's shared connections do not support prepared statements, so turn them off.
    connect_args={"check_same_thread": False} if is_sqlite else {"prepare_threshold": None},
)

if is_sqlite:
    # SQLite ignores foreign keys unless this is switched on for each connection.
    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")


SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    """Give a route a database session and always close it afterwards."""
    with SessionLocal() as db:
        yield db
