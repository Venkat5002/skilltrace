"""Every statistic in the app is calculated here, from stored answers and attempts."""
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from .models import Assessment, Attempt, AttemptAnswer, Course, Material, Question, Topic, User

WEAK_BELOW = 50  # percent


def percent(correct: int, total: int) -> float:
    return round(100 * correct / total, 1) if total else 0.0


def average_score(rows: list[dict]) -> float | None:
    """Uses the exact counts, because averaging rounded percentages drifts."""
    if not rows:
        return None
    return round(sum(100 * r["correct"] / r["total"] for r in rows) / len(rows), 1)


def topic_scores(db: Session, *filters, per_student: bool = False) -> list[dict]:
    """Correct and total answers for each topic, counted by the database."""
    columns = [Course.id, Course.code, Topic.id, Topic.name]
    if per_student:
        columns.append(Attempt.student_id)
    query = (
        select(*columns, func.sum(case((AttemptAnswer.is_correct.is_(True), 1), else_=0)), func.count())
        .select_from(AttemptAnswer)
        .join(Attempt, Attempt.id == AttemptAnswer.attempt_id)
        .join(Assessment, Assessment.id == Attempt.assessment_id)
        .join(Course, Course.id == Assessment.course_id)
        .join(Question, Question.id == AttemptAnswer.question_id)
        .join(Topic, Topic.id == Question.topic_id)
        .join(User, User.id == Attempt.student_id)
        .where(Attempt.submitted_at.is_not(None), *filters)
        .group_by(*columns).order_by(Course.code, Topic.id)
    )
    scores = []
    for row in db.execute(query):
        course_id, course_code, topic_id, topic, *student, correct, total = row
        score = percent(correct, total)
        scores.append({
            "course_id": course_id, "course_code": course_code, "topic_id": topic_id, "topic": topic,
            "correct": correct, "total": total, "percent": score,
            # Compare the exact counts, not the rounded percentage.
            "weak": correct * 100 < WEAK_BELOW * total,
            **({"student_id": student[0]} if per_student else {}),
        })
    return scores


def recommendations(db: Session, scores: list[dict]) -> list[dict]:
    """For each topic below 50%, suggest what to study. Weakest topic first."""
    weak = sorted((s for s in scores if s["weak"]), key=lambda s: s["percent"])
    materials = db.scalars(
        select(Material).where(Material.topic_id.in_([s["topic_id"] for s in weak])).order_by(Material.id)
    ).all()
    result = []
    for score in weak:
        related = [{"id": m.id, "title": m.title, "kind": m.kind.value}
                   for m in materials if m.topic_id == score["topic_id"]]
        missed = score["total"] - score["correct"]
        reason = f"You missed {missed} of {score['total']} questions on {score['topic']}."
        if not related:
            advice = "There is no material for this topic yet, so ask your instructor what to read."
        elif score["percent"] < 25:
            advice = "Start from the beginning with this material, then try to explain each idea in your own words."
        else:
            advice = "Review this material, then go back over the questions you missed."
        result.append({**score, "reason": reason, "advice": advice, "materials": related})
    return result


def result_rows(db: Session, *filters) -> list[dict]:
    """One row for each finished test, newest first."""
    query = (
        select(Attempt, User, Assessment, Course)
        .join(User, User.id == Attempt.student_id)
        .join(Assessment, Assessment.id == Attempt.assessment_id)
        .join(Course, Course.id == Assessment.course_id)
        .where(Attempt.submitted_at.is_not(None), *filters)
        .order_by(Attempt.submitted_at.desc(), Attempt.id.desc())
    )
    return [{
        "attempt_id": attempt.id,
        "student_id": student.id, "student": student.full_name, "email": student.email,
        "course_id": course.id, "course_code": course.code,
        "assessment_id": assessment.id, "assessment": assessment.title,
        "results_released": assessment.results_released,
        "correct": attempt.correct_count, "total": attempt.total_questions,
        "percent": percent(attempt.correct_count, attempt.total_questions),
        "passed": attempt.passed, "submitted_at": attempt.submitted_at,
    } for attempt, student, assessment, course in db.execute(query)]


def summarize(rows: list[dict]) -> dict:
    return {
        "tests": len(rows),
        "average": average_score(rows),
        "pass_rate": percent(sum(r["passed"] for r in rows), len(rows)) if rows else None,
    }
