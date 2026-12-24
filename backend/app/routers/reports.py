"""Filterable results report for admins and instructors, with CSV download."""
import csv
import io
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Response
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..analytics import result_rows, summarize, topic_scores
from ..database import get_db
from ..grading import close_expired
from ..models import Attempt, Course, Role, User
from ..security import require_role, visible_courses

router = APIRouter(prefix="/reports", tags=["reports"])


def as_utc(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def report_filters(
    course_id: int | None = None,
    passed: bool | None = None,
    search: str = "",
    submitted_from: datetime | None = None,
    submitted_before: datetime | None = None,
    user: User = Depends(require_role(Role.admin, Role.instructor)),
) -> list:
    """Shared by the page and the CSV, so both always show the same rows."""
    filters = [Course.id.in_(visible_courses(user).with_only_columns(Course.id))]
    if course_id is not None:
        filters.append(Course.id == course_id)
    if passed is not None:
        filters.append(Attempt.passed.is_(passed))
    if search.strip():
        text = search.strip()
        filters.append(or_(User.full_name.icontains(text, autoescape=True),
                           User.email.icontains(text, autoescape=True)))
    if submitted_from:
        filters.append(Attempt.submitted_at >= as_utc(submitted_from))
    if submitted_before:
        filters.append(Attempt.submitted_at < as_utc(submitted_before))
    return filters


@router.get("/results")
def results(filters: list = Depends(report_filters), db: Session = Depends(get_db)):
    close_expired(db)
    rows = result_rows(db, *filters)
    return {"summary": summarize(rows), "rows": rows, "topics": topic_scores(db, *filters)}


def safe_cell(value: str) -> str:
    """Excel runs cells that start with these characters as formulas."""
    return "'" + value if value.startswith(("=", "+", "-", "@", "\t", "\r")) else value


@router.get("/results.csv")
def results_csv(filters: list = Depends(report_filters), db: Session = Depends(get_db)):
    close_expired(db)
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["Student", "Email", "Course", "Test", "Correct", "Questions", "Percent", "Outcome", "Submitted (UTC)"])
    for r in result_rows(db, *filters):
        writer.writerow([
            safe_cell(r["student"]), safe_cell(r["email"]), safe_cell(r["course_code"]), safe_cell(r["assessment"]),
            r["correct"], r["total"], r["percent"], "Pass" if r["passed"] else "Fail",
            r["submitted_at"].strftime("%Y-%m-%d %H:%M"),
        ])
    # The BOM at the start makes Excel read names in any language correctly.
    return Response("\ufeff" + out.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": 'attachment; filename="results.csv"'})
