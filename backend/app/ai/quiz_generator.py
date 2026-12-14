from typing import Any, Dict, List, Optional

from app.ai.gemini_client import gemini_client
from app.ai.rag_pipeline import rag_pipeline


VALID_ANSWERS = {"A", "B", "C", "D"}
VALID_DIFFICULTIES = {"Beginner", "Intermediate", "Advanced"}


def generate_ai_quiz_questions(
    course_id: int,
    course_title: str,
    subject: str,
    topic: str,
    difficulty: str,
    num_questions: int,
) -> List[Dict[str, Any]]:
    """
    Generate validated multiple-choice questions using Google Gemini API,
    optionally enriched with retrieved course material from FAISS.
    """
    if difficulty not in VALID_DIFFICULTIES:
        difficulty = "Intermediate"

    # Optionally retrieve course PDF context for the requested topic
    retrieved = rag_pipeline.retrieve(course_id=course_id, query=topic, top_k=4, min_score=0.25)
    context_text = ""
    if retrieved:
        context_text = "\n\nCourse Reference Excerpts:\n" + "\n".join(
            f"- ({c['file_name']}, p.{c['page']}): {c['text']}" for c in retrieved
        )

    system_instruction = (
        "You are an expert educator and assessment designer. "
        "Generate high-quality, unambiguous multiple-choice questions strictly in JSON format. "
        "Return a JSON object with a single key 'questions' containing an array of question objects. "
        "Each object MUST have exact keys: "
        "'question_text', 'option_a', 'option_b', 'option_c', 'option_d', "
        "'correct_answer' (strictly one of 'A', 'B', 'C', 'D'), "
        "'explanation' (clear explanation of why the answer is correct), "
        "and 'difficulty' (strictly 'Beginner', 'Intermediate', or 'Advanced')."
    )

    prompt = (
        f"Generate exactly {num_questions} multiple-choice questions.\n"
        f"Course: {course_title}\n"
        f"Subject: {subject}\n"
        f"Topic: {topic}\n"
        f"Target Difficulty: {difficulty}\n"
        f"{context_text}\n\n"
        "Requirements:\n"
        "1. All four options (option_a, option_b, option_c, option_d) must be distinct and plausible.\n"
        "2. Do not prefix options with 'A.', 'B.', etc.\n"
        "3. Provide accurate, educational explanations.\n"
        "4. Return valid JSON only."
    )

    raw_data = gemini_client.generate_json(
        prompt=prompt,
        system_instruction=system_instruction,
        temperature=0.3,
    )

    questions_raw = raw_data.get("questions") if isinstance(raw_data, dict) else raw_data
    if not isinstance(questions_raw, list) or len(questions_raw) == 0:
        raise ValueError("AI failed to return a valid list of quiz questions.")

    validated: List[Dict[str, Any]] = []
    for item in questions_raw[:num_questions]:
        if not isinstance(item, dict):
            continue
        q_text = str(item.get("question_text", "")).strip()
        opt_a = str(item.get("option_a", "")).strip()
        opt_b = str(item.get("option_b", "")).strip()
        opt_c = str(item.get("option_c", "")).strip()
        opt_d = str(item.get("option_d", "")).strip()
        ans = str(item.get("correct_answer", "")).strip().upper()
        explanation = str(item.get("explanation", "")).strip()
        q_diff = str(item.get("difficulty", difficulty)).strip().title()

        if q_diff not in VALID_DIFFICULTIES:
            q_diff = difficulty
        if not (q_text and opt_a and opt_b and opt_c and opt_d and explanation):
            continue
        if ans not in VALID_ANSWERS:
            continue
        # Ensure all 4 options are distinct
        if len({opt_a.lower(), opt_b.lower(), opt_c.lower(), opt_d.lower()}) < 4:
            continue

        validated.append(
            {
                "question_text": q_text,
                "option_a": opt_a,
                "option_b": opt_b,
                "option_c": opt_c,
                "option_d": opt_d,
                "correct_answer": ans,
                "explanation": explanation,
                "difficulty": q_diff,
            }
        )

    if not validated:
        raise ValueError("None of the AI-generated questions passed validation.")

    return validated
