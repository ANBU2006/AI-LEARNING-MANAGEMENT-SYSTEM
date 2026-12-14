# AI-Based Personalized Learning Management System (AI-LMS)

A full-stack intelligent Learning Management System built with **React (Vite + Tailwind CSS)**, **Python FastAPI**, **MySQL**, **FAISS + Sentence Transformers + LangChain** (RAG pipeline), and **Google Gemini API**.

---

## Key Features

- **Role-Based Authentication & Authorization (JWT + bcrypt)**:
  - Student self-registration & login.
  - Teacher registration subject to Administrator approval.
  - Forgot password / reset password workflow, protected routes, and profile management.
- **Course Management & Learning Workspace**:
  - 8 CS & Engineering categories with search, category/difficulty filters, enrollment, lesson completion tracking, and resume-from-last-lesson.
- **AI-Powered RAG Learning Assistant**:
  - Teachers upload course PDFs -> text extracted with **PyPDF** -> chunked with **LangChain** -> embedded with **Sentence Transformers (`all-MiniLM-L6-v2`)** -> indexed in **FAISS**.
  - Supports both **Ask from Uploaded Course Materials (RAG)** with source citations and **General AI Learning Assistance**, plus **AI PDF Summarization** and persistent chat history.
- **AI Quiz Generator & Assessment Engine**:
  - Generate MCQs on demand via **Google Gemini API** by course, subject, topic, difficulty (`Beginner`, `Intermediate`, `Advanced`), and question count.
  - Timed, one-question-at-a-time quiz UI; correct answers and explanations are strictly withheld until submission.
- **Personalized AI Recommendation Engine**:
  - Computes real topic-wise averages, weak topics (`< 65%`), strong topics (`>= 75%`), completion rates, and student interests directly from MySQL—never inventing scores—and generates targeted lesson, quiz, and course recommendations.
- **Performance Analytics (Chart.js)**:
  - Student analytics (Line score trends, Bar topic performance, Doughnut course completion, weekly activity).
  - Teacher course analytics & Admin platform analytics with system activity monitoring.

---

## Project Structure

```text
ai-learning-management-system/
├── frontend/                  # React + Vite + Tailwind CSS + Chart.js
├── backend/                   # FastAPI + SQLAlchemy + Alembic + FAISS + Gemini
│   ├── app/
│   │   ├── ai/                # Gemini client, RAG pipeline, Quiz generator, Recommendations
│   │   ├── api/               # REST endpoints
│   │   ├── core/              # Settings, JWT & bcrypt security, RBAC dependencies
│   │   ├── database/          # SQLAlchemy session & seed script
│   │   ├── models/            # Normalized MySQL ORM models
│   │   ├── schemas/           # Pydantic request/response schemas
│   │   ├── services/          # Activity logging
│   │   └── main.py            # FastAPI entrypoint
│   ├── alembic/               # Database migrations
│   └── uploads/               # Uploaded PDF storage
├── database/
│   └── schema.sql             # Full MySQL DDL schema
└── README.md
```

---

## Local Setup & Installation

### 1. MySQL Database Setup
Create the database in MySQL Workbench or CLI:
```sql
CREATE DATABASE ai_lms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```
Optionally apply `database/schema.sql` directly, or let **Alembic** manage migrations below.

### 2. Backend Setup (FastAPI)
```bash
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS/Linux:
# source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
```

Edit `backend/.env` and configure:
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- `SECRET_KEY` (use a strong random string)
- `GEMINI_API_KEY` (your Google Gemini API key from Google AI Studio)

Run Alembic migrations and seed sample data:
```bash
alembic upgrade head
python -m app.database.seed
```

Start the FastAPI server:
```bash
uvicorn app.main:app --reload --port 8000
```
API docs are available at `http://localhost:8000/docs`.

### 3. Frontend Setup (React + Vite)
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```
Open `http://localhost:5173`.

---

## Sample Test Accounts (Seed Data)

| Role | Email | Password | Status |
|---|---|---|---|
| **Student** | `student@ailms.edu` | `Student@123` | Active |
| **Teacher** | `teacher@ailms.edu` | `Teacher@123` | Active |
| **Pending Teacher** | `pending.teacher@ailms.edu` | `Teacher@123` | Pending Admin Approval |
| **Admin** | `admin@ailms.edu` | `Admin@123` | Active |

---

## Deployment Guide

### Database (Hosted MySQL)
Use Railway, Aiven, DigitalOcean Managed MySQL, or AWS RDS. Set `DATABASE_URL=mysql+pymysql://USER:PASS@HOST:3306/ai_lms` in backend environment variables.

### Backend (Render)
1. Create a Web Service pointing to `backend/`.
2. Build command: `pip install -r requirements.txt`
3. Start command: `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
4. Set environment variables: `DATABASE_URL`, `SECRET_KEY`, `GEMINI_API_KEY`, `CORS_ORIGINS` (your Vercel/Netlify URL).

### Frontend (Vercel or Netlify)
1. Set root directory to `frontend/`.
2. Build command: `npm run build`, output directory: `dist`.
3. Set environment variable: `VITE_API_BASE_URL=https://your-backend-url.onrender.com/api`.
