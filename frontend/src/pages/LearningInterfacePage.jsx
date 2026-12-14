import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  BrainCircuit,
  CheckCircle2,
  Circle,
  Clock,
  Video,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { coursesAPI, lessonsAPI } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ErrorBanner, LoadingSpinner } from '../components/UI';

export default function LearningInterfacePage() {
  const { courseId } = useParams();
  const [searchParams] = useSearchParams();
  const { addToast } = useToast();

  const [course, setCourse] = useState(null);
  const [activeLesson, setActiveLesson] = useState(null);
  const [loading, setLoading] = useState(true);
  const [marking, setMarking] = useState(false);
  const [error, setError] = useState('');

  const loadCourse = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await coursesAPI.get(courseId);
      setCourse(data);
      const requestedId = Number(searchParams.get('lesson'));
      const found =
        data.lessons.find((l) => l.id === requestedId) ||
        data.lessons.find((l) => !l.is_completed) ||
        data.lessons[0] ||
        null;
      setActiveLesson(found);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load learning module.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCourse();
  }, [courseId]);

  const handleMarkComplete = async () => {
    if (!activeLesson) return;
    setMarking(true);
    try {
      const { data } = await lessonsAPI.complete(activeLesson.id);
      addToast(`Lesson completed! Course progress: ${data.completion_percentage}%`, 'success');
      setCourse((prev) => ({
        ...prev,
        completion_percentage: data.completion_percentage,
        lessons: prev.lessons.map((l) =>
          l.id === activeLesson.id ? { ...l, is_completed: true } : l
        ),
      }));
      setActiveLesson((prev) => ({ ...prev, is_completed: true }));
    } catch (err) {
      addToast(err.response?.data?.detail || 'Could not mark lesson complete.', 'error');
    } finally {
      setMarking(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout title="Learning Workspace">
        <LoadingSpinner size="lg" label="Opening your course workspace..." />
      </DashboardLayout>
    );
  }

  if (error || !course) {
    return (
      <DashboardLayout title="Learning Workspace">
        <ErrorBanner message={error || 'Course not found.'} onRetry={loadCourse} />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title={course.title}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            to={`/courses/${course.id}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-600"
          >
            <ArrowLeft className="w-4 h-4" /> Course Overview
          </Link>

          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-slate-600">
              Progress: <strong className="text-indigo-600">{course.completion_percentage}%</strong>
            </span>
            <Link
              to={`/chatbot?courseId=${course.id}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
            >
              <Bot className="w-4 h-4" /> Ask AI Tutor
            </Link>
            <Link
              to={`/quizzes?courseId=${course.id}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100"
            >
              <BrainCircuit className="w-4 h-4" /> Practice Quiz
            </Link>
          </div>
        </div>

        <div className="grid lg:grid-cols-4 gap-6">
          {/* Lesson Navigation Sidebar */}
          <div className="lg:col-span-1 bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm h-fit">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 px-2">
              Lessons ({course.lessons.length})
            </h3>
            <div className="space-y-1.5">
              {course.lessons.map((lesson, idx) => {
                const isSelected = activeLesson?.id === lesson.id;
                return (
                  <button
                    key={lesson.id}
                    onClick={() => setActiveLesson(lesson)}
                    className={`w-full text-left p-3 rounded-xl flex items-start gap-2.5 transition ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    {lesson.is_completed ? (
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          isSelected ? 'text-emerald-300' : 'text-emerald-600'
                        }`}
                      />
                    ) : (
                      <Circle
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          isSelected ? 'text-indigo-200' : 'text-slate-300'
                        }`}
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold leading-snug">
                        {idx + 1}. {lesson.title}
                      </p>
                      <p
                        className={`text-[11px] mt-0.5 ${
                          isSelected ? 'text-indigo-100' : 'text-slate-400'
                        }`}
                      >
                        {lesson.topic}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Lesson Content */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-sm">
            {!activeLesson ? (
              <p className="text-slate-500 text-center py-12">No lessons available in this course.</p>
            ) : (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-100">
                  <div>
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold">
                      Topic: {activeLesson.topic}
                    </span>
                    <h2 className="text-2xl font-bold text-slate-900 mt-2">{activeLesson.title}</h2>
                    <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" /> Estimated time: {activeLesson.duration_minutes} mins
                    </p>
                  </div>

                  <button
                    onClick={handleMarkComplete}
                    disabled={marking || activeLesson.is_completed}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition ${
                      activeLesson.is_completed
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                        : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {activeLesson.is_completed
                      ? 'Completed'
                      : marking
                      ? 'Saving...'
                      : 'Mark as Completed'}
                  </button>
                </div>

                {activeLesson.video_url && (
                  <div className="mt-6 p-4 rounded-xl bg-slate-900 text-white flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Video className="w-5 h-5 text-indigo-400" />
                      <span className="text-sm font-medium">Lesson Video Resource</span>
                    </div>
                    <a
                      href={activeLesson.video_url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-xs font-semibold hover:bg-indigo-500"
                    >
                      Watch Video
                    </a>
                  </div>
                )}

                <div className="mt-6 prose max-w-none text-slate-700 whitespace-pre-wrap leading-relaxed text-sm sm:text-base font-normal">
                  {activeLesson.content}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
