from collections import defaultdict
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from app.ai.gemini_client import GeminiConfigurationError, gemini_client
from app.models.ai import Recommendation
from app.models.course import Course, Enrollment, Lesson, LessonProgress
from app.models.quiz import Quiz, QuizAttempt
from app.models.user import User


def compute_student_performance(db: Session, student: User) -> Dict[str, Any]:
    """
    Compute real student performance metrics strictly from MySQL records:
    - Topic-wise quiz averages
    - Weak topics (< 65%) and strong topics (>= 75%)
    - Course completion percentages and next uncompleted lessons
    - Student-selected interests
    """
    attempts = (
        db.query(QuizAttempt, Quiz)
        .join(Quiz, QuizAttempt.quiz_id == Quiz.id)
        .filter(QuizAttempt.student_id == student.id)
        .order_by(QuizAttempt.completed_at.desc())
        .all()
    )

    topic_scores: Dict[str, List[float]] = defaultdict(list)
    topic_course_map: Dict[str, int] = {}
    for attempt, quiz in attempts:
        pct = float(attempt.percentage)
        topic_scores[quiz.topic].append(pct)
        topic_course_map[quiz.topic] = quiz.course_id

    topic_averages: List[Dict[str, Any]] = []
    for topic, scores in topic_scores.items():
        avg = round(sum(scores) / len(scores), 1)
        topic_averages.append(
            {
                "topic": topic,
                "average_score": avg,
                "attempts": len(scores),
                "course_id": topic_course_map.get(topic),
            }
        )

    topic_averages.sort(key=lambda x: x["average_score"])
    weak_topics = [t for t in topic_averages if t["average_score"] < 65.0]
    moderate_topics = [t for t in topic_averages if 65.0 <= t["average_score"] < 75.0]
    strong_topics = sorted(
        [t for t in topic_averages if t["average_score"] >= 75.0],
        key=lambda x: x["average_score"],
        reverse=True,
    )

    enrollments = (
        db.query(Enrollment, Course)
        .join(Course, Enrollment.course_id == Course.id)
        .filter(Enrollment.student_id == student.id)
        .all()
    )

    completed_lesson_ids = {
        lp.lesson_id
        for lp in db.query(LessonProgress)
        .filter(LessonProgress.student_id == student.id, LessonProgress.is_completed.is_(True))
        .all()
    }

    course_progress = []
    next_lessons = []
    enrolled_course_ids = set()

    for enrollment, course in enrollments:
        enrolled_course_ids.add(course.id)
        course_lessons = (
            db.query(Lesson)
            .filter(Lesson.course_id == course.id)
            .order_by(Lesson.lesson_order.asc())
            .all()
        )
        next_lesson = next((l for l in course_lessons if l.id not in completed_lesson_ids), None)
        course_progress.append(
            {
                "course_id": course.id,
                "course_title": course.title,
                "category": course.category,
                "completion_percentage": float(enrollment.completion_percentage),
                "status": enrollment.status,
            }
        )
        if next_lesson:
            next_lessons.append(
                {
                    "course_id": course.id,
                    "course_title": course.title,
                    "lesson_id": next_lesson.id,
                    "lesson_title": next_lesson.title,
                    "topic": next_lesson.topic,
                }
            )

    return {
        "topic_averages": topic_averages,
        "weak_topics": weak_topics,
        "moderate_topics": moderate_topics,
        "strong_topics": strong_topics,
        "course_progress": course_progress,
        "next_lessons": next_lessons,
        "enrolled_course_ids": list(enrolled_course_ids),
        "interests": student.interests or [],
        "total_attempts": len(attempts),
    }


def _generate_ai_text_for_recommendation(prompt: str, fallback: str) -> str:
    """Use Gemini to craft personalized advice based strictly on real computed metrics."""
    system_instruction = (
        "You are an academic advisor in an AI Learning Management System. "
        "Write a concise, actionable 1-2 sentence study recommendation using ONLY the exact "
        "scores, topics, lessons, and courses provided in the prompt. "
        "NEVER invent scores, percentages, or topics that were not supplied."
    )
    try:
        return gemini_client.generate_text(
            prompt=prompt,
            system_instruction=system_instruction,
            temperature=0.3,
        )
    except (GeminiConfigurationError, Exception):
        return fallback


