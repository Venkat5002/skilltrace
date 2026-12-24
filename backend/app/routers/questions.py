"""The question bank: written by hand or by AI, then approved by the instructor."""
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from ..ai import AIError, generate_questions
from ..config import settings
from ..database import get_db
from ..models import (
    Assessment, AssessmentQuestion, AssessmentStatus, Course, Difficulty, Material, Question,
    QuestionSource, QuestionStatus, Topic, User, utcnow,
)
from ..schemas import GenerateIn, QuestionIn, QuestionOut, QuestionStatusIn
from ..security import current_user, get_taught_course

# Every route here depends on get_taught_course, so students and other
# instructors can never see questions or their answers.
router = APIRouter(prefix="/courses/{course_id}/questions", tags=["questions"])


def get_topic(db: Session, topic_id: int, course: Course) -> Topic:
    topic = db.get(Topic, topic_id)
    if topic is None or topic.course_id != course.id:
        raise HTTPException(400, "Choose a topic from this course")
    return topic


def find_question(
    question_id: int, course: Course = Depends(get_taught_course), db: Session = Depends(get_db)
) -> Question:
    question = db.scalar(
        select(Question).where(Question.id == question_id, Question.course_id == course.id).with_for_update()
    )
    if question is None:
        raise HTTPException(404, "Question not found")
    return question


def refuse_if_published(db: Session, question: Question) -> None:
    """Changing a question students have already seen would make their scores wrong."""
    used = db.scalar(
        select(Assessment.title).join(AssessmentQuestion, AssessmentQuestion.assessment_id == Assessment.id)
        .where(AssessmentQuestion.question_id == question.id, Assessment.status == AssessmentStatus.published)
        .limit(1)
    )
    if used:
        raise HTTPException(409, f'This question is in the published test "{used}", so it cannot be changed')


@router.get("", response_model=list[QuestionOut])
def list_questions(
    status: QuestionStatus | None = None,
    difficulty: Difficulty | None = None,
    topic_id: int | None = None,
    search: str = "",
    course: Course = Depends(get_taught_course),
    db: Session = Depends(get_db),
):
    query = (
        select(Question).options(joinedload(Question.topic))
        .where(Question.course_id == course.id).order_by(Question.id.desc())
    )
    if status:
        query = query.where(Question.status == status)
    if difficulty:
        query = query.where(Question.difficulty == difficulty)
    if topic_id:
        query = query.where(Question.topic_id == topic_id)
    if search.strip():
        query = query.where(Question.text.icontains(search.strip(), autoescape=True))
    return db.scalars(query).all()


@router.post("", response_model=QuestionOut, status_code=201)
def create_question(
    data: QuestionIn,
    course: Course = Depends(get_taught_course),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    get_topic(db, data.topic_id, course)
    # The instructor wrote this one, so it needs no separate approval.
    question = Question(**data.model_dump(), course_id=course.id, created_by=user.id, approved_by=user.id,
                        source=QuestionSource.manual, status=QuestionStatus.approved)
    db.add(question)
    db.commit()
    return question


@router.post("/generate", response_model=list[QuestionOut], status_code=201)
def generate(
    data: GenerateIn,
    course: Course = Depends(get_taught_course),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    topic = get_topic(db, data.topic_id, course)

    today = db.scalar(select(func.count()).select_from(Question).where(
        Question.created_by == user.id, Question.source == QuestionSource.ai,
        Question.created_at > utcnow() - timedelta(days=1),
    ))
    if today + data.count > settings.ai_questions_per_day:
        raise HTTPException(429, "You have reached today's limit for AI questions")

    source = ""
    if data.material_id is not None:
        material = db.get(Material, data.material_id)
        if material is None or material.course_id != course.id:
            raise HTTPException(400, "Choose a material from this course")
        source = material.content_text
        if not source:
            raise HTTPException(400, "This material has no text the AI can read. Choose notes or a text-based PDF.")

    existing = db.scalars(
        select(Question.text).where(Question.topic_id == topic.id).order_by(Question.id.desc()).limit(20)
    ).all()
    db.commit()  # give the database connection back while waiting for the AI

    try:
        drafts = generate_questions(course.title, topic.name, data.difficulty.value, data.count, source, existing)
    except AIError as error:
        raise HTTPException(503, str(error))

    questions = [
        Question(**draft.model_dump(), topic_id=topic.id, difficulty=data.difficulty, course_id=course.id,
                 created_by=user.id, source=QuestionSource.ai, status=QuestionStatus.draft)
        for draft in drafts
    ]
    db.add_all(questions)
    db.commit()
    return questions


@router.put("/{question_id}", response_model=QuestionOut)
def edit_question(
    data: QuestionIn,
    question: Question = Depends(find_question),
    course: Course = Depends(get_taught_course),
    db: Session = Depends(get_db),
):
    refuse_if_published(db, question)
    question.topic = get_topic(db, data.topic_id, course)
    for field, value in data.model_dump().items():
        setattr(question, field, value)
    db.commit()
    return question


@router.post("/{question_id}/status", response_model=QuestionOut)
def set_status(
    data: QuestionStatusIn,
    question: Question = Depends(find_question),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    refuse_if_published(db, question)
    question.status = data.status
    question.approved_by = user.id if data.status == QuestionStatus.approved else None
    db.commit()
    return question


@router.delete("/{question_id}", status_code=204)
def delete_question(question: Question = Depends(find_question), db: Session = Depends(get_db)):
    if db.scalar(select(AssessmentQuestion.question_id).where(AssessmentQuestion.question_id == question.id).limit(1)):
        raise HTTPException(409, "This question is used in a test. Remove it from the test first.")
    db.delete(question)
    db.commit()
