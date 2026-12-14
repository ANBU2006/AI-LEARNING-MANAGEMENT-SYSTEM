from datetime import date, datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.database.session import SessionLocal, engine
from app.models import (
    ActivityLog,
    Base,
    Course,
    Enrollment,
    LearningGoal,
    Lesson,
    LessonProgress,
    Question,
    Quiz,
    QuizAnswer,
    QuizAttempt,
    User,
)
from app.ai.recommendation_engine import generate_and_save_recommendations


def seed_database(db: Session) -> None:
    if db.query(User).first() is not None:
        print("Database already contains data. Skipping seed.")
        return

    now = datetime.now(timezone.utc).replace(tzinfo=None)

    # 1. Sample Users
    admin = User(
        name="Dr. Elena Vance",
        email="admin@ailms.edu",
        password_hash=hash_password("Admin@123"),
        role="admin",
        account_status="active",
        bio="Platform Administrator & Academic Director.",
    )
    teacher1 = User(
        name="Prof. Marcus Chen",
        email="teacher@ailms.edu",
        password_hash=hash_password("Teacher@123"),
        role="teacher",
        account_status="active",
        bio="Senior Computer Science Instructor specializing in Python, Databases, and AI.",
    )
    teacher2 = User(
        name="Dr. Priya Nair",
        email="priya.teacher@ailms.edu",
        password_hash=hash_password("Teacher@123"),
        role="teacher",
        account_status="active",
        bio="Full-Stack Web & Algorithms Educator.",
    )
    pending_teacher = User(
        name="Prof. Jordan Blake",
        email="pending.teacher@ailms.edu",
        password_hash=hash_password("Teacher@123"),
        role="teacher",
        account_status="pending",
        bio="Machine Learning Researcher awaiting admin verification.",
    )
    student1 = User(
        name="Alex Rivera",
        email="student@ailms.edu",
        password_hash=hash_password("Student@123"),
        role="student",
        account_status="active",
        bio="Computer Science undergrad focusing on Backend Engineering and AI.",
        interests=["Python Programming", "SQL and DBMS", "Artificial Intelligence"],
    )
    student2 = User(
        name="Maya Patel",
        email="maya@ailms.edu",
        password_hash=hash_password("Student@123"),
        role="student",
        account_status="active",
        bio="Aspiring Data Scientist.",
        interests=["Machine Learning", "Data Structures and Algorithms"],
    )

    db.add_all([admin, teacher1, teacher2, pending_teacher, student1, student2])
    db.flush()

    # 2. Courses across all 8 required categories
    courses_data = [
        {
            "title": "Python Programming Mastery & OOP",
            "description": "Master Python from fundamentals to object-oriented design, decorators, generators, and real-world problem solving.",
            "category": "Python Programming",
            "difficulty": "Beginner",
            "duration": "6 weeks",
            "thumbnail": "https://images.unsplash.com/photo-1526379095098-d400fd0bf935?auto=format&fit=crop&w=800&q=80",
            "teacher_id": teacher1.id,
        },
        {
            "title": "SQL, Relational DBMS & Query Optimization",
            "description": "Learn relational database modeling, normalization, complex SQL Joins, subqueries, indexing, and transaction management.",
            "category": "SQL and DBMS",
            "difficulty": "Intermediate",
            "duration": "5 weeks",
            "thumbnail": "https://images.unsplash.com/photo-1544383835-bda2bc66a55d?auto=format&fit=crop&w=800&q=80",
            "teacher_id": teacher1.id,
        },
        {
            "title": "Artificial Intelligence & RAG Systems",
            "description": "Explore search algorithms, knowledge representation, LLMs, vector embeddings, and Retrieval-Augmented Generation.",
            "category": "Artificial Intelligence",
            "difficulty": "Advanced",
            "duration": "8 weeks",
            "thumbnail": "https://images.unsplash.com/photo-1677442136019-21780ecad995?auto=format&fit=crop&w=800&q=80",
            "teacher_id": teacher1.id,
        },
        {
            "title": "Data Structures & Algorithms in Depth",
            "description": "Build strong problem-solving foundations with arrays, trees, graphs, dynamic programming, and complexity analysis.",
            "category": "Data Structures and Algorithms",
            "difficulty": "Intermediate",
            "duration": "8 weeks",
            "thumbnail": "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?auto=format&fit=crop&w=800&q=80",
            "teacher_id": teacher2.id,
        },
        {
            "title": "Modern Full-Stack Web Development",
            "description": "Build responsive web applications with React, Tailwind CSS, REST APIs, and modern authentication flows.",
            "category": "Web Development",
            "difficulty": "Beginner",
            "duration": "6 weeks",
            "thumbnail": "https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=800&q=80",
            "teacher_id": teacher2.id,
        },
        {
            "title": "Java Enterprise & Object-Oriented Architecture",
            "description": "Deep dive into Java syntax, collections, multithreading, JVM internals, and clean OOP patterns.",
            "category": "Java Programming",
            "difficulty": "Intermediate",
            "duration": "7 weeks",
            "thumbnail": "https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=800&q=80",
            "teacher_id": teacher2.id,
        },
        {
            "title": "Applied Machine Learning with Python",
            "description": "Supervised and unsupervised learning, feature engineering, model evaluation, and Scikit-Learn pipelines.",
            "category": "Machine Learning",
            "difficulty": "Intermediate",
            "duration": "7 weeks",
            "thumbnail": "https://images.unsplash.com/photo-1555949963-aa79dcee981c?auto=format&fit=crop&w=800&q=80",
            "teacher_id": teacher1.id,
        },
        {
            "title": "Computer Networks & Cloud Protocols",
            "description": "Understand OSI & TCP/IP models, HTTP/HTTPS, DNS, routing, sockets, and network security essentials.",
            "category": "Computer Networks",
            "difficulty": "Beginner",
            "duration": "4 weeks",
            "thumbnail": "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=800&q=80",
            "teacher_id": teacher2.id,
        },
    ]

    courses = [Course(**cd) for cd in courses_data]
    db.add_all(courses)
    db.flush()

    python_course, sql_course, ai_course, dsa_course, web_course, java_course, ml_course, net_course = courses

    # 3. Lessons
    lessons_data = [
        # Python
        Lesson(
            course_id=python_course.id,
            title="Python Basics: Variables, Types & Control Flow",
            topic="Python Basics",
            content="## Python Basics\n\nPython uses dynamic typing and clean indentation to structure code blocks.\n\n### Key Concepts\n- Variables & Primitive Types (`int`, `float`, `str`, `bool`)\n- Lists, Tuples, Sets, and Dictionaries\n- Conditional statements (`if / elif / else`) and loops (`for`, `while`)\n\n```python\nscores = [90, 75, 85]\navg = sum(scores) / len(scores)\nprint(f'Average: {avg:.1f}%')\n```",
            lesson_order=1,
            duration_minutes=20,
        ),
        Lesson(
            course_id=python_course.id,
            title="Functions, Modules & Error Handling",
            topic="Python Basics",
            content="## Functions & Exceptions\n\nModular code relies on reusable functions, type hints, and `try/except` blocks to handle edge cases gracefully.",
            lesson_order=2,
            duration_minutes=25,
        ),
        Lesson(
            course_id=python_course.id,
            title="Object-Oriented Programming (Classes & Inheritance)",
            topic="OOP",
            content="## Object-Oriented Programming\n\nOOP organizes code around objects encapsulating state and behavior.\n\n### Four Pillars\n1. Encapsulation\n2. Abstraction\n3. Inheritance\n4. Polymorphism\n\n```python\nclass Course:\n    def __init__(self, title):\n        self.title = title\n```",
            lesson_order=3,
            duration_minutes=30,
        ),
        # SQL & DBMS
        Lesson(
            course_id=sql_course.id,
            title="Relational Modeling & DBMS Architecture",
            topic="DBMS",
            content="## Relational DBMS Fundamentals\n\nLearn primary keys, foreign keys, ACID transactions, and 1NF/2NF/3NF normalization to prevent update anomalies.",
            lesson_order=1,
            duration_minutes=25,
        ),
        Lesson(
            course_id=sql_course.id,
            title="Mastering INNER JOIN and LEFT JOIN",
            topic="SQL Joins",
            content="## SQL Joins Explained\n\nJoins combine rows from two or more tables based on a related column.\n\n- **INNER JOIN**: Returns only rows with matching keys in both tables.\n- **LEFT JOIN**: Returns all rows from the left table and matched rows from the right table (NULL when unmatched).\n\n```sql\nSELECT s.name, c.title\nFROM students s\nINNER JOIN enrollments e ON s.id = e.student_id\nINNER JOIN courses c ON e.course_id = c.id;\n```",
            lesson_order=2,
            duration_minutes=30,
        ),
        Lesson(
            course_id=sql_course.id,
            title="RIGHT JOIN, FULL OUTER JOIN & Self Joins",
            topic="SQL Joins",
            content="## Advanced SQL Joins\n\nUnderstand when to apply RIGHT JOIN, simulate FULL OUTER JOIN in MySQL via `UNION`, and write hierarchical self joins.",
            lesson_order=3,
            duration_minutes=25,
        ),
        # AI Course
        Lesson(
            course_id=ai_course.id,
            title="Foundations of Generative AI & Prompt Engineering",
            topic="Generative AI",
            content="## Generative AI & LLMs\n\nExplore transformer architectures, context windows, temperature tuning, and structured JSON prompting.",
            lesson_order=1,
            duration_minutes=25,
        ),
        Lesson(
            course_id=ai_course.id,
            title="Vector Embeddings & FAISS Similarity Search",
            topic="RAG Pipelines",
            content="## Retrieval-Augmented Generation (RAG)\n\nRAG pairs semantic vector retrieval (SentenceTransformers + FAISS) with an LLM so responses stay grounded in verified documents.",
            lesson_order=2,
            duration_minutes=35,
        ),
        # DSA
        Lesson(
            course_id=dsa_course.id,
            title="Big-O Complexity & Arrays",
            topic="Algorithm Analysis",
            content="## Time & Space Complexity\n\nEvaluate algorithms using Big-O notation: O(1), O(log n), O(n), O(n log n), and O(n^2).",
            lesson_order=1,
            duration_minutes=20,
        ),
        # Web Dev
        Lesson(
            course_id=web_course.id,
            title="React Components, State & Hooks",
            topic="React Fundamentals",
            content="## React Fundamentals\n\nBuild declarative UIs with functional components, `useState`, `useEffect`, and custom hooks.",
            lesson_order=1,
            duration_minutes=30,
        ),
    ]
    db.add_all(lessons_data)
    db.flush()

    py_l1, py_l2, py_l3, sql_l1, sql_l2, sql_l3, ai_l1, ai_l2, dsa_l1, web_l1 = lessons_data

    # 4. Sample Quizzes & Questions
    quiz_py = Quiz(
        course_id=python_course.id,
        topic="Python Basics",
        title="Python Basics Diagnostic Quiz",
        difficulty="Beginner",
        time_limit_minutes=10,
        is_ai_generated=False,
        created_by=teacher1.id,
    )
    quiz_oop = Quiz(
        course_id=python_course.id,
        topic="OOP",
        title="Object-Oriented Python Quiz",
        difficulty="Intermediate",
        time_limit_minutes=10,
        is_ai_generated=False,
        created_by=teacher1.id,
    )
    quiz_joins = Quiz(
        course_id=sql_course.id,
        topic="SQL Joins",
        title="SQL Joins Practice Quiz",
        difficulty="Intermediate",
        time_limit_minutes=12,
        is_ai_generated=False,
        created_by=teacher1.id,
    )
    quiz_dbms = Quiz(
        course_id=sql_course.id,
        topic="DBMS",
        title="DBMS & Normalization Quiz",
        difficulty="Beginner",
        time_limit_minutes=10,
        is_ai_generated=False,
        created_by=teacher1.id,
    )
    db.add_all([quiz_py, quiz_oop, quiz_joins, quiz_dbms])
    db.flush()

    q_py = [
        Question(
            quiz_id=quiz_py.id,
            question_text="Which Python data structure stores unique, unordered elements?",
            option_a="List",
            option_b="Tuple",
            option_c="Set",
            option_d="Dictionary",
            correct_answer="C",
            explanation="A Python set stores unique elements with no guaranteed ordering.",
            difficulty="Beginner",
        ),
        Question(
            quiz_id=quiz_py.id,
            question_text="What is the output of len({'a': 1, 'b': 2}) in Python?",
            option_a="1",
            option_b="2",
            option_c="4",
            option_d="TypeError",
            correct_answer="B",
            explanation="len() on a dictionary returns the number of key-value pairs, which is 2.",
            difficulty="Beginner",
        ),
    ]
    q_oop = [
        Question(
            quiz_id=quiz_oop.id,
            question_text="Which method initializes a newly created Python class instance?",
            option_a="__start__",
            option_b="__init__",
            option_c="__create__",
            option_d="__main__",
            correct_answer="B",
            explanation="__init__ is the constructor initializer invoked automatically after object creation.",
            difficulty="Intermediate",
        ),
        Question(
            quiz_id=quiz_oop.id,
            question_text="What does super() allow a subclass to do?",
            option_a="Delete the parent class",
            option_b="Call methods from the parent class",
            option_c="Make attributes global",
            option_d="Bypass inheritance",
            correct_answer="B",
            explanation="super() returns a proxy object that delegates method calls to a parent or sibling class.",
            difficulty="Intermediate",
        ),
    ]
    q_joins = [
        Question(
            quiz_id=quiz_joins.id,
            question_text="Which SQL JOIN returns all rows from the left table and matched rows from the right table?",
            option_a="INNER JOIN",
            option_b="LEFT JOIN",
            option_c="CROSS JOIN",
            option_d="NATURAL JOIN",
            correct_answer="B",
            explanation="LEFT JOIN preserves every row from the left table and fills unmatched right columns with NULL.",
            difficulty="Intermediate",
        ),
        Question(
            quiz_id=quiz_joins.id,
            question_text="What happens when an INNER JOIN finds no matching row in the second table?",
            option_a="It fills columns with NULL",
            option_b="It raises a SQL error",
            option_c="The row is excluded from the result",
            option_d="It duplicates the left row",
            correct_answer="C",
            explanation="INNER JOIN only outputs rows where the join condition evaluates to true in both tables.",
            difficulty="Intermediate",
        ),
        Question(
            quiz_id=quiz_joins.id,
            question_text="Which clause specifies the join condition between two tables?",
            option_a="GROUP BY",
            option_b="ON",
            option_c="HAVING",
            option_d="ORDER BY",
            correct_answer="B",
            explanation="The ON clause defines the matching condition used to join tables.",
            difficulty="Beginner",
        ),
        Question(
            quiz_id=quiz_joins.id,
            question_text="How can you simulate a FULL OUTER JOIN in MySQL?",
            option_a="Use INNER JOIN twice",
            option_b="Combine LEFT JOIN and RIGHT JOIN with UNION",
            option_c="Use CROSS JOIN with WHERE",
            option_d="Use SELF JOIN",
            correct_answer="B",
            explanation="MySQL does not natively support FULL OUTER JOIN, so LEFT JOIN UNION RIGHT JOIN is used.",
            difficulty="Intermediate",
        ),
        Question(
            quiz_id=quiz_joins.id,
            question_text="Joining a table to itself is known as a:",
            option_a="Cartesian Join",
            option_b="Self Join",
            option_c="Outer Union",
            option_d="Equi-Filter",
            correct_answer="B",
            explanation="A Self Join joins a table to itself using table aliases.",
            difficulty="Beginner",
        ),
    ]
    q_dbms = [
        Question(
            quiz_id=quiz_dbms.id,
            question_text="What does the 'A' in ACID database transactions stand for?",
            option_a="Availability",
            option_b="Atomicity",
            option_c="Authentication",
            option_d="Aggregation",
            correct_answer="B",
            explanation="Atomicity guarantees a transaction is treated as a single all-or-nothing unit.",
            difficulty="Beginner",
        ),
        Question(
            quiz_id=quiz_dbms.id,
            question_text="Which normal form eliminates transitive dependencies of non-key attributes?",
            option_a="1NF",
            option_b="2NF",
            option_c="3NF",
            option_d="UNF",
            correct_answer="C",
            explanation="Third Normal Form (3NF) removes transitive dependencies on the primary key.",
            difficulty="Intermediate",
        ),
    ]
    db.add_all(q_py + q_oop + q_joins + q_dbms)
    db.flush()

    # 5. Student Enrollments & Lesson Progress
    db.add_all(
        [
            Enrollment(
                student_id=student1.id,
                course_id=python_course.id,
                completion_percentage=66.67,
                status="active",
                last_accessed_at=now - timedelta(hours=3),
            ),
            Enrollment(
                student_id=student1.id,
                course_id=sql_course.id,
                completion_percentage=33.33,
                status="active",
                last_accessed_at=now - timedelta(days=1),
            ),
            Enrollment(
                student_id=student1.id,
                course_id=web_course.id,
                completion_percentage=100.00,
                status="completed",
                last_accessed_at=now - timedelta(days=2),
            ),
            Enrollment(
                student_id=student2.id,
                course_id=dsa_course.id,
                completion_percentage=100.00,
                status="completed",
                last_accessed_at=now - timedelta(days=1),
            ),
        ]
    )

    db.add_all(
        [
            LessonProgress(student_id=student1.id, lesson_id=py_l1.id, is_completed=True, completed_at=now - timedelta(days=4)),
            LessonProgress(student_id=student1.id, lesson_id=py_l2.id, is_completed=True, completed_at=now - timedelta(days=2)),
            LessonProgress(student_id=student1.id, lesson_id=sql_l1.id, is_completed=True, completed_at=now - timedelta(days=1)),
            LessonProgress(student_id=student1.id, lesson_id=web_l1.id, is_completed=True, completed_at=now - timedelta(days=2)),
            LessonProgress(student_id=student2.id, lesson_id=dsa_l1.id, is_completed=True, completed_at=now - timedelta(days=1)),
        ]
    )

    # 6. Realistic Quiz Attempts for Alex Rivera (student1)
    # Python Basics: 100% (2/2), OOP: 50% (1/2) -> wait let's give 90%/75%/40%/85%-like profile
    attempt1 = QuizAttempt(
        student_id=student1.id,
        quiz_id=quiz_py.id,
        score=2,
        total_questions=2,
        percentage=100.0,
        time_taken_seconds=145,
        completed_at=now - timedelta(days=5),
    )
    attempt2 = QuizAttempt(
        student_id=student1.id,
        quiz_id=quiz_dbms.id,
        score=2,
        total_questions=2,
        percentage=100.0,
        time_taken_seconds=160,
        completed_at=now - timedelta(days=3),
    )
    attempt3 = QuizAttempt(
        student_id=student1.id,
        quiz_id=quiz_oop.id,
        score=1,
        total_questions=2,
        percentage=50.0,
        time_taken_seconds=210,
        completed_at=now - timedelta(days=2),
    )
    attempt4 = QuizAttempt(
        student_id=student1.id,
        quiz_id=quiz_joins.id,
        score=2,
        total_questions=5,
        percentage=40.0,
        time_taken_seconds=340,
        completed_at=now - timedelta(days=1),
    )
    db.add_all([attempt1, attempt2, attempt3, attempt4])
    db.flush()

    # Record sample QuizAnswer rows
    for q in q_py:
        db.add(QuizAnswer(attempt_id=attempt1.id, question_id=q.id, selected_answer=q.correct_answer, is_correct=True))
    for q in q_dbms:
        db.add(QuizAnswer(attempt_id=attempt2.id, question_id=q.id, selected_answer=q.correct_answer, is_correct=True))
    db.add(QuizAnswer(attempt_id=attempt3.id, question_id=q_oop[0].id, selected_answer=q_oop[0].correct_answer, is_correct=True))
    db.add(QuizAnswer(attempt_id=attempt3.id, question_id=q_oop[1].id, selected_answer="A", is_correct=False))
    for idx, q in enumerate(q_joins):
        correct = idx < 2
        db.add(
            QuizAnswer(
                attempt_id=attempt4.id,
                question_id=q.id,
                selected_answer=q.correct_answer if correct else "A",
                is_correct=correct,
            )
        )

    # 7. Learning Goals
    db.add_all(
        [
            LearningGoal(
                student_id=student1.id,
                title="Complete 'Mastering INNER JOIN and LEFT JOIN' lesson",
                target_date=date.today() + timedelta(days=2),
                is_completed=False,
            ),
            LearningGoal(
                student_id=student1.id,
                title="Score 80%+ on SQL Joins Practice Quiz",
                target_date=date.today() + timedelta(days=5),
                is_completed=False,
            ),
            LearningGoal(
                student_id=student1.id,
                title="Finish Python OOP lesson",
                target_date=date.today() + timedelta(days=1),
                is_completed=False,
            ),
        ]
    )

    # 8. Activity Logs
    db.add_all(
        [
            ActivityLog(user_id=admin.id, action="SYSTEM_SEEDED", details="Initial sample dataset created", created_at=now - timedelta(days=5)),
            ActivityLog(user_id=teacher1.id, action="COURSE_CREATED", details="Published Python, SQL, AI, and ML courses", created_at=now - timedelta(days=5)),
            ActivityLog(user_id=student1.id, action="COURSE_ENROLLED", details="Enrolled in SQL, Relational DBMS & Query Optimization", created_at=now - timedelta(days=3)),
            ActivityLog(user_id=student1.id, action="QUIZ_SUBMITTED", details="Submitted SQL Joins Practice Quiz (40%)", created_at=now - timedelta(days=1)),
            ActivityLog(user_id=pending_teacher.id, action="USER_REGISTERED", details="Teacher awaiting admin approval", created_at=now - timedelta(hours=6)),
        ]
    )

    db.commit()

    # Generate initial personalized recommendations from real seeded metrics
    generate_and_save_recommendations(db, student1)
    print("Seed data inserted successfully.")


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
