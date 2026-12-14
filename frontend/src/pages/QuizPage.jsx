import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Play,
  Sparkles,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { aiAPI, coursesAPI, quizzesAPI } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ErrorBanner, LoadingSpinner } from '../components/UI';
import { DIFFICULTY_LEVELS, formatDate } from '../utils/constants';

export default function QuizPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [courses, setCourses] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState(searchParams.get('courseId') || '');
  const [courseQuizzes, setCourseQuizzes] = useState([]);
  const [history, setHistory] = useState([]);

  // AI Quiz Generator Form
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState('Intermediate');
  const [numQuestions, setNumQuestions] = useState(5);
  const [generating, setGenerating] = useState(false);

  // Active Quiz Attempt State (one question at a time + timer)
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadInitial = async () => {
      setLoading(true);
      try {
        const [cRes, hRes] = await Promise.all([coursesAPI.list(), quizzesAPI.history()]);
        setCourses(cRes.data);
        setHistory(hRes.data);

        const qIdParam = searchParams.get('quizId');
        const cIdParam = searchParams.get('courseId');
        if (cIdParam) {
          setSelectedCourseId(cIdParam);
        } else if (cRes.data.length > 0) {
          setSelectedCourseId(String(cRes.data[0].id));
          setSubject(cRes.data[0].category);
        }

        if (qIdParam) {
          await startQuiz(Number(qIdParam));
        }
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load quizzes.');
      } finally {
        setLoading(false);
      }
    };
    loadInitial();
  }, []);

  useEffect(() => {
    if (!selectedCourseId) return;
    const course = courses.find((c) => String(c.id) === String(selectedCourseId));
    if (course && !subject) setSubject(course.category);
    quizzesAPI
      .byCourse(selectedCourseId)
      .then((res) => setCourseQuizzes(res.data))
      .catch(() => setCourseQuizzes([]));
  }, [selectedCourseId, courses]);

  // Countdown timer when taking a quiz
  useEffect(() => {
    if (!activeQuiz) return;
    const timer = setInterval(() => {
      setElapsedSeconds((e) => e + 1);
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmitQuiz(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [activeQuiz]);

  const startQuiz = async (quizId) => {
    try {
      const { data } = await quizzesAPI.getForAttempt(quizId);
      setActiveQuiz(data);
      setCurrentIdx(0);
      setAnswers({});
      setSecondsLeft((data.time_limit_minutes || 10) * 60);
      setElapsedSeconds(0);
    } catch (err) {
      addToast(err.response?.data?.detail || 'Could not load quiz.', 'error');
    }
  };

  const handleGenerateQuiz = async (e) => {
    e.preventDefault();
    if (!selectedCourseId || !topic.trim()) {
      addToast('Please select a course and enter a topic.', 'error');
      return;
    }
    setGenerating(true);
    try {
      const { data } = await aiAPI.generateQuiz({
        course_id: Number(selectedCourseId),
        subject: subject || undefined,
        topic: topic.trim(),
        difficulty,
        num_questions: Number(numQuestions),
      });
      addToast('AI quiz generated! Starting assessment...', 'success');
      setActiveQuiz(data);
      setCurrentIdx(0);
      setAnswers({});
      setSecondsLeft((data.time_limit_minutes || 10) * 60);
      setElapsedSeconds(0);
    } catch (err) {
      addToast(err.response?.data?.detail || 'AI quiz generation failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitQuiz = async (autoSubmitted = false) => {
    if (!activeQuiz || submittingQuiz) return;
    setSubmittingQuiz(true);
    try {
      const payload = {
        quiz_id: activeQuiz.id,
        time_taken_seconds: elapsedSeconds,
        answers: activeQuiz.questions.map((q) => ({
          question_id: q.id,
          selected_answer: answers[q.id] || null,
        })),
      };
      const { data } = await quizzesAPI.submit(payload);
      addToast(
        autoSubmitted ? 'Time expired! Quiz auto-submitted.' : `Quiz submitted! Score: ${data.percentage}%`,
        'success'
      );
      setActiveQuiz(null);
      navigate(`/quizzes/results/${data.attempt_id}`, { state: { result: data } });
    } catch (err) {
      addToast(err.response?.data?.detail || 'Failed to submit quiz.', 'error');
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const formatTimer = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <DashboardLayout title="AI Quiz Studio">
        <LoadingSpinner size="lg" label="Loading quiz studio..." />
      </DashboardLayout>
    );
  }

  // Active Quiz Taking View (One question at a time, no answers exposed!)
  if (activeQuiz) {
    const questions = activeQuiz.questions || [];
    const currentQ = questions[currentIdx];
    const options = [
      { key: 'A', text: currentQ.option_a },
      { key: 'B', text: currentQ.option_b },
      { key: 'C', text: currentQ.option_c },
      { key: 'D', text: currentQ.option_d },
    ];
    const answeredCount = Object.keys(answers).length;

    return (
      <DashboardLayout title={activeQuiz.title}>
        <div className="max-w-3xl mx-auto space-y-6">
          {/* Header & Timer */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-semibold text-indigo-600">{activeQuiz.topic}</span>
              <h2 className="text-lg font-bold text-slate-900">{activeQuiz.title}</h2>
              <p className="text-xs text-slate-500">
                Question {currentIdx + 1} of {questions.length} • {answeredCount} answered
              </p>
            </div>
            <div
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-sm ${
                secondsLeft < 60
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : 'bg-indigo-50 text-indigo-700'
              }`}
            >
              <Clock className="w-4 h-4" />
              {formatTimer(secondsLeft)}
            </div>
          </div>

          {/* Question Card */}
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
                {currentQ.difficulty}
              </span>
              <span className="text-xs text-slate-400">
                Q{currentIdx + 1}/{questions.length}
              </span>
            </div>

            <h3 className="text-lg font-bold text-slate-900 leading-snug">
              {currentQ.question_text}
            </h3>

            <div className="mt-6 space-y-3">
              {options.map((opt) => {
                const selected = answers[currentQ.id] === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [currentQ.id]: opt.key }))}
                    className={`w-full text-left p-4 rounded-xl border flex items-center gap-3.5 transition ${
                      selected
                        ? 'border-indigo-600 bg-indigo-50/80 ring-2 ring-indigo-500/20'
                        : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                        selected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {opt.key}
                    </span>
                    <span className="text-sm font-medium text-slate-800">{opt.text}</span>
                  </button>
                );
              })}
            </div>

            {/* Navigation Footer */}
            <div className="mt-8 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => i - 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" /> Previous
              </button>

              <div className="flex flex-wrap gap-1.5">
                {questions.map((q, idx) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`w-8 h-8 rounded-lg text-xs font-bold transition ${
                      idx === currentIdx
                        ? 'bg-indigo-600 text-white'
                        : answers[q.id]
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>

              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => i + 1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submittingQuiz}
                  onClick={() => handleSubmitQuiz(false)}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 shadow-sm disabled:opacity-60"
                >
                  {submittingQuiz ? 'Submitting...' : 'Submit Quiz'}
                </button>
              )}
            </div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="AI Quiz Generator & Assessments">
      <div className="space-y-6">
        <ErrorBanner message={error} />

        <div className="grid lg:grid-cols-3 gap-6">
          {/* AI Quiz Generator Card */}
          <div className="lg:col-span-1 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <div className="flex items-center gap-2 text-indigo-600 mb-2">
              <Sparkles className="w-5 h-5" />
              <h3 className="text-base font-bold text-slate-900">Generate AI Quiz</h3>
            </div>
            <p className="text-xs text-slate-500 mb-5">
              Powered by Google Gemini. Optionally grounds questions in uploaded course PDFs.
            </p>

            <form onSubmit={handleGenerateQuiz} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Course</label>
                <select
                  value={selectedCourseId}
                  onChange={(e) => {
                    setSelectedCourseId(e.target.value);
                    const c = courses.find((x) => String(x.id) === e.target.value);
                    if (c) setSubject(c.category);
                  }}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="">Select course...</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. SQL and DBMS"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Topic</label>
                <input
                  type="text"
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. SQL Joins, Python OOP, Binary Trees"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Difficulty
                  </label>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {DIFFICULTY_LEVELS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Questions
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={numQuestions}
                    onChange={(e) => setNumQuestions(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={generating}
                className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition disabled:opacity-60 shadow-sm"
              >
                {generating ? 'Generating with Gemini...' : 'Generate & Start Quiz'}
              </button>
            </form>
          </div>

          {/* Available Course Quizzes & Past Attempts */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-4">
                <BrainCircuit className="w-5 h-5 text-blue-600" />
                Available Quizzes for Selected Course
              </h3>
              {courseQuizzes.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No quizzes yet for this course. Use the AI Quiz Generator to create one!
                </p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                  {courseQuizzes.map((q) => (
                    <div
                      key={q.id}
                      className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-indigo-600">
                            {q.topic}
                          </span>
                          {q.is_ai_generated && (
                            <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 text-[10px] font-bold">
                              AI
                            </span>
                          )}
                        </div>
                        <h4 className="font-bold text-slate-900 text-sm mt-1">{q.title}</h4>
                        <p className="text-xs text-slate-500 mt-1">
                          {q.question_count} Questions • {q.difficulty} • {q.time_limit_minutes}m
                        </p>
                      </div>
                      <button
                        onClick={() => startQuiz(q.id)}
                        className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                      >
                        <Play className="w-3.5 h-3.5" /> Start Quiz
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-4">
                <History className="w-5 h-5 text-indigo-600" />
                Your Quiz Attempt History
              </h3>
              {history.length === 0 ? (
                <p className="text-sm text-slate-500">No quiz attempts recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                        <th className="pb-2.5 font-semibold">Quiz</th>
                        <th className="pb-2.5 font-semibold">Topic</th>
                        <th className="pb-2.5 font-semibold">Score</th>
                        <th className="pb-2.5 font-semibold">Date</th>
                        <th className="pb-2.5 font-semibold text-right">Review</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {history.map((h) => (
                        <tr key={h.attempt_id}>
                          <td className="py-3 font-semibold text-slate-800">{h.quiz_title}</td>
                          <td className="py-3 text-slate-600">{h.topic}</td>
                          <td className="py-3">
                            <span
                              className={`px-2 py-0.5 rounded-lg text-xs font-bold ${
                                h.percentage >= 75
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : h.percentage >= 60
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {h.score}/{h.total_questions} ({h.percentage}%)
                            </span>
                          </td>
                          <td className="py-3 text-xs text-slate-500">{formatDate(h.completed_at)}</td>
                          <td className="py-3 text-right">
                            <Link
                              to={`/quizzes/results/${h.attempt_id}`}
                              className="text-xs font-semibold text-indigo-600 hover:underline"
                            >
                              View Answers
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
