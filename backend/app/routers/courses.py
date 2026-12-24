"""Courses, the students enrolled in them, and their topics."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..models import Assessment, Attempt, Course, Enrollment, Material, Question, Role, Topic, User
from ..schemas import CourseIn, CourseListItem, CourseOut, EnrollIn, PersonOut, TopicIn, TopicOut
from ..security import current_user, get_course, get_taught_course, require_role, visible_courses

router = APIRouter(prefix="/courses", tags=["courses"])
admin_only = Depends(require_role(Role.admin))


# ---------------------------------------------------------------- courses

@router.get("", response_model=list[CourseListItem])
def list_courses(search: str = "", user: User = Depends(current_user), db: Session = Depends(get_db)):
    query = visible_courses(user).options(joinedload(Course.instructor)).order_by(Course.code)
    if search.strip():
        text = search.strip()
        query = query.where(or_(
            Course.title.icontains(text, autoescape=True),
            Course.code.icontains(text, autoescape=True),
        ))
    # Count students and materials inside the same query, not once per course.
    students = select(func.count()).where(Enrollment.course_id == Course.id).scalar_subquery()
    materials = select(func.count()).where(Material.course_id == Course.id).scalar_subquery()
    rows = db.execute(query.add_columns(students, materials)).all()
    return [
        {**CourseOut.model_validate(course).model_dump(), "student_count": s, "material_count": m}
        for course, s, m in rows
    ]


def apply_and_save(db: Session, course: Course, data: CourseIn) -> Course:
    if data.instructor_id is not None and data.instructor_id != course.instructor_id:
        teacher = db.get(User, data.instructor_id)
        if teacher is None or teacher.role != Role.instructor or not teacher.is_active:
            raise HTTPException(400, "Choose an active instructor")
    for field, value in data.model_dump().items():
        setattr(course, field, value)
    db.add(course)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Another course already uses this code")
    db.refresh(course)
    return course


@router.post("", response_model=CourseOut, status_code=201, dependencies=[admin_only])
def create_course(data: CourseIn, db: Session = Depends(get_db)):
    return apply_and_save(db, Course(), data)


@router.get("/{course_id}", response_model=CourseOut)
def read_course(course: Course = Depends(get_course)):
    return course


@router.put("/{course_id}", response_model=CourseOut, dependencies=[admin_only])
def update_course(data: CourseIn, course: Course = Depends(get_course), db: Session = Depends(get_db)):
    return apply_and_save(db, course, data)


@router.delete("/{course_id}", status_code=204, dependencies=[admin_only])
def delete_course(course: Course = Depends(get_course), db: Session = Depends(get_db)):
    has_attempts = db.scalar(
        select(Attempt.id).join(Assessment, Assessment.id == Attempt.assessment_id)
        .where(Assessment.course_id == course.id).limit(1)
    )
    if has_attempts:
        raise HTTPException(409, "Students have taken tests in this course, so it cannot be deleted")
    # Remove in this order because assessments refer to questions, and questions to topics.
    for table in (Assessment, Question, Material, Enrollment, Topic):
        db.execute(delete(table).where(table.course_id == course.id))
    db.execute(delete(Course).where(Course.id == course.id))
    db.commit()


# ---------------------------------------------------------------- enrolled students

@router.get("/{course_id}/students", response_model=list[PersonOut],
            dependencies=[Depends(require_role(Role.admin, Role.instructor))])
def list_students(course: Course = Depends(get_course), db: Session = Depends(get_db)):
    return db.scalars(
        select(User).join(Enrollment, Enrollment.student_id == User.id)
        .where(Enrollment.course_id == course.id).order_by(User.full_name, User.id)
    ).all()


@router.post("/{course_id}/students", status_code=204, dependencies=[admin_only])
def enroll_students(data: EnrollIn, course: Course = Depends(get_course), db: Session = Depends(get_db)):
    wanted = set(data.student_ids)
    valid = set(db.scalars(select(User.id).where(
        User.id.in_(wanted), User.role == Role.student, User.is_active.is_(True)
    )))
    if valid != wanted:
        raise HTTPException(400, "Only active students can be enrolled")
    already = set(db.scalars(select(Enrollment.student_id).where(Enrollment.course_id == course.id)))
    db.add_all(Enrollment(course_id=course.id, student_id=s) for s in wanted - already)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "The student list just changed. Refresh and try again.")


@router.delete("/{course_id}/students/{student_id}", status_code=204, dependencies=[admin_only])
def remove_student(student_id: int, course: Course = Depends(get_course), db: Session = Depends(get_db)):
    db.execute(delete(Enrollment).where(
        Enrollment.course_id == course.id, Enrollment.student_id == student_id
    ))
    db.commit()


# ---------------------------------------------------------------- topics

@router.get("/{course_id}/topics", response_model=list[TopicOut])
def list_topics(course: Course = Depends(get_course)):
    return course.topics


@router.post("/{course_id}/topics", response_model=TopicOut, status_code=201)
def create_topic(data: TopicIn, course: Course = Depends(get_taught_course), db: Session = Depends(get_db)):
    topic = Topic(course_id=course.id, name=data.name)
    db.add(topic)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "This course already has that topic")
    return topic


@router.delete("/{course_id}/topics/{topic_id}", status_code=204)
def delete_topic(topic_id: int, course: Course = Depends(get_taught_course), db: Session = Depends(get_db)):
    if db.scalar(select(Question.id).where(Question.topic_id == topic_id).limit(1)):
        raise HTTPException(409, "This topic has questions, so it cannot be deleted")
    db.execute(delete(Topic).where(Topic.id == topic_id, Topic.course_id == course.id))
    db.commit()
