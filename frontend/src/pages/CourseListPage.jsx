import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, Clock, Search, UserCheck } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { coursesAPI, enrollmentsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/UI';
import { COURSE_CATEGORIES, DIFFICULTY_LEVELS, DIFFICULTY_STYLES } from '../utils/constants';

export default function CourseListPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [courses, setCourses] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [difficulty, setDifficulty] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [enrollingId, setEnrollingId] = useState(null);

  const fetchCourses = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await coursesAPI.list({
        search: search || undefined,
        category: category !== 'All' ? category : undefined,
        difficulty: difficulty !== 'All' ? difficulty : undefined,
      });
      setCourses(data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load courses.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(fetchCourses, 200);
    return () => clearTimeout(timer);
  }, [search, category, difficulty]);

  const handleEnroll = async (courseId) => {
    setEnrollingId(courseId);
    try {
      await enrollmentsAPI.enroll(courseId);
      addToast('Enrolled successfully!', 'success');
      navigate(`/learn/${courseId}`);
    } catch (err) {
      addToast(err.response?.data?.detail || 'Could not enroll in course.', 'error');
    } finally {
      setEnrollingId(null);
    }
  };

  return (
    <DashboardLayout title="Course Catalog">
      <div className="space-y-6">
        {/* Search & Filters */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search courses by title..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="All">All Categories</option>
            {COURSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="All">All Difficulties</option>
            {DIFFICULTY_LEVELS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <ErrorBanner message={error} onRetry={fetchCourses} />

        {loading ? (
          <LoadingSpinner size="lg" label="Loading courses..." />
        ) : courses.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No courses match your filters"
            description="Try clearing the search query or choosing another category or difficulty."
          />
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {courses.map((course) => (
              <div
                key={course.id}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md transition overflow-hidden flex flex-col"
              >
                <div className="h-40 bg-gradient-to-br from-indigo-600 to-blue-500 relative overflow-hidden">
                  {course.thumbnail ? (
                    <img
                      src={course.thumbnail}
                      alt={course.title}
                      className="w-full h-full object-cover"
                    />
                  ) : null}
                  <span
                    className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                      DIFFICULTY_STYLES[course.difficulty] || 'bg-white text-slate-700'
                    }`}
                  >
                    {course.difficulty}
                  </span>
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <span className="text-xs font-semibold text-indigo-600">{course.category}</span>
                  <Link
                    to={`/courses/${course.id}`}
                    className="text-lg font-bold text-slate-900 mt-1 hover:text-indigo-600 transition line-clamp-2"
                  >
                    {course.title}
                  </Link>
                  <p className="text-sm text-slate-600 mt-2 line-clamp-2 flex-1">
                    {course.description}
                  </p>

                  <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5" /> {course.teacher_name}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {course.duration} • {course.lesson_count} lessons
                    </span>
                  </div>

                  {course.is_enrolled && (
                    <div className="mt-3">
                      <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                        <span>Progress</span>
                        <span>{course.completion_percentage}%</span>
                      </div>
                      <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 rounded-full"
                          style={{ width: `${course.completion_percentage}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="mt-4 flex gap-2">
                    <Link
                      to={`/courses/${course.id}`}
                      className="flex-1 text-center py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                    >
                      Details
                    </Link>
                    {user?.role === 'student' &&
                      (course.is_enrolled ? (
                        <Link
                          to={`/learn/${course.id}`}
                          className="flex-1 text-center py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition"
                        >
                          {course.completion_percentage > 0 ? 'Resume' : 'Start Learning'}
                        </Link>
                      ) : (
                        <button
                          onClick={() => handleEnroll(course.id)}
                          disabled={enrollingId === course.id}
                          className="flex-1 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition disabled:opacity-60"
                        >
                          {enrollingId === course.id ? 'Enrolling...' : 'Enroll Now'}
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
