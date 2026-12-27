"""Starts the API. Run with: uvicorn app.main:app --reload"""
import os
import time
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from . import models  # noqa: F401  (registers the tables)
from .config import settings
from .database import Base, engine, get_db
from .routers import assessments, attempts, auth, courses, dashboard, materials, questions, reports, student, users


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Creates any missing table. On Vercel the build has already done this, and
    # skipping it here lets the server wake up faster.
    if not os.environ.get("VERCEL"):
        Base.metadata.create_all(engine)
    yield


app = FastAPI(title="SkillTrace API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

for module in (auth, users, courses, materials, questions, assessments, attempts, dashboard, student, reports):
    app.include_router(module.router, prefix="/api")


@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    """The login page calls this, so the server and database are awake before anyone logs in."""
    started = time.perf_counter()
    db.execute(text("SELECT 1"))
    return {
        "status": "ok",
        "region": os.environ.get("VERCEL_REGION", "local"),
        "database_ms": round((time.perf_counter() - started) * 1000),
    }
