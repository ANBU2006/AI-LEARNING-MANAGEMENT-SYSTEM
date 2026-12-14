from fastapi import APIRouter

from app.api import (
    admin,
    ai_routes,
    analytics,
    auth,
    courses,
    documents,
    enrollments,
    goals,
    lessons,
    quizzes,
    recommendations,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(courses.router)
api_router.include_router(enrollments.router)
api_router.include_router(lessons.router)
api_router.include_router(documents.router)
api_router.include_router(ai_routes.router)
api_router.include_router(quizzes.router)
api_router.include_router(recommendations.router)
api_router.include_router(analytics.router)
api_router.include_router(admin.router)
api_router.include_router(goals.router)
