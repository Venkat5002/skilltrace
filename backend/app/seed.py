"""Fills an empty database with fictional demo data.

  python -m app.seed           adds the data only if the database is empty
  python -m app.seed --reset   DELETES EVERYTHING, then adds fresh demo data
"""
import random
import sys
from datetime import timedelta

from sqlalchemy import select

from . import models  # noqa: F401
from .database import Base, SessionLocal, engine
from .grading import assessment_questions, grade
from .models import (
    Assessment, AssessmentQuestion, AssessmentStatus, Attempt, AttemptAnswer, Course, Enrollment,
    Material, MaterialKind, Question, QuestionSource, QuestionStatus, Role, Topic, User, utcnow,
)
from .security import hash_password
from .seed_questions import DRAFTS, QUESTIONS

# These logins are meant to be public: evaluators need them.
DEMO_PASSWORD = "Demo@1234"

PEOPLE = {
    Role.admin: [("Asha Menon", "admin@demo.com")],
    Role.instructor: [("Kiran Rao", "instructor@demo.com"), ("Leela Thomas", "leela@demo.com")],
    Role.student: [
        ("Arjun Nair", "student@demo.com"), ("Divya Shetty", "divya@demo.com"),
        ("Farhan Ali", "farhan@demo.com"), ("Meera Joshi", "meera@demo.com"),
        ("Nikhil Verma", "nikhil@demo.com"), ("Sana Kapoor", "sana@demo.com"),
    ],
}

# code, title, description, instructor, enrolled students, {topic: (note title, note text)}
COURSES = [
    ("PY101", "Python Programming", "Core Python for beginners, from variables to functions.",
     "instructor@demo.com", ["student", "divya", "farhan", "meera"], {
         "Variables and Types": ("Python's basic types",
            "A variable is a name that refers to a value. Python works out the type from the value, so no "
            "declaration is needed.\n\nCommon types are int (10), float (2.5), str ('hello') and bool (True). "
            "Use type(x) to check a type and int('5') to convert one.\n\nStrings are immutable: a method such as "
            "upper() returns a new string and leaves the original unchanged."),
         "Loops": ("For loops and while loops",
            "A for loop repeats once for each item in a sequence. range(3) produces 0, 1 and 2, so the end value "
            "is not included.\n\nA while loop repeats as long as its condition is true. If nothing inside the loop "
            "changes the condition, it never ends.\n\nbreak leaves the loop immediately. continue skips to the "
            "next repetition."),
         "Functions": ("Writing functions",
            "A function is a named block of code defined with def. Parameters receive the values passed in, and "
            "return sends a value back. A function without a return statement returns None.\n\nVariables created "
            "inside a function are local, so they cannot be used outside it.\n\nA default value makes a parameter "
            "optional: def greet(name='friend')."),
     }),
    ("DB201", "Database Systems", "Relational design, SQL queries and normalization.",
     "instructor@demo.com", ["student", "meera", "nikhil"], {
         "SQL Basics": ("Selecting and filtering rows",
            "SELECT chooses columns, FROM names the table and WHERE filters rows. ORDER BY sorts the result.\n\n"
            "GROUP BY combines rows that share a value, so aggregates such as COUNT and AVG work per group. Use "
            "HAVING, not WHERE, to filter on an aggregate."),
         "Joins": ("Inner and left joins",
            "An INNER JOIN returns only the rows that match in both tables. A LEFT JOIN returns every row from the "
            "left table and fills the right side with NULL when there is no match.\n\nJoins usually compare a "
            "foreign key in one table with the primary key of another."),
         "Normalization": ("First to third normal form",
            "Normalization reduces repeated data.\n\nFirst normal form: every cell holds a single value. Second "
            "normal form: no column depends on only part of a composite key. Third normal form: non-key columns "
            "do not depend on other non-key columns."),
     }),
    ("ML301", "Machine Learning Basics", "Supervised learning, model evaluation and overfitting.",
     "leela@demo.com", ["divya", "farhan", "sana"], {
         "Supervised Learning": ("Regression and classification",
            "Supervised learning trains on examples that already have the right answer, called labels.\n\n"
            "Regression predicts a number, such as a house price. Classification predicts a category, such as "
            "spam or not spam."),
         "Model Evaluation": ("Accuracy, precision and recall",
            "Test a model on data it has not seen.\n\nAccuracy is the share of all predictions that are right. "
            "Precision is the share of predicted positives that are truly positive. Recall is the share of actual "
            "positives the model found. Accuracy misleads when one class is rare."),
     }),
]