def generate_and_save_recommendations(db: Session, student: User) -> List[Recommendation]:
    """
    Analyze real student performance, clear stale unread recommendations,
    and generate fresh rule-based + AI-phrased recommendations stored in MySQL.
    """
    perf = compute_student_performance(db, student)

    # Clear previous recommendations for a clean, up-to-date personalized feed
    db.query(Recommendation).filter(Recommendation.student_id == student.id).delete()

    created_recs: List[Recommendation] = []
    priority_counter = 1

    # 1. Weak topics -> recommend matching lessons and a practice quiz
    for wt in perf["weak_topics"][:3]:
        topic = wt["topic"]
        avg = wt["average_score"]
        course_id = wt.get("course_id")

        matching_lesson: Optional[Lesson] = (
            db.query(Lesson)
            .filter(Lesson.topic.ilike(f"%{topic}%"))
            .order_by(Lesson.lesson_order.asc())
            .first()
        )
        lesson_hint = (
            f"Start by reviewing the lesson '{matching_lesson.title}', then complete a practice quiz."
            if matching_lesson
            else "Review the core concepts for this topic and attempt a Beginner/Intermediate practice quiz."
        )
        fallback = f"Your performance in {topic} is {avg}% and needs improvement. {lesson_hint}"
        ai_text = _generate_ai_text_for_recommendation(
            prompt=(
                f"Student's real average score in topic '{topic}' is {avg}% across {wt['attempts']} attempt(s). "
                f"Recommended lesson: {matching_lesson.title if matching_lesson else 'N/A'}. "
                f"Advise the student clearly."
            ),
            fallback=fallback,
        )
        rec = Recommendation(
            student_id=student.id,
            topic=topic,
            course_id=matching_lesson.course_id if matching_lesson else course_id,
            lesson_id=matching_lesson.id if matching_lesson else None,
            recommendation_text=ai_text,
            recommendation_type="weak_topic",
            priority=priority_counter,
        )
        db.add(rec)
        created_recs.append(rec)
        priority_counter += 1

        # Also add a targeted practice quiz recommendation
        quiz_rec = Recommendation(
            student_id=student.id,
            topic=topic,
            course_id=course_id,
            lesson_id=None,
            recommendation_text=(
                f"Take an AI-generated Beginner/Intermediate practice quiz on {topic} "
                f"to raise your current {avg}% average above 75%."
            ),
            recommendation_type="practice_quiz",
            priority=priority_counter,
        )
        db.add(quiz_rec)
        created_recs.append(quiz_rec)
        priority_counter += 1

    # 2. Next uncompleted lesson in active enrolled courses
    for nl in perf["next_lessons"][:2]:
        fallback = (
            f"Continue '{nl['course_title']}' with your next lesson: "
            f"'{nl['lesson_title']}' ({nl['topic']})."
        )
        ai_text = _generate_ai_text_for_recommendation(
            prompt=(
                f"Student is enrolled in '{nl['course_title']}' and the next uncompleted lesson is "
                f"'{nl['lesson_title']}' covering '{nl['topic']}'. Encourage them to continue."
            ),
            fallback=fallback,
        )
        rec = Recommendation(
            student_id=student.id,
            topic=nl["topic"],
            course_id=nl["course_id"],
            lesson_id=nl["lesson_id"],
            recommendation_text=ai_text,
            recommendation_type="next_lesson",
            priority=priority_counter,
        )
        db.add(rec)
        created_recs.append(rec)
        priority_counter += 1

    # 3. Course suggestions based on interests or unexplored categories
    enrolled_ids = perf["enrolled_course_ids"]
    candidate_query = db.query(Course).filter(Course.is_published.is_(True))
    if enrolled_ids:
        candidate_query = candidate_query.filter(~Course.id.in_(enrolled_ids))
    candidates = candidate_query.all()

    interests = [str(i).lower() for i in perf["interests"]]
    if interests and candidates:
        candidates.sort(
            key=lambda c: any(i in c.category.lower() or i in c.title.lower() for i in interests),
            reverse=True,
        )

    for course in candidates[:2]:
        reason = (
            "matches your selected learning interests"
            if any(i in course.category.lower() or i in course.title.lower() for i in interests)
            else f"expands your skills in {course.category}"
        )
        rec = Recommendation(
            student_id=student.id,
            topic=course.category,
            course_id=course.id,
            lesson_id=None,
            recommendation_text=(
                f"Recommended Course: '{course.title}' ({course.difficulty}) — {reason}."
            ),
            recommendation_type="course_suggestion",
            priority=priority_counter,
        )
        db.add(rec)
        created_recs.append(rec)
        priority_counter += 1

    # 4. Fallback if student has no attempts/enrollments yet
    if not created_recs:
        first_course = db.query(Course).filter(Course.is_published.is_(True)).first()
        rec = Recommendation(
            student_id=student.id,
            topic=first_course.category if first_course else "Getting Started",
            course_id=first_course.id if first_course else None,
            lesson_id=None,
            recommendation_text=(
                "Enroll in a course and complete your first quiz so AI-LMS can analyze your "
                "topic-wise strengths and tailor your adaptive learning path."
            ),
            recommendation_type="course_suggestion",
            priority=1,
        )
        db.add(rec)
        created_recs.append(rec)

    db.commit()
    for r in created_recs:
        db.refresh(r)
    return created_recs
