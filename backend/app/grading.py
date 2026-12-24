"""Saving answers, grading, and closing tests whose time has run out."""
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Assessment, AssessmentQuestion, Attempt, AttemptAnswer, Question, utcnow

# Allows for network delay when the browser submits exactly at zero.
GRACE = timedelta(seconds=5)


def lock_attempt(db: Session, attempt_id: int) -> Attempt:
    """Load an attempt and lock its row until the next commit.

    If a student submits twice at once, the second request waits here, then sees
    that the attempt is already submitted. So it can never be graded twice.
    """
    return db.scalar(
        select(Attempt).where(Attempt.id == attempt_id)
        .with_for_update().execution_options(populate_existing=True)
    )


def assessment_questions(db: Session, assessment_id: int) -> list[Question]:
    return list(db.scalars(
        select(Question).join(AssessmentQuestion, AssessmentQuestion.question_id == Question.id)
        .where(AssessmentQuestion.assessment_id == assessment_id).order_by(AssessmentQuestion.position)
    ))


def save_answers(db: Session, attempt: Attempt, answers: dict[int, int]) -> None:
    """Store choices without marking them. The attempt must be locked."""
    option_counts = {q.id: len(q.options) for q in assessment_questions(db, attempt.assessment_id)}
    saved = {a.question_id: a for a in db.scalars(select(AttemptAnswer).where(AttemptAnswer.attempt_id == attempt.id))}
    for question_id, selected in answers.items():
        if selected >= option_counts.get(question_id, 0):
            raise ValueError("That answer does not belong to this test")
        if question_id in saved:
            saved[question_id].selected_index = selected
        else:
            db.add(AttemptAnswer(attempt_id=attempt.id, question_id=question_id, selected_index=selected))
    db.flush()


def grade(db: Session, attempt: Attempt, submitted_at) -> None:
    """Mark every question and store the score. Unanswered questions count as wrong."""
    assessment = db.get(Assessment, attempt.assessment_id)
    questions = assessment_questions(db, attempt.assessment_id)
    saved = {a.question_id: a for a in db.scalars(select(AttemptAnswer).where(AttemptAnswer.attempt_id == attempt.id))}
    correct = 0
    for question in questions:
        answer = saved.get(question.id)
        if answer is None:
            answer = AttemptAnswer(attempt_id=attempt.id, question_id=question.id)
            db.add(answer)
        answer.is_correct = answer.selected_index == question.correct_index
        correct += answer.is_correct
    attempt.correct_count = correct
    attempt.total_questions = len(questions)
    # Whole-number comparison, so rounding can never change a pass into a fail.
    attempt.passed = correct * 100 >= assessment.passing_percent * len(questions)
    attempt.submitted_at = submitted_at


def close_expired(db: Session) -> None:
    """Grade tests that ran out of time while the student was away.

    There is no background worker on free hosting, so this runs just before
    results or dashboards are read. The outcome is the same.
    """
    overdue = db.scalars(
        select(Attempt.id).where(Attempt.submitted_at.is_(None), Attempt.expires_at < utcnow() - GRACE)
        .order_by(Attempt.id)
    ).all()
    for attempt_id in overdue:
        attempt = lock_attempt(db, attempt_id)
        if attempt.submitted_at is None:
            grade(db, attempt, attempt.expires_at)
        db.commit()
