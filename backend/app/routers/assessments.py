"""Creating tests, publishing them, and releasing the results."""
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..analytics import percent, result_rows, summarize, topic_scores
from ..database import get_db
from ..grading import assessment_questions, close_expired
from ..models import (
    Assessment, AssessmentQuestion, AssessmentStatus, Attempt, Course, Enrollment, Question,
    QuestionStatus, Role, User, utcnow,
)
from ..schemas import AssessmentDetail, AssessmentIn, AssessmentOut
from ..security import current_user, get_course, get_taught_course, require_role, visible_courses

router = APIRouter(tags=["assessments"])


def find_assessment(
    assessment_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> Assessment:
    """Load a test from a course this user may see. Students never see drafts."""
    query = select(Assessment).where(
        Assessment.id == assessment_id,
        Assessment.course_id.in_(visible_courses(user).with_only_columns(Course.id)),
    )
    if user.role == Role.student:
        query = query.where(Assessment.status == AssessmentStatus.published)
    assessment = db.scalar(query)
    if assessment is None:
        raise HTTPException(404, "Test not found")
    return assessment


def lock_assessment(db: Session, assessment: Assessment) -> None:
    """Make publish, release and start wait for each other instead of overlapping."""
    db.refresh(assessment, with_for_update=True)


staff_only = Depends(require_role(Role.admin, Role.instructor))
instructor_only = Depends(require_role(Role.instructor))
student_only = require_role(Role.student)


# ---------------------------------------------------------------- list, create, edit

question_count = (
    select(func.count()).where(AssessmentQuestion.assessment_id == Assessment.id).scalar_subquery()
)


def student_tests(db: Session, student: User, *filters) -> list[dict]:
    """Published tests in this student's courses, with how far they are in each one."""
    mine = {t.assessment_id: t for t in db.scalars(select(Attempt).where(Attempt.student_id == student.id))}
    rows = db.execute(
        select(Assessment, Course, question_count).join(Course, Course.id == Assessment.course_id)
        .where(Course.id.in_(visible_courses(student).with_only_columns(Course.id)),
               Assessment.status == AssessmentStatus.published, *filters)
        .order_by(Assessment.id.desc())
    )
    items = []
    for assessment, course, questions in rows:
        attempt = mine.get(assessment.id)
        item = {
            **AssessmentOut.model_validate(assessment).model_dump(), "course_code": course.code,
            "question_count": questions, "attempt_id": attempt.id if attempt else None,
        }
        if attempt is None:
            item["state"] = "closed" if assessment.results_released else "open"
        elif attempt.submitted_at is None:
            item["state"] = "in_progress"
        elif not assessment.results_released:
            item["state"] = "submitted"  # no score is sent until results are released
        else:
            item["state"] = "released"
            item["percent"] = percent(attempt.correct_count, attempt.total_questions)
            item["passed"] = attempt.passed
        items.append(item)
    return items


@router.get("/courses/{course_id}/assessments")
def list_assessments(
    course: Course = Depends(get_course), user: User = Depends(current_user), db: Session = Depends(get_db)
):
    close_expired(db)
    query = select(Assessment, question_count).where(Assessment.course_id == course.id).order_by(Assessment.id.desc())

    if user.role != Role.student:
        attempt_count = select(func.count()).where(Attempt.assessment_id == Assessment.id).scalar_subquery()
        return [
            {**AssessmentOut.model_validate(a).model_dump(), "question_count": q, "attempt_count": n}
            for a, q, n in db.execute(query.add_columns(attempt_count))
        ]

    return student_tests(db, user, Course.id == course.id)


def set_questions(db: Session, assessment: Assessment, question_ids: list[int]) -> None:
    ids = list(dict.fromkeys(question_ids))  # drop repeats, keep the order
    approved = set(db.scalars(select(Question.id).where(
        Question.id.in_(ids), Question.course_id == assessment.course_id,
        Question.status == QuestionStatus.approved,
    )))
    if approved != set(ids):
        raise HTTPException(400, "Only approved questions from this course can be used")
    db.execute(delete(AssessmentQuestion).where(AssessmentQuestion.assessment_id == assessment.id))
    db.add_all(AssessmentQuestion(assessment_id=assessment.id, question_id=q, position=i) for i, q in enumerate(ids))


@router.post("/courses/{course_id}/assessments", response_model=AssessmentOut, status_code=201)
def create_assessment(
    data: AssessmentIn, course: Course = Depends(get_taught_course), db: Session = Depends(get_db)
):
    assessment = Assessment(course_id=course.id, **data.model_dump(exclude={"question_ids"}))
    db.add(assessment)
    db.flush()
    set_questions(db, assessment, data.question_ids)
    db.commit()
    return assessment


@router.get("/assessments/{assessment_id}", response_model=AssessmentDetail, dependencies=[staff_only])
def read_assessment(assessment: Assessment = Depends(find_assessment), db: Session = Depends(get_db)):
    return {
        **AssessmentOut.model_validate(assessment).model_dump(),
        "course": db.get(Course, assessment.course_id),
        "questions": assessment_questions(db, assessment.id),
    }


@router.put("/assessments/{assessment_id}", response_model=AssessmentOut, dependencies=[instructor_only])
def update_assessment(
    data: AssessmentIn, assessment: Assessment = Depends(find_assessment), db: Session = Depends(get_db)
):
    lock_assessment(db, assessment)
    if assessment.status != AssessmentStatus.draft:
        raise HTTPException(409, "A published test cannot be changed")
    for field, value in data.model_dump(exclude={"question_ids"}).items():
        setattr(assessment, field, value)
    set_questions(db, assessment, data.question_ids)
    db.commit()
    return assessment


@router.delete("/assessments/{assessment_id}", status_code=204, dependencies=[instructor_only])
def delete_assessment(assessment: Assessment = Depends(find_assessment), db: Session = Depends(get_db)):
    lock_assessment(db, assessment)
    if db.scalar(select(Attempt.id).where(Attempt.assessment_id == assessment.id).limit(1)):
        raise HTTPException(409, "Students have taken this test, so it cannot be deleted")
    db.execute(delete(Assessment).where(Assessment.id == assessment.id))
    db.commit()


# ---------------------------------------------------------------- publish, release, results

@router.post("/assessments/{assessment_id}/publish", response_model=AssessmentOut, dependencies=[instructor_only])
def publish(assessment: Assessment = Depends(find_assessment), db: Session = Depends(get_db)):
    lock_assessment(db, assessment)
    # Checked again here, because approval may have been withdrawn since the test was made.
    statuses = db.scalars(
        select(Question.status).join(AssessmentQuestion, AssessmentQuestion.question_id == Question.id)
        .where(AssessmentQuestion.assessment_id == assessment.id).with_for_update(of=Question)
    ).all()
    if not statuses:
        raise HTTPException(409, "Add at least one question first")
    if any(s != QuestionStatus.approved for s in statuses):
        raise HTTPException(409, "Every question must be approved before publishing")
    assessment.status = AssessmentStatus.published
    db.commit()
    return assessment


@router.post("/assessments/{assessment_id}/release", response_model=AssessmentOut, dependencies=[instructor_only])
def release_results(assessment: Assessment = Depends(find_assessment), db: Session = Depends(get_db)):
    """Show scores and correct answers. This also closes the test, because the
    answers are now known to the class."""
    close_expired(db)
    lock_assessment(db, assessment)
    attempts = db.scalars(select(Attempt).where(Attempt.assessment_id == assessment.id)).all()
    if not attempts:
        raise HTTPException(409, "Nobody has taken this test yet")
    working = sum(a.submitted_at is None for a in attempts)
    if working:
        raise HTTPException(409, f"{working} student(s) are still taking this test. Release it when they finish.")
    assessment.results_released = True
    db.commit()
    return assessment


@router.get("/assessments/{assessment_id}/results", dependencies=[staff_only])
def results(assessment: Assessment = Depends(find_assessment), db: Session = Depends(get_db)):
    close_expired(db)
    this_test = Assessment.id == assessment.id
    rows = result_rows(db, this_test)
    started = select(Attempt.student_id).where(Attempt.assessment_id == assessment.id)
    not_started = db.scalars(
        select(User.full_name).join(Enrollment, Enrollment.student_id == User.id)
        .where(Enrollment.course_id == assessment.course_id, User.id.not_in(started)).order_by(User.full_name)
    ).all()
    in_progress = db.scalars(
        select(User.full_name).join(Attempt, Attempt.student_id == User.id)
        .where(Attempt.assessment_id == assessment.id, Attempt.submitted_at.is_(None)).order_by(User.full_name)
    ).all()
    return {
        "summary": summarize(rows), "rows": rows, "topics": topic_scores(db, this_test),
        "not_started": not_started, "in_progress": in_progress,
    }


# ---------------------------------------------------------------- starting a test

@router.post("/assessments/{assessment_id}/start")
def start(
    assessment: Assessment = Depends(find_assessment),
    student: User = Depends(student_only),
    db: Session = Depends(get_db),
):
    lock_assessment(db, assessment)
    mine = select(Attempt.id).where(Attempt.assessment_id == assessment.id, Attempt.student_id == student.id)
    attempt_id = db.scalar(mine)
    if attempt_id is None:
        if assessment.results_released:
            raise HTTPException(409, "This test is closed")
        now = utcnow()
        attempt = Attempt(assessment_id=assessment.id, student_id=student.id, started_at=now,
                          expires_at=now + timedelta(minutes=assessment.duration_minutes))
        db.add(attempt)
        try:
            db.commit()
            attempt_id = attempt.id
        except IntegrityError:  # a double click: the other request already started it
            db.rollback()
            attempt_id = db.scalar(mine)
    return {"attempt_id": attempt_id}
