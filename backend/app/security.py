"""Passwords, login tokens, and the checks that decide who may do what."""
from datetime import timedelta

import bcrypt
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import Course, Enrollment, Role, User, utcnow

bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    raw = password.encode()
    # bcrypt only supports 72 bytes; no stored password can be longer.
    return len(raw) <= 72 and bcrypt.checkpw(raw, password_hash.encode())


def create_token(user: User) -> str:
    payload = {"sub": str(user.id), "exp": utcnow() + timedelta(hours=settings.token_hours)}
    return jwt.encode(payload, settings.secret_key, algorithm="HS256")


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    """Find the logged-in user from the token sent with the request."""
    error = HTTPException(401, "Please log in again")
    if credentials is None:
        raise error
    try:
        payload = jwt.decode(credentials.credentials, settings.secret_key, algorithms=["HS256"])
        user = db.get(User, int(payload["sub"]))
    except (jwt.InvalidTokenError, KeyError, ValueError):
        raise error
    # The role and active flag come from the database, not the token, so
    # deactivating somebody takes effect immediately.
    if user is None or not user.is_active:
        raise error
    return user


def require_role(*roles: Role):
    """Use as a dependency: Depends(require_role(Role.admin))"""
    def check(user: User = Depends(current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(403, "You do not have permission to do this")
        return user
    return check


def visible_courses(user: User):
    """A query for only the courses this user is allowed to see.

    Every course-related route uses this, so the rule "students can access only
    their enrolled courses" is written in exactly one place.
    """
    query = select(Course)
    if user.role == Role.instructor:
        query = query.where(Course.instructor_id == user.id)
    elif user.role == Role.student:
        query = query.where(
            Course.id.in_(select(Enrollment.course_id).where(Enrollment.student_id == user.id))
        )
    return query


def get_course(course_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Course:
    """Load the course in the URL, if this user may see it."""
    course = db.scalar(visible_courses(user).where(Course.id == course_id))
    if course is None:
        # Same answer for "does not exist" and "not yours", so nothing is revealed.
        raise HTTPException(404, "Course not found")
    return course


def get_taught_course(course: Course = Depends(get_course), user: User = Depends(current_user)) -> Course:
    """Like get_course, but only for the instructor who teaches it."""
    if user.role != Role.instructor:
        raise HTTPException(403, "Only the course instructor can do this")
    return course
