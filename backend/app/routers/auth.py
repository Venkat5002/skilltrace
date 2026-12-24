from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Role, User
from ..schemas import LoginIn, LoginOut, RegisterIn, UserOut
from ..security import create_token, current_user, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=LoginOut)
def login(data: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == data.email.strip().lower()))
    # One message for both cases, so nobody can find out which emails exist.
    if user is None or not verify_password(data.password, user.password_hash):
        raise HTTPException(401, "Wrong email or password")
    if not user.is_active:
        raise HTTPException(403, "This account is deactivated. Contact the admin.")
    return {"token": create_token(user), "user": user}


@router.post("/register", response_model=LoginOut, status_code=201)
def register(data: RegisterIn, db: Session = Depends(get_db)):
    """Create a student account and log in. The role is fixed here, so nobody can
    register as an admin or instructor by editing the request."""
    user = User(full_name=data.full_name, email=data.email, role=Role.student,
                password_hash=hash_password(data.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "An account with this email already exists. Log in instead.")
    return {"token": create_token(user), "user": user}


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user
