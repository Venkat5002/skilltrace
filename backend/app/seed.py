"""Adds the fictional demo data.

  python -m app.seed           adds whatever demo data is missing, and changes nothing else
  python -m app.seed --reset   DELETES EVERYTHING, then adds fresh demo data
"""
import random
import sys
from collections import Counter
from datetime import timedelta

from sqlalchemy import select

from . import models  # noqa: F401
from .database import Base, SessionLocal, engine
from .grading import assessment_questions, grade
from .models import (
    Assessment, AssessmentQuestion, AssessmentStatus, Attempt, AttemptAnswer, Course, Enrollment,
    Material, MaterialKind, Question, QuestionSource, QuestionStatus, Topic, User, utcnow,
)
from .security import hash_password
from .seed_data import COURSES, LINKS, PEOPLE, REVISION, TESTS
from .seed_questions import DRAFTS, QUESTIONS

# These logins are meant to be public: evaluators need them.
DEMO_PASSWORD = "Demo@1234"


def find_or_add(db, table, match: dict, **values):
    """Return (row, True if it was just added). Rows that exist are left alone."""
    row = db.scalar(select(table).filter_by(**match))
    if row is not None:
        return row, False
    row = table(**match, **values)
    db.add(row)
    db.flush()
    return row, True


def add_question(db, course: Course, topic_id: int, item: tuple, correct: int, source, status) -> Question:
    """The first option listed is correct. Move it so the answer is not always A."""
    text, options, difficulty, explanation = item
    shuffled = options[1:]
    shuffled.insert(correct, options[0])
    return find_or_add(
        db, Question, {"course_id": course.id, "text": text},
        topic_id=topic_id, options=shuffled, correct_index=correct, explanation=explanation,
        difficulty=difficulty, source=source, status=status, created_by=course.instructor_id,
        approved_by=course.instructor_id if status == QuestionStatus.approved else None,
    )[0]


def add_attempt(db, test: Assessment, student: User, right_per_topic: dict, started, wrong_step: int) -> None:
    """A finished test. It is graded by the same code as a real one."""
    attempt = Attempt(assessment_id=test.id, student_id=student.id, started_at=started,
                      expires_at=started + timedelta(minutes=test.duration_minutes))
    db.add(attempt)
    db.flush()
    seen = Counter()
    for question in assessment_questions(db, test.id):
        right = seen[question.topic_id] < right_per_topic[question.topic_id]
        seen[question.topic_id] += 1
        picked = question.correct_index if right else (question.correct_index + 1 + wrong_step % 3) % 4
        db.add(AttemptAnswer(attempt_id=attempt.id, question_id=question.id, selected_index=picked))
    db.flush()
    grade(db, attempt, started + timedelta(minutes=test.duration_minutes // 2 + wrong_step % 5))


def add_demo_data(db) -> None:
    password_hash = None
    people, new_people = {}, set()
    for role, group in PEOPLE.items():
        for name, email in group:
            person = db.scalar(select(User).filter_by(email=email))
            if person is None:
                password_hash = password_hash or hash_password(DEMO_PASSWORD)
                person = User(full_name=name, email=email, role=role, password_hash=password_hash)
                db.add(person)
                new_people.add(email)
            people[email] = person
    db.flush()  # gives every new person an id

    courses, topics = {}, {}
    for code, title, description, teacher, students, notes in COURSES:
        course, new_course = find_or_add(db, Course, {"code": code}, title=title, description=description,
                                         instructor_id=people[teacher].id)
        courses[code] = course
        for name in students:
            email = f"{name}@demo.com"
            # Never undo an enrolment that the admin has removed.
            if new_course or email in new_people:
                find_or_add(db, Enrollment, {"course_id": course.id, "student_id": people[email].id})
        for topic_name, (note_title, note) in notes.items():
            topic, _ = find_or_add(db, Topic, {"course_id": course.id, "name": topic_name})
            topics[code, topic_name] = topic.id
            for name, text in ((note_title, note), (f"Quick revision: {topic_name}", REVISION[topic_name])):
                find_or_add(db, Material, {"course_id": course.id, "title": name},
                            topic_id=topic.id, kind=MaterialKind.text, content_text=text)
        link_title, url = LINKS[code]
        find_or_add(db, Material, {"course_id": course.id, "title": link_title}, kind=MaterialKind.link, url=url,
                    description="Official guide for further reading")

    bank = {}
    positions = random.Random(2026)  # fixed seed: the demo data is the same every time
    for code, by_topic in QUESTIONS.items():
        for topic, items in by_topic.items():
            bank[code, topic] = [
                add_question(db, courses[code], topics[code, topic], item, positions.randrange(4),
                             QuestionSource.manual, QuestionStatus.approved) for item in items
            ]
    for i, (code, topic, *item) in enumerate(DRAFTS):
        add_question(db, courses[code], topics[code, topic], tuple(item), i % 4, QuestionSource.ai, QuestionStatus.draft)

    for code, title, minutes, passing, numbers, released, days_ago, scores in TESTS:
        test, new_test = find_or_add(
            db, Assessment, {"course_id": courses[code].id, "title": title},
            duration_minutes=minutes, passing_percent=passing, status=AssessmentStatus.published,
            instructions="Choose one answer for each question. Your answers are saved as you go.",
            results_released=released,
        )
        if new_test:
            chosen = [bank[code, topic][n] for topic in QUESTIONS[code] for n in numbers]
            db.add_all(AssessmentQuestion(assessment_id=test.id, question_id=q.id, position=i)
                       for i, q in enumerate(chosen))
            db.flush()
        for n, (name, right) in enumerate(scores.items()):
            email = f"{name}@demo.com"
            if new_test or email in new_people:
                right_per_topic = {topics[code, topic]: r for topic, r in zip(QUESTIONS[code], right)}
                add_attempt(db, test, people[email], right_per_topic, utcnow() - timedelta(days=days_ago, hours=n), n)


def already_complete(db) -> bool:
    """A quick check, because this runs every time the site is deployed."""
    emails = {email for group in PEOPLE.values() for _, email in group}
    codes = {course[0] for course in COURSES}
    return (emails <= set(db.scalars(select(User.email).where(User.email.in_(emails))))
            and codes <= set(db.scalars(select(Course.code).where(Course.code.in_(codes)))))


def seed(reset: bool = False) -> None:
    if reset:
        Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        if not already_complete(db):
            add_demo_data(db)
        db.commit()  # one commit, so a problem half-way leaves the database as it was
    print(f"Demo data is ready. Password for every account: {DEMO_PASSWORD}")
    print("  admin@demo.com, instructor@demo.com, student@demo.com")


if __name__ == "__main__":
    seed(reset="--reset" in sys.argv)
