import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, Line } from 'react-chartjs-2';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Plus,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { analyticsAPI, coursesAPI, enrollmentsAPI, goalsAPI } from '../services/api';
import { EmptyState, ErrorBanner, LoadingSpinner, StatCard } from '../components/UI';
import { baseChartOptions } from '../utils/chartSetup';
import { formatDate } from '../utils/constants';

export default function StudentDashboard() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [analytics, setAnalytics] = useState(null);
  const [myCourses, setMyCourses] = useState([]);
  const [recommendedCourses, setRecommendedCourses] = useState([]);
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalDate, setNewGoalDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [analyticsRes, myCoursesRes, allCoursesRes] = await Promise.all([
        analyticsAPI.student(),
        enrollmentsAPI.myCourses(),
        coursesAPI.list(),
      ]);
      setAnalytics(analyticsRes.data);
      setMyCourses(myCoursesRes.data);

      const enrolledIds = new Set(myCoursesRes.data.map((e) => e.course_id));
      const unenrolled = allCoursesRes.data.filter((c) => !enrolledIds.has(c.id));
      setRecommendedCourses(unenrolled.slice(0, 3));
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddGoal = async (e) => {
    e.preventDefault();
    if (!newGoalTitle.trim()) return;
    try {
      const { data } = await goalsAPI.create({
        title: newGoalTitle.trim(),
        target_date: newGoalDate || null,
      });
      setAnalytics((prev) => ({
        ...prev,
        learning_goals: [data, ...(prev?.learning_goals || [])],
      }));
      setNewGoalTitle('');
      setNewGoalDate('');
      addToast('Learning goal added.', 'success');
    } catch {
      addToast('Could not add learning goal.', 'error');
    }
  };

  const handleToggleGoal = async (goal) => {
    try {
      const { data } = await goalsAPI.update(goal.id, { is_completed: !goal.is_completed });
      setAnalytics((prev) => ({
        ...prev,
        learning_goals: prev.learning_goals.map((g) => (g.id === goal.id ? data : g)),
      }));
    } catch {
      addToast('Failed to update goal.', 'error');
    }
  };

  const handleDeleteGoal = async (id) => {
    try {
      await goalsAPI.remove(id);
      setAnalytics((prev) => ({
        ...prev,
        learning_goals: prev.learning_goals.filter((g) => g.id !== id),
      }));
    } catch {
      addToast('Failed to delete goal.', 'error');
    }
  };

  if (loading) {
    return (
      <DashboardLayout title="Student Dashboard">
        <LoadingSpinner size="lg" label="Loading your personalized dashboard..." />
      </DashboardLayout>
    );
  }

  const summary = analytics?.summary || {};
  const scoreTrend = analytics?.score_trend || [];
  const weeklyActivity = analytics?.weekly_activity || [];
  const weakTopics = analytics?.weakest_topics || [];
  const recentQuizzes = analytics?.quiz_history?.slice(0, 4) || [];
  const goals = analytics?.learning_goals || [];

  const trendChartData = {
    labels: scoreTrend.map((s) => s.label),
    datasets: [
      {
        label: 'Quiz Score (%)',
        data: scoreTrend.map((s) => s.percentage),
        borderColor: '#4f46e5',
        backgroundColor: 'rgba(79, 70, 229, 0.12)',
        fill: true,
        tension: 0.35,
        pointRadius: 4,
      },
    ],
  };

  const activityChartData = {
    labels: weeklyActivity.map((d) => d.day),
    datasets: [
      {
        label: 'Lessons Completed',
        data: weeklyActivity.map((d) => d.lessons_completed),
        backgroundColor: '#6366f1',
        borderRadius: 6,
      },
      {
        label: 'Quizzes Taken',
        data: weeklyActivity.map((d) => d.quizzes_taken),
        backgroundColor: '#3b82f6',
        borderRadius: 6,
      },
    ],
  };

  return (
    <DashboardLayout title="Student Dashboard">
      <div className="space-y-6">
        <ErrorBanner message={error} onRetry={loadData} />

        {/* Welcome Banner */}
        <div className="bg-gradient-to-r from-indigo-600 via-indigo-700 to-blue-600 rounded-2xl p-6 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-indigo-100 text-xs font-semibold uppercase tracking-wider">
              Personalized AI Learning Hub
            </p>
            <h2 className="text-2xl font-bold mt-1">Welcome back, {user?.name}!</h2>
            <p className="text-indigo-100 text-sm mt-1">
              {weakTopics.length > 0
                ? `Focus area detected: "${weakTopics[0].topic}" (${weakTopics[0].average_score}% avg). Review recommended lessons to boost mastery.`
                : 'Your learning metrics are looking strong. Keep building momentum today!'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link
              to="/chatbot"
              className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-xs text-sm font-semibold transition"
            >
              Ask AI Tutor
            </Link>
            <Link
              to="/recommendations"
              className="px-4 py-2.5 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 text-sm font-semibold transition shadow-sm"
            >
              View AI Path
            </Link>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Enrolled Courses"
            value={summary.total_enrolled_courses ?? 0}
            subtitle={`${summary.lessons_completed_total ?? 0} lessons completed`}
            icon={BookOpen}
            accent="indigo"
          />
          <StatCard
            title="Courses Completed"
            value={summary.courses_completed ?? 0}
            subtitle="100% finished modules"
            icon={CheckCircle2}
            accent="emerald"
          />
          <StatCard
            title="Overall Progress"
            value={`${summary.overall_progress ?? 0}%`}
            subtitle="Across enrolled courses"
            icon={TrendingUp}
            accent="blue"
          />
          <StatCard
            title="Avg Quiz Score"
            value={`${summary.average_quiz_score ?? 0}%`}
            subtitle={`${summary.total_quizzes_taken ?? 0} quiz attempts`}
            icon={Award}
            accent="purple"
          />
        </div>

        {/* Resume Courses & Weak Topics */}
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Continue Learning</h3>
              <Link to="/courses" className="text-xs font-semibold text-indigo-600 hover:underline">
                Browse all courses
              </Link>
            </div>

            {myCourses.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No enrolled courses yet"
                description="Browse the course catalog and enroll to start tracking your progress."
                action={
                  <Link
                    to="/courses"
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
                  >
                    Explore Courses
                  </Link>
                }
              />
            ) : (
              <div className="space-y-3">
                {myCourses.map((enr) => (
                  <div
                    key={enr.id}
                    className="p-4 rounded-xl border border-slate-200/80 hover:border-indigo-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-indigo-600">
                          {enr.course_category}
                        </span>
                        <span className="text-xs text-slate-400">•</span>
                        <span className="text-xs text-slate-500">
                          {enr.completed_lessons}/{enr.total_lessons} lessons
                        </span>
                      </div>
                      <h4 className="font-semibold text-slate-900 truncate mt-0.5">
                        {enr.course_title}
                      </h4>
                      <div className="mt-2.5 flex items-center gap-3">
                        <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-indigo-600 rounded-full transition-all"
                            style={{ width: `${Math.min(100, enr.completion_percentage)}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold text-slate-700 w-12 text-right">
                          {enr.completion_percentage}%
                        </span>
                      </div>
                    </div>
                    <Link
                      to={`/learn/${enr.course_id}`}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition shrink-0"
                    >
                      {enr.completion_percentage > 0 ? 'Resume' : 'Start'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Weak Topics & AI Recommendations */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Weak Topics
              </h3>
              <Link
                to="/recommendations"
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Full AI Plan
              </Link>
            </div>

            {weakTopics.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-6">
                <Sparkles className="w-8 h-8 text-emerald-500 mb-2" />
                <p className="text-sm font-semibold text-slate-800">No weak topics detected!</p>
                <p className="text-xs text-slate-500 mt-1">
                  All assessed topics are at or above 65%. Take an AI quiz to test new topics.
                </p>
              </div>
            ) : (
              <div className="space-y-3 flex-1">
                {weakTopics.map((wt) => (
                  <div
                    key={wt.topic}
                    className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-900">{wt.topic}</span>
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                        {wt.average_score}%
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Based on {wt.attempts} quiz attempt(s). Review core lessons & practice.
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Charts: Score Trend & Weekly Activity */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">Quiz Score Progression</h3>
            <div className="h-64">
              {scoreTrend.length > 0 ? (
                <Line
                  data={trendChartData}
                  options={{
                    ...baseChartOptions,
                    scales: { y: { min: 0, max: 100 } },
                  }}
                />
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">
                  Complete a quiz to visualize your score trend.
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">Weekly Learning Activity</h3>
            <div className="h-64">
              <Bar
                data={activityChartData}
                options={{
                  ...baseChartOptions,
                  scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
                }}
              />
            </div>
          </div>
        </div>

        {/* Recent Quiz Scores & Learning Goals */}
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Recent Quiz Scores */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Recent Quiz Scores</h3>
              <Link to="/quizzes" className="text-xs font-semibold text-indigo-600 hover:underline">
                Take AI Quiz
              </Link>
            </div>
            {recentQuizzes.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">No quizzes attempted yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentQuizzes.map((q) => (
                  <Link
                    key={q.attempt_id}
                    to={`/quizzes/results/${q.attempt_id}`}
                    className="py-3 flex items-center justify-between hover:bg-slate-50 px-2 rounded-xl transition"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{q.quiz_title}</p>
                      <p className="text-xs text-slate-500">
                        {q.topic} • {formatDate(q.completed_at)}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                        q.percentage >= 75
                          ? 'bg-emerald-50 text-emerald-700'
                          : q.percentage >= 60
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {q.score}/{q.total_questions} ({q.percentage}%)
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Upcoming Learning Goals */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-4">
              <Target className="w-4 h-4 text-indigo-600" />
              Upcoming Learning Goals
            </h3>

            <form onSubmit={handleAddGoal} className="flex flex-col sm:flex-row gap-2 mb-4">
              <input
                type="text"
                value={newGoalTitle}
                onChange={(e) => setNewGoalTitle(e.target.value)}
                placeholder="Add a learning goal..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <input
                type="date"
                value={newGoalDate}
                onChange={(e) => setNewGoalDate(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-600"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
              >
                <Plus className="w-4 h-4" /> Add
              </button>
            </form>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {goals.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-4">No goals yet.</p>
              ) : (
                goals.map((g) => (
                  <div
                    key={g.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 bg-slate-50/60"
                  >
                    <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={g.is_completed}
                        onChange={() => handleToggleGoal(g)}
                        className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium truncate ${
                            g.is_completed ? 'line-through text-slate-400' : 'text-slate-800'
                          }`}
                        >
                          {g.title}
                        </p>
                        {g.target_date && (
                          <p className="text-[11px] text-slate-400">
                            Target: {formatDate(g.target_date)}
                          </p>
                        )}
                      </div>
                    </label>
                    <button
                      onClick={() => handleDeleteGoal(g.id)}
                      className="text-slate-400 hover:text-rose-600 p-1"
                      aria-label="Delete goal"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Recommended Courses */}
        {recommendedCourses.length > 0 && (
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Recommended Courses for You</h3>
              <Link to="/courses" className="text-xs font-semibold text-indigo-600 hover:underline">
                View catalog
              </Link>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {recommendedCourses.map((c) => (
                <Link
                  key={c.id}
                  to={`/courses/${c.id}`}
                  className="group rounded-xl border border-slate-200/80 p-4 hover:border-indigo-300 hover:shadow-sm transition"
                >
                  <span className="text-[11px] font-semibold text-indigo-600">{c.category}</span>
                  <h4 className="font-bold text-slate-900 mt-1 group-hover:text-indigo-600 transition">
                    {c.title}
                  </h4>
                  <p className="text-xs text-slate-500 line-clamp-2 mt-1">{c.description}</p>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                    <span>{c.difficulty}</span>
                    <span>{c.duration}</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
