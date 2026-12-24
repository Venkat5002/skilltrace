"""Admin only: manage students and instructors."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Role, User
from ..schemas import UserCreate, UserOut, UserUpdate
from ..security import hash_password, require_role

router = APIRouter(prefix="/users", tags=["users"])
admin_only = require_role(Role.admin)


def save(db: Session, user: User) -> User:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Another account already uses this email")
    return user


@router.get("", response_model=list[UserOut], dependencies=[Depends(admin_only)])
def list_users(
    role: Role | None = None,
    active: bool | None = None,
    search: str = "",
    db: Session = Depends(get_db),
):
    query = select(User).order_by(User.full_name, User.id)
    if role:
        query = query.where(User.role == role)
    if active is not None:
        query = query.where(User.is_active == active)
    if search.strip():
        text = search.strip()
        query = query.where(or_(
            User.full_name.icontains(text, autoescape=True),
            User.email.icontains(text, autoescape=True),
        ))
    return db.scalars(query).all()


@router.post("", response_model=UserOut, status_code=201, dependencies=[Depends(admin_only)])
def create_user(data: UserCreate, db: Session = Depends(get_db)):
    user = User(
        full_name=data.full_name,
        email=data.email,
        role=data.role,
        password_hash=hash_password(data.password),
    )
    db.add(user)
    return save(db, user)


@router.patch("/{user_id}", response_model=UserOut)
def update_user(
    user_id: int,
    data: UserUpdate,
    admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
):
    """Accounts are deactivated, not deleted, so past results are never lost."""
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(404, "User not found")
    if user.id == admin.id and data.is_active is False:
        raise HTTPException(400, "You cannot deactivate your own account")

    changes = data.model_dump(exclude_none=True)
    if "password" in changes:
        user.password_hash = hash_password(changes.pop("password"))
    for field, value in changes.items():
        setattr(user, field, value)
    return save(db, user)