# Which questions of each topic a test uses, and who has taken it.
# scores = {student: number of correct answers in each topic, in topic order}
# course, title, minutes, pass %, question numbers, released, days ago, scores
TESTS = [
    ("PY101", "Python Fundamentals", 20, 50, range(0, 4), True, 9,
     {"student": (4, 3, 1), "divya": (4, 4, 3), "farhan": (2, 1, 1), "meera": (3, 4, 4)}),
    ("DB201", "SQL and Table Design", 20, 50, range(0, 4), True, 6,
     {"student": (3, 4, 1), "meera": (4, 3, 3), "nikhil": (3, 1, 2)}),
    ("ML301", "Learning and Evaluation", 15, 60, range(0, 4), True, 4,
     {"divya": (4, 3), "farhan": (3, 1), "sana": (4, 4)}),
    ("ML301", "Evaluation Checkpoint", 10, 50, range(4, 6), False, 1,
     {"divya": (2, 1), "farhan": (1, 0)}),
    ("PY101", "Python Practice Quiz", 10, 50, range(4, 6), False, 0, {}),
    ("DB201", "Database Practice Quiz", 10, 50, range(4, 6), False, 0, {}),
]


def add_question(db, course: Course, topic_id: int, item: tuple, correct: int, source, status) -> Question:
    """The first option listed is correct. Move it so the answer is not always A."""
    text, options, difficulty, explanation = item
    shuffled = options[1:]
    shuffled.insert(correct, options[0])
    question = Question(
        course_id=course.id, topic_id=topic_id, text=text, options=shuffled, correct_index=correct,
        explanation=explanation, difficulty=difficulty, source=source, status=status,
        created_by=course.instructor_id,
        approved_by=course.instructor_id if status == QuestionStatus.approved else None,
    )
    db.add(question)
    return question


def add_questions_and_tests(db, users: dict, courses: dict, topics: dict) -> None:
    bank = {}
    positions = random.Random(2026)  # fixed seed: the demo data is the same every time
    for code, by_topic in QUESTIONS.items():
        for topic, items in by_topic.items():
            for item in items:
                bank.setdefault((code, topic), []).append(add_question(
                    db, courses[code], topics[code, topic], item, positions.randrange(4), QuestionSource.manual, QuestionStatus.approved))
    for i, (code, topic, *item) in enumerate(DRAFTS):
        add_question(db, courses[code], topics[code, topic], tuple(item), i % 4, QuestionSource.ai, QuestionStatus.draft)
    db.flush()

    for code, title, minutes, passing, numbers, released, days_ago, scores in TESTS:
        test = Assessment(
            course_id=courses[code].id, title=title, duration_minutes=minutes, passing_percent=passing,
            instructions="Choose one answer for each question. Your answers are saved as you go.",
            status=AssessmentStatus.published, results_released=released,
        )
        db.add(test)
        db.flush()
        chosen = [bank[code, topic][n] for topic in QUESTIONS[code] for n in numbers]
        db.add_all(AssessmentQuestion(assessment_id=test.id, question_id=q.id, position=i) for i, q in enumerate(chosen))
        db.flush()

        for n, (student, correct_per_topic) in enumerate(scores.items()):
            started = utcnow() - timedelta(days=days_ago, hours=n)
            attempt = Attempt(assessment_id=test.id, student_id=users[f"{student}@demo.com"].id,
                              started_at=started, expires_at=started + timedelta(minutes=minutes))
            db.add(attempt)
            db.flush()
            for i, question in enumerate(assessment_questions(db, test.id)):
                topic_number, place = divmod(i, len(numbers))
                right = place < correct_per_topic[topic_number]
                picked = question.correct_index if right else (question.correct_index + 1 + n % 3) % 4
                db.add(AttemptAnswer(attempt_id=attempt.id, question_id=question.id, selected_index=picked))
            db.flush()
            # Demo attempts are graded by the same code as real ones.
            grade(db, attempt, started + timedelta(minutes=minutes // 2 + n))


def seed(reset: bool = False) -> None:
    if reset:
        Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        if db.scalar(select(User.id).limit(1)):
            print("The database already has data, so nothing was changed.")
            return

        password_hash = hash_password(DEMO_PASSWORD)
        users = {}
        for role, people in PEOPLE.items():
            for name, email in people:
                users[email] = User(full_name=name, email=email, role=role, password_hash=password_hash)
        db.add_all(users.values())
        db.flush()  # gives every user an id
        courses, topic_ids = {}, {}

        for code, title, description, teacher, students, notes in COURSES:
            course = Course(code=code, title=title, description=description, instructor_id=users[teacher].id)
            db.add(course)
            db.flush()
            courses[code] = course
            db.add_all(Enrollment(course_id=course.id, student_id=users[f"{s}@demo.com"].id) for s in students)
            for topic_name, (note_title, note) in notes.items():
                topic = Topic(course_id=course.id, name=topic_name)
                db.add(topic)
                db.flush()
                topic_ids[code, topic_name] = topic.id
                db.add(Material(course_id=course.id, topic_id=topic.id, title=note_title,
                                kind=MaterialKind.text, content_text=note))
        db.flush()
        add_questions_and_tests(db, users, courses, topic_ids)
        db.commit()
        print(f"Demo data added. Password for every account: {DEMO_PASSWORD}")
        for email, user in users.items():
            print(f"  {user.role.value:<11} {email}")


if __name__ == "__main__":
    seed(reset="--reset" in sys.argv)
