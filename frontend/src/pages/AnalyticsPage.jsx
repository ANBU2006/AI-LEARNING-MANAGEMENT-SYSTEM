import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { Award, BookOpen, CheckCircle2, TrendingUp } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { analyticsAPI } from '../services/api';
import { ErrorBanner, LoadingSpinner, StatCard } from '../components/UI';
import { baseChartOptions } from '../utils/chartSetup';
import { formatDate } from '../utils/constants';

export default function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await analyticsAPI.student();
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  if (loading) {
    return (
      <DashboardLayout title="Performance Analytics">
        <LoadingSpinner size="lg" label="Computing analytics from database..." />
      </DashboardLayout>
    );
  }

  const summary = data?.summary || {};
  const scoreTrend = data?.score_trend || [];
  const topicPerf = data?.topic_performance || [];
  const courseProgress = data?.course_progress || [];
  const weeklyActivity = data?.weekly_activity || [];
  const quizHistory = data?.quiz_history || [];

  const lineData = {
    labels: scoreTrend.map((s) => s.label),
    datasets: [
      {
        label: 'Score (%)',
        data: scoreTrend.map((s) => s.percentage),
        borderColor: '#4f46e5',
        backgroundColor: 'rgba(79, 70, 229, 0.12)',
        fill: true,
        tension: 0.3,
      },
    ],
  };

  const barData = {
    labels: topicPerf.map((t) => t.topic),
    datasets: [
      {
        label: 'Average Topic Score (%)',
        data: topicPerf.map((t) => t.average_score),
        backgroundColor: topicPerf.map((t) =>
          t.average_score >= 75 ? '#10b981' : t.average_score >= 65 ? '#f59e0b' : '#ef4444'
        ),
        borderRadius: 8,
      },
    ],
  };

  const completedCoursesCount = summary.courses_completed || 0;
  const inProgressCount = Math.max(0, (summary.total_enrolled_courses || 0) - completedCoursesCount);

  const doughnutData = {
    labels: ['Completed Courses', 'In Progress Courses'],
    datasets: [
      {
        data: [completedCoursesCount, inProgressCount || (completedCoursesCount === 0 ? 1 : 0)],
        backgroundColor: ['#4f46e5', '#cbd5e1'],
        borderWidth: 0,
      },
    ],
  };

  const weeklyBarData = {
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
    <DashboardLayout title="Performance Analytics">
      <div className="space-y-6">
        <ErrorBanner message={error} onRetry={loadAnalytics} />

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Overall Progress"
            value={`${summary.overall_progress ?? 0}%`}
            icon={TrendingUp}
            accent="indigo"
          />
          <StatCard
            title="Average Quiz Score"
            value={`${summary.average_quiz_score ?? 0}%`}
            icon={Award}
            accent="purple"
          />
          <StatCard
            title="Completed Courses"
            value={`${summary.courses_completed ?? 0} / ${summary.total_enrolled_courses ?? 0}`}
            icon={CheckCircle2}
            accent="emerald"
          />
          <StatCard
            title="Total Lessons Done"
            value={summary.lessons_completed_total ?? 0}
            icon={BookOpen}
            accent="blue"
          />
        </div>

        {/* Charts Row 1 */}
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">
              Score Improvement Trend (Line)
            </h3>
            <div className="h-64">
              {scoreTrend.length > 0 ? (
                <Line
                  data={lineData}
                  options={{ ...baseChartOptions, scales: { y: { min: 0, max: 100 } } }}
                />
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">
                  No quiz attempts yet.
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">
              Course Completion (Doughnut)
            </h3>
            <div className="h-64">
              <Doughnut data={doughnutData} options={baseChartOptions} />
            </div>
          </div>
        </div>

        {/* Charts Row 2 */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">
              Topic-Wise Quiz Performance (Bar)
            </h3>
            <div className="h-64">
              {topicPerf.length > 0 ? (
                <Bar
                  data={barData}
                  options={{ ...baseChartOptions, scales: { y: { min: 0, max: 100 } } }}
                />
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">
                  Complete quizzes to compare topic mastery.
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">Weekly Learning Activity</h3>
            <div className="h-64">
              <Bar
                data={weeklyBarData}
                options={{
                  ...baseChartOptions,
                  scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
                }}
              />
            </div>
          </div>
        </div>

        {/* Course-Wise Progress & Quiz History */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">Course-Wise Progress</h3>
            {courseProgress.length === 0 ? (
              <p className="text-sm text-slate-500">Not enrolled in any courses yet.</p>
            ) : (
              <div className="space-y-4">
                {courseProgress.map((cp) => (
                  <div key={cp.course_id}>
                    <div className="flex justify-between text-sm font-semibold mb-1">
                      <span className="text-slate-800">{cp.course_title}</span>
                      <span className="text-indigo-600">{cp.completion_percentage}%</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 rounded-full"
                        style={{ width: `${cp.completion_percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">Recent Quiz History</h3>
            {quizHistory.length === 0 ? (
              <p className="text-sm text-slate-500">No quiz history yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {quizHistory.map((q) => (
                  <Link
                    key={q.attempt_id}
                    to={`/quizzes/results/${q.attempt_id}`}
                    className="py-2.5 flex items-center justify-between hover:bg-slate-50 px-2 rounded-lg"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{q.quiz_title}</p>
                      <p className="text-xs text-slate-500">
                        {q.topic} • {formatDate(q.completed_at)}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-indigo-700">{q.percentage}%</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
