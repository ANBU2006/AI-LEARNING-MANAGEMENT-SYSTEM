import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  PlayCircle,
  Sparkles,
  User,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { aiAPI, coursesAPI, documentsAPI, enrollmentsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ErrorBanner, LoadingSpinner } from '../components/UI';
import { DIFFICULTY_STYLES, formatBytes } from '../utils/constants';

export default function CourseDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addToast } = useToast();

  const [course, setCourse] = useState(null);
  const [quizzes, setQuizzes] = useState([]);
  const [summaryData, setSummaryData] = useState(null);
  const [summarizing, setSummarizing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadCourse = async () => {
    setLoading(true);
    setError('');
    try {
      const [cRes, qRes] = await Promise.all([coursesAPI.get(id), coursesAPI.quizzes(id)]);
      setCourse(cRes.data);
      setQuizzes(qRes.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load course details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCourse();
  }, [id]);

  const handleEnroll = async () => {
    try {
      await enrollmentsAPI.enroll(course.id);
      addToast('Successfully enrolled in course!', 'success');
      navigate(`/learn/${course.id}`);
    } catch (err) {
      addToast(err.response?.data?.detail || 'Enrollment failed.', 'error');
    }
  };

  const handleDownloadDoc = async (doc) => {
    try {
      const response = await documentsAPI.downloadBlob(doc.id);
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', doc.file_name);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      addToast(err.response?.data?.detail || 'Unable to download document.', 'error');
    }
  };

  const handleSummarizeDoc = async (doc) => {
    setSummarizing(true);
    setSummaryData(null);
    try {
      const { data } = await aiAPI.summarize({ document_id: doc.id });
      setSummaryData(data);
    } catch (err) {
      addToast(err.response?.data?.detail || 'Could not summarize PDF.', 'error');
    } finally {
      setSummarizing(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout title="Course Details">
        <LoadingSpinner size="lg" label="Loading course details..." />
      </DashboardLayout>
    );
  }

  if (error || !course) {
    return (
      <DashboardLayout title="Course Details">
        <ErrorBanner message={error || 'Course not found.'} onRetry={loadCourse} />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title={course.title}>
      <div className="space-y-6">
        <Link
          to="/courses"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-600"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Courses
        </Link>

        {/* Course Hero Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden grid lg:grid-cols-3">
          <div className="lg:col-span-2 p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold">
                  {course.category}
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                    DIFFICULTY_STYLES[course.difficulty] || ''
                  }`}
                >
                  {course.difficulty}
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">{course.title}</h2>
              <p className="text-slate-600 mt-3 leading-relaxed">{course.description}</p>
            </div>

            <div className="mt-6 pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-5 text-sm text-slate-600">
                <span className="flex items-center gap-1.5">
                  <User className="w-4 h-4 text-indigo-600" /> {course.teacher_name}
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-indigo-600" /> {course.duration}
                </span>
                <span className="flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-indigo-600" /> {course.lessons.length} Lessons
                </span>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {user?.role === 'student' &&
                  (course.is_enrolled ? (
                    <Link
                      to={`/learn/${course.id}`}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 shadow-sm"
                    >
                      <PlayCircle className="w-4 h-4" />
                      {course.completion_percentage > 0 ? 'Resume Course' : 'Start Learning'}
                    </Link>
                  ) : (
                    <button
                      onClick={handleEnroll}
                      className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 shadow-sm"
                    >
                      Enroll in Course
                    </button>
                  ))}
                <Link
                  to={`/chatbot?courseId=${course.id}`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 text-sm font-semibold hover:bg-indigo-100"
                >
                  <Bot className="w-4 h-4" /> Ask AI About Course
                </Link>
              </div>
            </div>
          </div>

          <div className="h-56 lg:h-auto bg-gradient-to-br from-indigo-600 to-blue-600">
            {course.thumbnail && (
              <img src={course.thumbnail} alt={course.title} className="w-full h-full object-cover" />
            )}
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Lessons List */}
          <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-lg font-bold text-slate-900 mb-4">Course Curriculum</h3>
            {course.lessons.length === 0 ? (
              <p className="text-sm text-slate-500">No lessons published yet.</p>
            ) : (
              <div className="space-y-2.5">
                {course.lessons.map((lesson, idx) => (
                  <div
                    key={lesson.id}
                    className="p-4 rounded-xl border border-slate-200/80 flex items-center justify-between gap-4 hover:bg-slate-50 transition"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          lesson.is_completed
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-indigo-50 text-indigo-600'
                        }`}
                      >
                        {lesson.is_completed ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {lesson.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          Topic: {lesson.topic} • {lesson.duration_minutes} min
                        </p>
                      </div>
                    </div>
                    {course.is_enrolled && (
                      <Link
                        to={`/learn/${course.id}?lesson=${lesson.id}`}
                        className="text-xs font-semibold text-indigo-600 hover:underline shrink-0"
                      >
                        Open
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* PDFs & Quizzes */}
          <div className="space-y-6">
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-600" />
                PDF Study Materials
              </h3>
              {course.documents.length === 0 ? (
                <p className="text-sm text-slate-500">No PDF materials uploaded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {course.documents.map((doc) => (
                    <div key={doc.id} className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/70">
                      <p className="text-sm font-semibold text-slate-800 truncate">{doc.file_name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {formatBytes(doc.file_size)} • {doc.chunk_count} RAG chunks ({doc.processing_status})
                      </p>
                      <div className="flex gap-2 mt-2.5">
                        <button
                          onClick={() => handleDownloadDoc(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Download className="w-3.5 h-3.5" /> Download
                        </button>
                        {doc.processing_status === 'completed' && (
                          <button
                            onClick={() => handleSummarizeDoc(doc)}
                            disabled={summarizing}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
                          >
                            <Sparkles className="w-3.5 h-3.5" /> AI Summary
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {summarizing && <LoadingSpinner size="sm" label="Generating AI summary..." />}
              {summaryData && (
                <div className="mt-4 p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-800">
                    AI Summary: {summaryData.title}
                  </h4>
                  <p className="text-xs text-slate-700 whitespace-pre-line">{summaryData.summary}</p>
                  {summaryData.key_points?.length > 0 && (
                    <ul className="list-disc pl-4 text-xs text-slate-700 space-y-1">
                      {summaryData.key_points.map((pt, i) => (
                        <li key={i}>{pt}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <BrainCircuit className="w-4 h-4 text-blue-600" />
                  Course Quizzes
                </h3>
                <Link
                  to={`/quizzes?courseId=${course.id}`}
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  Generate AI Quiz
                </Link>
              </div>
              {quizzes.length === 0 ? (
                <p className="text-sm text-slate-500">No quizzes created yet.</p>
              ) : (
                <div className="space-y-2">
                  {quizzes.map((q) => (
                    <Link
                      key={q.id}
                      to={`/quizzes?quizId=${q.id}`}
                      className="block p-3 rounded-xl border border-slate-200/80 hover:border-indigo-300 transition"
                    >
                      <p className="text-sm font-semibold text-slate-800">{q.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {q.topic} • {q.question_count} Qs • {q.difficulty}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
