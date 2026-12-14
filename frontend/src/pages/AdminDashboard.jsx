import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  Activity,
  BookOpen,
  GraduationCap,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { adminAPI, analyticsAPI, coursesAPI } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ErrorBanner, LoadingSpinner, StatCard } from '../components/UI';
import { baseChartOptions } from '../utils/chartSetup';
import { formatDateTime } from '../utils/constants';

export default function AdminDashboard() {
  const { addToast } = useToast();
  const [analytics, setAnalytics] = useState(null);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAdminData = async () => {
    setLoading(true);
    setError('');
    try {
      const [aRes, cRes] = await Promise.all([analyticsAPI.admin(), adminAPI.courses()]);
      setAnalytics(aRes.data);
      setCourses(cRes.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load admin analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const handleDeleteCourse = async (courseId, title) => {
    if (!window.confirm(`Delete course "${title}"?`)) return;
    try {
      await coursesAPI.remove(courseId);
      setCourses((prev) => prev.filter((c) => c.id !== courseId));
      addToast(`Deleted course "${title}".`, 'info');
    } catch (err) {
      addToast(err.response?.data?.detail || 'Failed to delete course.', 'error');
    }
  };

  if (loading) {
    return (
      <DashboardLayout title="Administrator Dashboard">
        <LoadingSpinner size="lg" label="Loading platform analytics..." />
      </DashboardLayout>
    );
  }

  const totals = analytics?.totals || {};
  const categoryBreakdown = analytics?.category_breakdown || [];
  const dailyActivity = analytics?.daily_activity || [];
  const recentActivity = analytics?.recent_activity || [];

  const activityChart = {
    labels: dailyActivity.map((d) => d.day),
    datasets: [
      {
        label: 'System Events',
        data: dailyActivity.map((d) => d.events),
        backgroundColor: '#4f46e5',
        borderRadius: 6,
      },
    ],
  };

  const categoryChart = {
    labels: categoryBreakdown.map((c) => c.category),
    datasets: [
      {
        data: categoryBreakdown.map((c) => c.count),
        backgroundColor: [
          '#4f46e5',
          '#3b82f6',
          '#10b981',
          '#f59e0b',
          '#8b5cf6',
          '#ec4899',
          '#06b6d4',
          '#64748b',
        ],
      },
    ],
  };

  return (
    <DashboardLayout title="Administrator Dashboard">
      <div className="space-y-6">
        <ErrorBanner message={error} onRetry={loadAdminData} />

        {/* Pending Teacher Alert */}
        {totals.pending_teachers > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />
              <p className="text-sm font-medium text-amber-900">
                <strong>{totals.pending_teachers}</strong> teacher registration(s) awaiting your approval.
              </p>
            </div>
            <Link
              to="/admin/users"
              className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
            >
              Review Teachers
            </Link>
          </div>
        )}

        {/* KPI Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Total Students" value={totals.total_students ?? 0} icon={Users} accent="indigo" />
          <StatCard
            title="Total Teachers"
            value={totals.total_teachers ?? 0}
            subtitle={`${totals.pending_teachers ?? 0} pending approval`}
            icon={UserCheck}
            accent="blue"
          />
          <StatCard title="Total Courses" value={totals.total_courses ?? 0} icon={BookOpen} accent="purple" />
          <StatCard
            title="Total Enrollments"
            value={totals.total_enrollments ?? 0}
            subtitle={`${totals.total_quiz_attempts ?? 0} quiz attempts`}
            icon={GraduationCap}
            accent="emerald"
          />
        </div>

        {/* Platform Charts */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">7-Day Platform Activity</h3>
            <div className="h-64">
              <Bar
                data={activityChart}
                options={{ ...baseChartOptions, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } } }}
              />
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">Courses by Category</h3>
            <div className="h-64">
              {categoryBreakdown.length > 0 ? (
                <Doughnut data={categoryChart} options={baseChartOptions} />
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">
                  No courses available.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Courses & System Activity Logs */}
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">All Platform Courses</h3>
              <Link to="/teacher/courses" className="text-xs font-semibold text-indigo-600 hover:underline">
                Manage Curriculum
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                    <th className="pb-2 font-semibold">Course</th>
                    <th className="pb-2 font-semibold">Teacher</th>
                    <th className="pb-2 font-semibold">Enrolled</th>
                    <th className="pb-2 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {courses.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3">
                        <p className="font-semibold text-slate-800">{c.title}</p>
                        <p className="text-xs text-slate-400">{c.category} • {c.difficulty}</p>
                      </td>
                      <td className="py-3 text-slate-600">{c.teacher_name}</td>
                      <td className="py-3 font-semibold text-indigo-600">{c.enrolled_count}</td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => handleDeleteCourse(c.id, c.title)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-4">
              <Activity className="w-4 h-4 text-indigo-600" />
              System Activity Log
            </h3>
            <div className="space-y-3 max-h-80 overflow-y-auto">
              {recentActivity.map((log) => (
                <div key={log.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-indigo-700">{log.action}</span>
                    <span className="text-[10px] text-slate-400">{formatDateTime(log.created_at)}</span>
                  </div>
                  <p className="text-xs text-slate-700 mt-1">{log.details}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">By: {log.user_name}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
