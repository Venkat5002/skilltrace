"""Taking a test and viewing the result."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..analytics import percent, recommendations, topic_scores
from ..database import get_db
from ..grading import GRACE, assessment_questions, close_expired, grade, lock_attempt, save_answers
from ..models import Assessment, Attempt, AttemptAnswer, Course, Role, User, utcnow
from ..schemas import AnswerIn, SubmitIn
from ..security import current_user, visible_courses

router = APIRouter(prefix="/attempts", tags=["attempts"])


def find_attempt(attempt_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Attempt:
    """Students can open only their own attempts. Staff can open those in their courses."""
    query = select(Attempt).join(Assessment, Assessment.id == Attempt.assessment_id).where(
        Attempt.id == attempt_id,
        Assessment.course_id.in_(visible_courses(user).with_only_columns(Course.id)),
    )
    if user.role == Role.student:
        query = query.where(Attempt.student_id == user.id)
    attempt = db.scalar(query)
    if attempt is None:
        raise HTTPException(404, "Test attempt not found")
    return attempt


def find_own_attempt(attempt: Attempt = Depends(find_attempt), user: User = Depends(current_user)) -> Attempt:
    if attempt.student_id != user.id:
        raise HTTPException(403, "Only the student can do this")
    return attempt


@router.get("/{attempt_id}")
def read_attempt(attempt: Attempt = Depends(find_own_attempt), db: Session = Depends(get_db)):
    """The test paper. correct_index and explanation are deliberately left out."""
    close_expired(db)
    db.refresh(attempt)
    assessment = db.get(Assessment, attempt.assessment_id)
    paper = {"id": attempt.id, "title": assessment.title, "course_id": assessment.course_id,
             "submitted": attempt.submitted_at is not None}
    if paper["submitted"]:
        return paper
    answers = db.execute(
        select(AttemptAnswer.question_id, AttemptAnswer.selected_index).where(AttemptAnswer.attempt_id == attempt.id)
    )
    return {
        **paper,
        "instructions": assessment.instructions,
        "passing_percent": assessment.passing_percent,
        # Worked out from the stored end time, so a refresh cannot add time.
        "seconds_left": max(0.0, (attempt.expires_at - utcnow()).total_seconds()),
        "questions": [{"id": q.id, "text": q.text, "options": q.options}
                      for q in assessment_questions(db, assessment.id)],
        "answers": {question: selected for question, selected in answers},
    }


@router.put("/{attempt_id}/answers", status_code=204)
def save_answer(data: AnswerIn, attempt: Attempt = Depends(find_own_attempt), db: Session = Depends(get_db)):
    """Called on every click, so nothing is lost if the browser closes."""
    attempt = lock_attempt(db, attempt.id)
    if attempt.submitted_at is not None:
        raise HTTPException(409, "This test is already submitted")
    if utcnow() > attempt.expires_at + GRACE:
        raise HTTPException(409, "Time is up")
    try:
        save_answers(db, attempt, {data.question_id: data.selected_index})
    except ValueError as error:
        raise HTTPException(400, str(error))
    db.commit()


@router.post("/{attempt_id}/submit")
def submit(data: SubmitIn, attempt: Attempt = Depends(find_own_attempt), db: Session = Depends(get_db)):
    attempt = lock_attempt(db, attempt.id)
    if attempt.submitted_at is not None:
        raise HTTPException(409, "This test is already submitted")
    now = utcnow()
    # After the deadline, answers sent now are ignored and only those saved in time count.
    if now <= attempt.expires_at + GRACE:
        try:
            save_answers(db, attempt, {a.question_id: a.selected_index for a in data.answers})
        except ValueError as error:
            raise HTTPException(400, str(error))
    grade(db, attempt, min(now, attempt.expires_at))
    db.commit()
    return {"submitted": True}


@router.get("/{attempt_id}/result")
def read_result(
    attempt: Attempt = Depends(find_attempt), user: User = Depends(current_user), db: Session = Depends(get_db)
):
    close_expired(db)
    db.refresh(attempt)
    assessment = db.get(Assessment, attempt.assessment_id)
    if attempt.submitted_at is None:
        raise HTTPException(409, "This test is not submitted yet")
    if user.role == Role.student and not assessment.results_released:
        raise HTTPException(403, "Your test is submitted. Your instructor has not released the results yet.")

    chosen = dict(db.execute(
        select(AttemptAnswer.question_id, AttemptAnswer.selected_index).where(AttemptAnswer.attempt_id == attempt.id)
    ).all())
    topics = topic_scores(db, Attempt.id == attempt.id)
    return {
        "title": assessment.title, "course_id": assessment.course_id, "assessment_id": assessment.id,
        "student": db.get(User, attempt.student_id).full_name,
        "correct": attempt.correct_count, "total": attempt.total_questions,
        "percent": percent(attempt.correct_count, attempt.total_questions),
        "passed": attempt.passed, "passing_percent": assessment.passing_percent,
        "submitted_at": attempt.submitted_at,
        "topics": topics,
        "recommendations": recommendations(db, topics),
        "questions": [{
            "id": q.id, "text": q.text, "options": q.options, "topic": q.topic.name,
            "correct_index": q.correct_index, "selected_index": chosen.get(q.id), "explanation": q.explanation,
        } for q in assessment_questions(db, assessment.id)],
    }
