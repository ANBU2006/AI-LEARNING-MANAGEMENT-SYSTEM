from pathlib import Path
from typing import List
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.ai.rag_pipeline import rag_pipeline
from app.core.config import settings
from app.core.deps import get_current_user, require_teacher
from app.database.session import get_db
from app.models.course import Course, Document, Enrollment
from app.models.user import User
from app.schemas.course import DocumentResponse
from app.services.activity_service import log_activity

router = APIRouter(prefix="/documents", tags=["Documents"])

ALLOWED_PDF_TYPES = {"application/pdf", "application/x-pdf", "application/octet-stream"}


@router.post("/upload", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    course_id: int = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_teacher),
):
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    if current_user.role != "admin" and course.teacher_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only upload study materials to your own courses.",
        )

    original_name = Path(file.filename or "document.pdf").name
    if not original_name.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF files (.pdf) are allowed.",
        )
    if file.content_type and file.content_type not in ALLOWED_PDF_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file content type. Only PDF documents are accepted.",
        )

    content = await file.read()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if len(content) == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded PDF is empty.")
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    # Validate PDF magic header
    if not content.startswith(b"%PDF"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid PDF signature. Please upload a valid PDF file.",
        )

    safe_filename = f"{uuid.uuid4().hex}_{original_name}"
    course_upload_dir = settings.upload_path / f"course_{course_id}"
    course_upload_dir.mkdir(parents=True, exist_ok=True)
    saved_path = course_upload_dir / safe_filename
    saved_path.write_bytes(content)

    doc = Document(
        course_id=course_id,
        teacher_id=current_user.id,
        file_name=original_name,
        file_path=str(saved_path),
        file_size=len(content),
        processing_status="processing",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    # Process PDF synchronously into FAISS so RAG is immediately ready
    try:
        chunk_count = rag_pipeline.ingest_pdf(
            course_id=course_id,
            document_id=doc.id,
            file_name=original_name,
            file_path=saved_path,
        )
        doc.processing_status = "completed"
        doc.chunk_count = chunk_count
        doc.error_message = None
    except Exception as exc:
        doc.processing_status = "failed"
        doc.error_message = str(exc)

    db.commit()
    db.refresh(doc)
    log_activity(
        db,
        current_user.id,
        "DOCUMENT_UPLOADED",
        f"Uploaded '{original_name}' to course '{course.title}' ({doc.processing_status})",
    )
    return doc


@router.get("/course/{course_id}", response_model=List[DocumentResponse])
def list_course_documents(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    return (
        db.query(Document)
        .filter(Document.course_id == course_id)
        .order_by(Document.upload_date.desc())
        .all()
    )


@router.get("/{doc_id}/status", response_model=DocumentResponse)
def get_document_status(
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    return doc


@router.get("/{doc_id}/download")
def download_document(
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    course = db.query(Course).filter(Course.id == doc.course_id).first()
    if current_user.role == "student":
        enrolled = (
            db.query(Enrollment)
            .filter(Enrollment.student_id == current_user.id, Enrollment.course_id == doc.course_id)
            .first()
        )
        if not enrolled:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Enroll in the course to download its PDF materials.",
            )
    elif current_user.role == "teacher" and course and course.teacher_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    file_path = Path(doc.file_path)
    if not file_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored file not found.")

    return FileResponse(path=file_path, media_type="application/pdf", filename=doc.file_name)


@router.delete("/{doc_id}")
def delete_document(
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_teacher),
):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    course = db.query(Course).filter(Course.id == doc.course_id).first()
    if current_user.role != "admin" and course and course.teacher_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    rag_pipeline.remove_document(course_id=doc.course_id, document_id=doc.id)
    file_path = Path(doc.file_path)
    if file_path.exists():
        file_path.unlink()

    db.delete(doc)
    db.commit()
    return {"message": f"Document '{doc.file_name}' deleted."}
