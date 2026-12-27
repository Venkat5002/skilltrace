"""The shape of data coming in and going out of the API."""
from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field, StringConstraints, model_validator

from .models import AssessmentStatus, Difficulty, MaterialKind, QuestionSource, QuestionStatus, Role


def short_enough_for_bcrypt(value: str) -> str:
    if len(value.encode()) > 72:
        raise ValueError("Password is too long")
    return value


Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=160)]
Code = Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, min_length=2, max_length=20)]
Email = Annotated[EmailStr, AfterValidator(str.lower)]
Password = Annotated[str, Field(min_length=8), AfterValidator(short_enough_for_bcrypt)]


class Output(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class LoginIn(BaseModel):
    email: str
    password: str


class RegisterIn(BaseModel):
    """There is no role here on purpose. Everyone who registers becomes a student."""
    full_name: Name
    email: Email
    password: Password


class PersonOut(Output):
    id: int
    full_name: str
    email: str


class UserOut(PersonOut):
    role: Role
    is_active: bool
    created_at: datetime


class LoginOut(BaseModel):
    token: str
    user: UserOut


class UserCreate(BaseModel):
    full_name: Name
    email: Email
    password: Password
    role: Role


class UserUpdate(BaseModel):
    full_name: Name | None = None
    email: Email | None = None
    password: Password | None = None
    is_active: bool | None = None


class CourseIn(BaseModel):
    code: Code
    title: Title
    description: str = Field("", max_length=5000)
    instructor_id: int | None = None


class CourseOut(Output):
    id: int
    code: str
    title: str
    description: str
    instructor: PersonOut | None


class CourseListItem(CourseOut):
    student_count: int
    material_count: int


class EnrollIn(BaseModel):
    student_ids: list[int] = Field(min_length=1, max_length=500)


class TopicIn(BaseModel):
    name: Name


class TopicOut(Output):
    id: int
    name: str


class MaterialOut(Output):
    id: int
    title: str
    description: str
    kind: MaterialKind
    url: str | None
    file_name: str | None
    topic: TopicOut | None
    created_at: datetime


class CourseLabel(Output):
    id: int
    code: str
    title: str


class MyMaterialOut(MaterialOut):
    course: CourseLabel


class MaterialDetail(MaterialOut):
    content_text: str


# ---------------------------------------------------------------- questions

OptionText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class QuestionBody(BaseModel):
    """The rules every question must follow, whether typed by a person or written by AI."""
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=2000)]
    options: list[OptionText] = Field(min_length=2, max_length=6)
    correct_index: int = Field(ge=0)
    explanation: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""

    @model_validator(mode="after")
    def options_make_sense(self):
        if self.correct_index >= len(self.options):
            raise ValueError("Choose which option is correct")
        if len(set(self.options)) != len(self.options):
            raise ValueError("Two options are the same")
        return self


class QuestionIn(QuestionBody):
    topic_id: int
    difficulty: Difficulty


class QuestionOut(Output):
    id: int
    text: str
    options: list[str]
    correct_index: int
    explanation: str
    difficulty: Difficulty
    source: QuestionSource
    status: QuestionStatus
    topic: TopicOut


class QuestionStatusIn(BaseModel):
    status: QuestionStatus


class GenerateIn(BaseModel):
    topic_id: int
    difficulty: Difficulty
    count: int = Field(5, ge=1, le=10)
    material_id: int | None = None


# ---------------------------------------------------------------- assessments

class AssessmentIn(BaseModel):
    title: Title
    instructions: str = Field("", max_length=2000)
    duration_minutes: int = Field(ge=1, le=300)
    passing_percent: int = Field(ge=0, le=100)
    question_ids: list[int] = Field(min_length=1, max_length=100)


class AssessmentOut(Output):
    id: int
    course_id: int
    title: str
    instructions: str
    duration_minutes: int
    passing_percent: int
    status: AssessmentStatus
    results_released: bool


class AssessmentDetail(AssessmentOut):
    course: CourseOut
    questions: list[QuestionOut]


class AnswerIn(BaseModel):
    question_id: int
    selected_index: int = Field(ge=0)


class SubmitIn(BaseModel):
    answers: list[AnswerIn] = Field([], max_length=100)
