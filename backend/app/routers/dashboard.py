"""Figures for the home page of each role. All calculated in analytics.py."""
from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..analytics import average_score, recommendations, result_rows, summarize, topic_scores
from ..database import get_db
from ..grading import close_expired
from ..models import (
    Assessment, AssessmentStatus, Attempt, Course, Enrollment, Question, QuestionStatus, Role, User,
)
from ..security import current_user, require_role, visible_courses

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/student")
def student_dashboard(student: User = Depends(require_role(Role.student)), db: Session = Depends(get_db)):
    close_expired(db)
    my_courses = Course.id.in_(visible_courses(student).with_only_columns(Course.id))
    # Unreleased tests are left out completely, so no score can be guessed early.
    released = (my_courses, Attempt.student_id == student.id, Assessment.results_released.is_(True))
    rows = result_rows(db, *released)
    topics = topic_scores(db, *released)

    submitted = select(Attempt.assessment_id).where(
        Attempt.student_id == student.id, Attempt.submitted_at.is_not(None)
    )
    to_take = db.execute(
        select(Assessment.id, Assessment.title, Assessment.duration_minutes, Course.code)
        .join(Course, Course.id == Assessment.course_id)
        .where(my_courses, Assessment.status == AssessmentStatus.published,
               Assessment.results_released.is_(False), Assessment.id.not_in(submitted))
        .order_by(Assessment.id)
    )
    return {
        "summary": summarize(rows),
        "to_take": [{"id": i, "title": t, "duration_minutes": d, "course_code": c} for i, t, d, c in to_take],
        "topics": topics,
        "recommendations": recommendations(db, topics),
        "results": rows,
    }


@router.get("/staff", dependencies=[Depends(require_role(Role.admin, Role.instructor))])
def staff_dashboard(
    course_id: int | None = None, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    """Instructors see their own courses. The admin sees every course."""
    close_expired(db)
    allowed = visible_courses(user)
    if course_id is not None:
        allowed = allowed.where(Course.id == course_id)
    ids = list(db.scalars(allowed.with_only_columns(Course.id)))
    in_scope = Course.id.in_(ids)

    enrolled = db.execute(
        select(User.id, User.full_name, Course.id, Course.code)
        .join(Enrollment, Enrollment.student_id == User.id).join(Course, Course.id == Enrollment.course_id)
        .where(in_scope).order_by(Course.code, User.full_name)
    ).all()
    rows = result_rows(db, in_scope)

    scores: dict[tuple, list] = {}
    tests: dict[int, list] = {}
    for row in rows:
        scores.setdefault((row["student_id"], row["course_id"]), []).append(row)
        tests.setdefault(row["assessment_id"], []).append(row)
    weak: dict[tuple, list] = {}
    for score in topic_scores(db, in_scope, per_student=True):
        if score["weak"]:
            weak.setdefault((score["student_id"], score["course_id"]), []).append(score["topic"])

    data = {
        "summary": {
            **summarize(rows),
            "courses": len(ids),
            "students": len({student_id for student_id, *_ in enrolled}),
            "to_review": db.scalar(select(func.count()).select_from(Question).where(
                Question.course_id.in_(ids), Question.status == QuestionStatus.draft)),
        },
        "topics": topic_scores(db, in_scope),
        "students": [{
            "id": student_id, "name": name, "course_code": code,
            "tests": len(scores.get((student_id, cid), [])),
            "average": average_score(scores.get((student_id, cid), [])),
            "weak_topics": weak.get((student_id, cid), []),
        } for student_id, name, cid, code in enrolled],
        "tests": [{
            "id": test_id, "title": r[0]["assessment"], "course_code": r[0]["course_code"],
            "results_released": r[0]["results_released"], **summarize(r),
        } for test_id, r in tests.items()],
    }
    if user.role == Role.admin:
        counts = dict(db.execute(
            select(User.role, func.count()).where(User.is_active.is_(True)).group_by(User.role)
        ).all())
        data["people"] = {role.value: counts.get(role, 0) for role in Role}
    return data
