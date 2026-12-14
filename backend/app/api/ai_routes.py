from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.ai.gemini_client import GeminiConfigurationError
from app.ai.quiz_generator import generate_ai_quiz_questions
from app.ai.rag_pipeline import rag_pipeline
from app.core.deps import get_current_user
from app.database.session import get_db
from app.models.ai import ChatMessage, ChatSession
from app.models.course import Course, Document
from app.models.quiz import Question, Quiz
from app.models.user import User
from app.schemas.ai import (
    ChatMessageResponse,
    ChatRequest,
    ChatResponse,
    ChatSessionCreate,
    ChatSessionResponse,
    SummarizeRequest,
    SummarizeResponse,
)
from app.schemas.quiz import AIQuizGenerateRequest, QuestionStudentView, QuizStudentView
from app.services.activity_service import log_activity

router = APIRouter(prefix="/ai", tags=["AI Assistant & Generation"])


@router.post("/chat/sessions", response_model=ChatSessionResponse, status_code=status.HTTP_201_CREATED)
def create_chat_session(
    payload: ChatSessionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.course_id is not None:
        course = db.query(Course).filter(Course.id == payload.course_id).first()
        if not course:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
        default_title = payload.title or f"{course.title} ({payload.mode.upper()})"
    else:
        default_title = payload.title or "General AI Study Session"

    session = ChatSession(
        student_id=current_user.id,
        course_id=payload.course_id,
        mode=payload.mode,
        title=default_title[:200],
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


@router.get("/chat/sessions", response_model=List[ChatSessionResponse])
def list_chat_sessions(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(ChatSession)
        .filter(ChatSession.student_id == current_user.id)
        .order_by(ChatSession.created_at.desc())
        .all()
    )


@router.get("/chat/history/{session_id}", response_model=List[ChatMessageResponse])
def get_chat_history(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session = db.query(ChatSession).filter(ChatSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")
    if session.student_id != current_user.id and current_user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    return (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc())
        .all()
    )


@router.delete("/chat/sessions/{session_id}")
def delete_chat_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session = db.query(ChatSession).filter(ChatSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")
    if session.student_id != current_user.id and current_user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    db.delete(session)
    db.commit()
    return {"message": "Chat session deleted."}


@router.post("/chat", response_model=ChatResponse)
def chat_with_ai(
    payload: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session: ChatSession | None = None
    if payload.session_id is not None:
        session = db.query(ChatSession).filter(ChatSession.id == payload.session_id).first()
        if not session:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")
        if session.student_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
        # Allow switching mode or course on active session if specified
        session.mode = payload.mode
        if payload.course_id is not None:
            session.course_id = payload.course_id
    else:
        snippet_title = payload.message.strip()[:60]
        session = ChatSession(
            student_id=current_user.id,
            course_id=payload.course_id,
            mode=payload.mode,
            title=snippet_title or "Study Chat",
        )
        db.add(session)
        db.commit()
        db.refresh(session)

    course = None
    if session.course_id:
        course = db.query(Course).filter(Course.id == session.course_id).first()

    # Load prior conversation history before appending current prompt
    prior_messages = (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id == session.id)
        .order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc())
        .all()
    )
    history = [{"role": m.role, "message": m.message} for m in prior_messages]

    user_msg = ChatMessage(
        session_id=session.id,
        role="user",
        message=payload.message.strip(),
        sources_json=None,
    )
    db.add(user_msg)
    db.commit()
    db.refresh(user_msg)

    sources = []
    if payload.mode == "rag":
        if not course:
            answer = (
                "Please select a **Course** to ask questions from uploaded PDF materials, "
                "or switch to **General AI Assistance** mode."
            )
        else:
            answer, sources = rag_pipeline.answer_rag_question(
                course_id=course.id,
                course_title=course.title,
                question=payload.message.strip(),
                history=history,
            )
    else:
        try:
            answer = rag_pipeline.answer_general_question(
                question=payload.message.strip(),
                course_title=course.title if course else None,
                history=history,
            )
        except GeminiConfigurationError as exc:
            answer = (
                f"**Gemini API Not Configured:** {exc}\n\n"
                "Once `GEMINI_API_KEY` is added to `backend/.env`, I can answer any concept, "
                "programming, or study-notes question here."
            )
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"AI service error: {exc}",
            )

    assistant_msg = ChatMessage(
        session_id=session.id,
        role="assistant",
        message=answer,
        sources_json=sources if sources else None,
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    return ChatResponse(
        session_id=session.id,
        user_message=ChatMessageResponse.model_validate(user_msg),
        assistant_message=ChatMessageResponse.model_validate(assistant_msg),
        sources=sources,
    )


@router.post("/summarize", response_model=SummarizeResponse)
def summarize_document(
    payload: SummarizeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    course_id = payload.course_id
    title = "Course Materials Summary"

    if payload.document_id is not None:
        doc = db.query(Document).filter(Document.id == payload.document_id).first()
        if not doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
        course_id = doc.course_id
        title = doc.file_name
    elif course_id is not None:
        course = db.query(Course).filter(Course.id == course_id).first()
        if not course:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
        title = course.title
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either document_id or course_id to summarize.",
        )

    try:
        result = rag_pipeline.summarize_material(
            course_id=course_id,
            title=title,
            document_id=payload.document_id,
            focus=payload.focus,
        )
        return SummarizeResponse(**result)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except GeminiConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=f"Summarization failed: {exc}")


@router.post("/generate-quiz", response_model=QuizStudentView, status_code=status.HTTP_201_CREATED)
def generate_quiz(
    payload: AIQuizGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    course = db.query(Course).filter(Course.id == payload.course_id).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    subject = (payload.subject or course.category).strip()
    try:
        generated_questions = generate_ai_quiz_questions(
            course_id=course.id,
            course_title=course.title,
            subject=subject,
            topic=payload.topic.strip(),
            difficulty=payload.difficulty,
            num_questions=payload.num_questions,
        )
    except GeminiConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=f"AI quiz generation failed: {exc}")

    time_limit = payload.time_limit_minutes or max(5, len(generated_questions) * 2)
    quiz = Quiz(
        course_id=course.id,
        topic=payload.topic.strip(),
        title=f"{payload.topic.strip()} ({payload.difficulty} AI Quiz)",
        difficulty=payload.difficulty,
        time_limit_minutes=time_limit,
        is_ai_generated=True,
        created_by=current_user.id,
    )
    db.add(quiz)
    db.flush()

    question_models: List[Question] = []
    for q_data in generated_questions:
        q = Question(quiz_id=quiz.id, **q_data)
        db.add(q)
        question_models.append(q)

    db.commit()
    db.refresh(quiz)
    for q in question_models:
        db.refresh(q)

    log_activity(
        db,
        current_user.id,
        "AI_QUIZ_GENERATED",
        f"Generated {len(question_models)}Q quiz on '{quiz.topic}' ({quiz.difficulty})",
    )

    # Return student-safe view (no correct_answer or explanation exposed before submission)
    return QuizStudentView(
        id=quiz.id,
        course_id=quiz.course_id,
        course_title=course.title,
        topic=quiz.topic,
        title=quiz.title,
        difficulty=quiz.difficulty,
        time_limit_minutes=quiz.time_limit_minutes,
        is_ai_generated=quiz.is_ai_generated,
        created_at=quiz.created_at,
        questions=[QuestionStudentView.model_validate(q) for q in question_models],
    )
