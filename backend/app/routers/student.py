"""The student's own pages: all their materials and all their tests, across every course.

Search and filters on these pages run in the browser, so one request is enough.
"""
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..grading import close_expired
from ..models import Course, Material, Role, User
from ..schemas import MaterialOut, MyMaterialOut
from ..security import require_role, visible_courses
from .assessments import student_tests

router = APIRouter(prefix="/my", tags=["student"])
student_only = require_role(Role.student)


@router.get("/materials", response_model=list[MyMaterialOut])
def my_materials(student: User = Depends(student_only), db: Session = Depends(get_db)):
    rows = db.execute(
        select(Material, Course).join(Course, Course.id == Material.course_id)
        .options(joinedload(Material.topic))
        .where(Course.id.in_(visible_courses(student).with_only_columns(Course.id)))
        .order_by(Course.code, Material.created_at.desc(), Material.id.desc())
    )
    return [{**MaterialOut.model_validate(material).model_dump(), "course": course} for material, course in rows]


@router.get("/tests")
def my_tests(student: User = Depends(student_only), db: Session = Depends(get_db)):
    close_expired(db)
    return student_tests(db, student)
