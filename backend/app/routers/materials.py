"""Learning materials: typed notes, uploaded files, or links."""
import io
from pathlib import PurePath
from typing import Annotated
from urllib.parse import quote, urlparse

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pypdf import PdfReader
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from ..config import settings
from ..database import get_db
from ..models import Course, Material, MaterialKind, Topic
from ..schemas import MaterialDetail, MaterialOut, Title
from ..security import get_course, get_taught_course

router = APIRouter(prefix="/courses/{course_id}/materials", tags=["materials"])

FILE_TYPES = {".pdf": "application/pdf", ".txt": "text/plain", ".md": "text/plain"}


def extract_text(name: str, data: bytes) -> str:
    """Pull out the plain text so the AI can write questions from it later."""
    if name.lower().endswith(".pdf"):
        try:
            text = "\n".join(page.extract_text() or "" for page in PdfReader(io.BytesIO(data)).pages)
        except Exception:  # pypdf raises many different errors on damaged files
            raise HTTPException(400, "This PDF could not be read. It may be damaged or password-protected.")
    else:
        text = data.decode("utf-8", errors="replace")
    return text.replace("\x00", "").strip()  # PostgreSQL text cannot hold null characters


def find_material(
    material_id: int, course: Course = Depends(get_course), db: Session = Depends(get_db)
) -> Material:
    # Matching on course_id as well stops anyone reaching another course's
    # material by changing the number in the URL.
    material = db.scalar(select(Material).where(Material.id == material_id, Material.course_id == course.id))
    if material is None:
        raise HTTPException(404, "Material not found")
    return material


@router.get("", response_model=list[MaterialOut])
def list_materials(
    search: str = "",
    topic_id: int | None = None,
    course: Course = Depends(get_course),
    db: Session = Depends(get_db),
):
    query = (
        select(Material).options(joinedload(Material.topic))
        .where(Material.course_id == course.id).order_by(Material.created_at.desc(), Material.id.desc())
    )
    if search.strip():
        query = query.where(Material.title.icontains(search.strip(), autoescape=True))
    if topic_id:
        query = query.where(Material.topic_id == topic_id)
    return db.scalars(query).all()


@router.post("", response_model=MaterialOut, status_code=201)
def add_material(
    title: Annotated[Title, Form()],
    kind: Annotated[MaterialKind, Form()],
    description: Annotated[str, Form(max_length=2000)] = "",
    topic_id: Annotated[int | None, Form()] = None,
    content_text: Annotated[str, Form(max_length=200_000)] = "",
    url: Annotated[str, Form(max_length=1000)] = "",
    file: Annotated[UploadFile | None, File()] = None,
    course: Course = Depends(get_taught_course),
    db: Session = Depends(get_db),
):
    if topic_id is not None:
        topic = db.get(Topic, topic_id)
        if topic is None or topic.course_id != course.id:
            raise HTTPException(400, "Choose a topic from this course")

    material = Material(course_id=course.id, topic_id=topic_id, title=title,
                        description=description.strip(), kind=kind)

    if kind == MaterialKind.text:
        material.content_text = content_text.replace("\x00", "").strip()
        if not material.content_text:
            raise HTTPException(400, "Write some notes first")

    elif kind == MaterialKind.link:
        link = urlparse(url.strip())
        # Only web links: a "javascript:" link could run code in a student's browser.
        if link.scheme not in ("http", "https") or not link.netloc:
            raise HTTPException(400, "Enter a full link starting with http:// or https://")
        material.url = url.strip()

    else:
        name = PurePath((file.filename if file else "") or "").name
        if PurePath(name).suffix.lower() not in FILE_TYPES:
            raise HTTPException(400, "Upload a PDF, TXT or MD file")
        limit = settings.max_upload_mb * 1024 * 1024
        data = file.file.read(limit + 1)
        if len(data) > limit:
            raise HTTPException(413, f"The file must be {settings.max_upload_mb} MB or smaller")
        if not data:
            raise HTTPException(400, "This file is empty")
        material.content_text = extract_text(name, data)
        material.file_name = name[-255:]
        material.file_data = data

    db.add(material)
    db.commit()
    return material


@router.get("/{material_id}", response_model=MaterialDetail)
def read_material(material: Material = Depends(find_material)):
    return material


@router.get("/{material_id}/download")
def download_material(material: Material = Depends(find_material)):
    if material.kind != MaterialKind.file:
        raise HTTPException(404, "This material has no file")
    return Response(
        material.file_data,
        media_type=FILE_TYPES[PurePath(material.file_name).suffix.lower()],
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(material.file_name)}",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete("/{material_id}", status_code=204, dependencies=[Depends(get_taught_course)])
def delete_material(material: Material = Depends(find_material), db: Session = Depends(get_db)):
    db.delete(material)
    db.commit()
