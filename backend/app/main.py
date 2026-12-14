from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import api_router
from app.core.config import settings
from app.database.session import Base, engine


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure upload and vector store directories exist at startup
    _ = settings.upload_path
    _ = settings.vector_store_path
    yield


app = FastAPI(
    title="AI-Based Personalized Learning Management System (AI-LMS)",
    description="Intelligent full-stack LMS powered by FastAPI, MySQL, FAISS RAG, Sentence Transformers, and Google Gemini.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_PREFIX)


@app.get("/", tags=["Health"])
def root():
    return {
        "app": settings.APP_NAME,
        "status": "running",
        "docs": "/docs",
    }


@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "ok"}


@app.post("/api/setup/init-db", tags=["Setup"])
def init_db():
    """Convenience endpoint for local dev to create tables if needed (prefer Alembic in prod)."""
    Base.metadata.create_all(bind=engine)
    return {"message": "Database tables verified/created."}
