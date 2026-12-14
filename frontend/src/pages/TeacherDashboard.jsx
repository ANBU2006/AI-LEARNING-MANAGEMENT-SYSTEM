import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar } from 'react-chartjs-2';
import {
  Award,
  BookOpen,
  FileUp,
  PlusCircle,
  TrendingUp,
  Users,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { analyticsAPI, coursesAPI } from '../services/api';
import { EmptyState, ErrorBanner, LoadingSpinner, StatCard } from '../components/UI';
import { baseChartOptions } from '../utils/chartSetup';
import { formatDate } from '../utils/constants';

export default function TeacherDashboard() {
  const [myCourses, setMyCourses] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [courseAnalytics, setCourseAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [error, setError] = useState('');

  const loadCourses = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await coursesAPI.list({ mine: true });
      setMyCourses(data);
      if (data.length > 0) {
        setSelectedCourseId(String(data[0].id));
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load teacher courses.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCourses();
  }, []);

  useEffect(() => {
    if (!selectedCourseId) return;
    setLoadingAnalytics(true);
    analyticsAPI
      .course(selectedCourseId)
      .then((res) => setCourseAnalytics(res.data))
      .catch(() => setCourseAnalytics(null))
      .finally(() => setLoadingAnalytics(false));
  }, [selectedCourseId]);

  if (loading) {
    return (
      <DashboardLayout title="Teacher Dashboard">
        <LoadingSpinner size="lg" label="Loading your teaching workspace..." />
      </DashboardLayout>
    );
  }

  const totalStudentsAll = myCourses.reduce((acc, c) => acc + (c.enrolled_count || 0), 0);
  const metrics = courseAnalytics?.metrics || {};
  const topicAvgs = courseAnalytics?.topic_averages || [];

  const topicChartData = {
    labels: topicAvgs.map((t) => t.topic),
    datasets: [
      {
        label: 'Class Average (%)',
        data: topicAvgs.map((t) => t.average_score),
        backgroundColor: '#4f46e5',
        borderRadius: 8,
      },
    ],
  };

  return (
    <DashboardLayout title="Teacher Dashboard">
      <div className="space-y-6">
        <ErrorBanner message={error} onRetry={loadCourses} />

        {/* Quick Actions Header */}
        <div className="bg-gradient-to-r from-indigo-600 to-blue-600 rounded-2xl p-6 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold">Instructor Studio</h2>
            <p className="text-indigo-100 text-sm mt-1">
              Manage your courses, upload PDFs for the RAG assistant, and monitor student performance.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/teacher/courses"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-indigo-700 text-sm font-semibold hover:bg-indigo-50"
            >
              <PlusCircle className="w-4 h-4" /> Manage Courses
            </Link>
            <Link
              to="/teacher/upload-pdf"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-semibold"
            >
              <FileUp className="w-4 h-4" /> Upload PDFs
            </Link>
          </div>
        </div>

        {/* High-level KPIs */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="My Courses" value={myCourses.length} icon={BookOpen} accent="indigo" />
          <StatCard
            title="Total Enrollments"
            value={totalStudentsAll}
            icon={Users}
            accent="blue"
          />
          <StatCard
            title="Selected Avg Completion"
            value={`${metrics.average_completion ?? 0}%`}
            icon={TrendingUp}
            accent="emerald"
          />
          <StatCard
            title="Selected Avg Quiz Score"
            value={`${metrics.average_quiz_score ?? 0}%`}
            icon={Award}
            accent="purple"
          />
        </div>

        {myCourses.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="You haven't created any courses yet"
            description="Create your first course, add lessons, and upload PDF study materials for students."
            action={
              <Link
                to="/teacher/courses"
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
              >
                Create First Course
              </Link>
            }
          />
        ) : (
          <>
            {/* Course Selector */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Course Performance Analytics</h3>
                <p className="text-xs text-slate-500">
                  Select a course to inspect student completion and quiz results.
                </p>
              </div>
              <select
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-medium bg-white"
              >
                {myCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            {loadingAnalytics ? (
              <LoadingSpinner label="Loading course analytics..." />
            ) : (
              courseAnalytics && (
                <div className="grid lg:grid-cols-2 gap-6">
                  {/* Enrolled Students Table */}
                  <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
                    <h3 className="text-base font-bold text-slate-900 mb-4">
                      Enrolled Students ({courseAnalytics.student_performance.length})
                    </h3>
                    {courseAnalytics.student_performance.length === 0 ? (
                      <p className="text-sm text-slate-500">No students enrolled yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                              <th className="pb-2 font-semibold">Student</th>
                              <th className="pb-2 font-semibold">Completion</th>
                              <th className="pb-2 font-semibold">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {courseAnalytics.student_performance.map((s) => (
                              <tr key={s.student_id}>
                                <td className="py-3">
                                  <p className="font-semibold text-slate-800">{s.name}</p>
                                  <p className="text-xs text-slate-400">{s.email}</p>
                                </td>
                                <td className="py-3 font-semibold text-indigo-600">
                                  {s.completion_percentage}%
                                </td>
                                <td className="py-3">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-xs font-semibold capitalize ${
                                      s.status === 'completed'
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-blue-50 text-blue-700'
                                    }`}
                                  >
                                    {s.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Topic Averages Chart */}
                  <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
                    <h3 className="text-base font-bold text-slate-900 mb-4">
                      Topic-Wise Class Quiz Averages
                    </h3>
                    <div className="h-64">
                      {topicAvgs.length > 0 ? (
                        <Bar
                          data={topicChartData}
                          options={{ ...baseChartOptions, scales: { y: { min: 0, max: 100 } } }}
                        />
                      ) : (
                        <div className="h-full flex items-center justify-center text-sm text-slate-400">
                          No quiz attempts for this course yet.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Recent Quiz Results */}
                  <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
                    <h3 className="text-base font-bold text-slate-900 mb-4">
                      Recent Student Quiz Results
                    </h3>
                    {courseAnalytics.recent_quiz_results.length === 0 ? (
                      <p className="text-sm text-slate-500">No student quiz submissions yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                              <th className="pb-2 font-semibold">Student</th>
                              <th className="pb-2 font-semibold">Quiz</th>
                              <th className="pb-2 font-semibold">Topic</th>
                              <th className="pb-2 font-semibold">Score</th>
                              <th className="pb-2 font-semibold">Date</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {courseAnalytics.recent_quiz_results.map((r) => (
                              <tr key={r.attempt_id}>
                                <td className="py-3 font-semibold text-slate-800">
                                  {r.student_name}
                                </td>
                                <td className="py-3 text-slate-700">{r.quiz_title}</td>
                                <td className="py-3 text-slate-500">{r.topic}</td>
                                <td className="py-3 font-bold text-indigo-700">
                                  {r.score}/{r.total_questions} ({r.percentage}%)
                                </td>
                                <td className="py-3 text-xs text-slate-500">
                                  {formatDate(r.completed_at)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
