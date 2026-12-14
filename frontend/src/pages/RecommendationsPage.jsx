import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { recommendationsAPI } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ErrorBanner, LoadingSpinner } from '../components/UI';

export default function RecommendationsPage() {
  const { addToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadRecommendations = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await recommendationsAPI.list();
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load recommendations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecommendations();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await recommendationsAPI.generate();
      setData(res.data);
      addToast('Adaptive learning path refreshed from your latest database records!', 'success');
    } catch (err) {
      addToast(err.response?.data?.detail || 'Could not refresh recommendations.', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout title="Personalized AI Learning Path">
        <LoadingSpinner size="lg" label="Analyzing your performance records..." />
      </DashboardLayout>
    );
  }

  const recs = data?.recommendations || [];
  const perf = data?.performance_summary || {};
  const topicAverages = perf.topic_averages || [];

  const typeBadge = {
    weak_topic: { label: 'Weak Topic Focus', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
    practice_quiz: { label: 'Practice Quiz', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    next_lesson: { label: 'Next Lesson', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    course_suggestion: {
      label: 'Course Suggestion',
      cls: 'bg-blue-50 text-blue-700 border-blue-200',
    },
  };

  return (
    <DashboardLayout title="Personalized AI Learning Path">
      <div className="space-y-6">
        <ErrorBanner message={error} onRetry={loadRecommendations} />

        {/* Header */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-600" />
              Adaptive Learning Recommendations
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Calculated directly from your real MySQL quiz scores, course completion percentages, and learning interests.
            </p>
          </div>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition disabled:opacity-60 shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Analyzing...' : 'Refresh AI Path'}
          </button>
        </div>

        {/* Topic-Wise Real Score Table */}
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">Topic-Wise Real Scores</h3>
            {topicAverages.length === 0 ? (
              <p className="text-sm text-slate-500">
                Complete at least one quiz to compute topic-level scores.
              </p>
            ) : (
              <div className="space-y-3">
                {topicAverages.map((t) => {
                  const isWeak = t.average_score < 65;
                  const isStrong = t.average_score >= 75;
                  return (
                    <div key={t.topic} className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-slate-800">{t.topic}</span>
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                            isStrong
                              ? 'bg-emerald-100 text-emerald-700'
                              : isWeak
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {t.average_score}%
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isStrong
                              ? 'bg-emerald-500'
                              : isWeak
                              ? 'bg-rose-500'
                              : 'bg-amber-500'
                          }`}
                          style={{ width: `${t.average_score}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">{t.attempts} attempt(s)</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recommendations List */}
          <div className="lg:col-span-2 space-y-4">
            {recs.map((rec) => {
              const badge = typeBadge[rec.recommendation_type] || typeBadge.weak_topic;
              return (
                <div
                  key={rec.id}
                  className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <span className="text-xs font-bold text-slate-700">{rec.topic}</span>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {rec.recommendation_text}
                    </p>
                    {(rec.course_title || rec.lesson_title) && (
                      <p className="text-xs text-slate-500">
                        {rec.course_title && <span>Course: {rec.course_title}</span>}
                        {rec.lesson_title && <span> • Lesson: {rec.lesson_title}</span>}
                      </p>
                    )}
                  </div>

                  <div className="flex gap-2 shrink-0">
                    {rec.recommendation_type === 'practice_quiz' ? (
                      <Link
                        to={`/quizzes${rec.course_id ? `?courseId=${rec.course_id}` : ''}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
                      >
                        <BrainCircuit className="w-3.5 h-3.5" /> Practice Quiz
                      </Link>
                    ) : rec.lesson_id && rec.course_id ? (
                      <Link
                        to={`/learn/${rec.course_id}?lesson=${rec.lesson_id}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                      >
                        <BookOpen className="w-3.5 h-3.5" /> Open Lesson
                      </Link>
                    ) : rec.course_id ? (
                      <Link
                        to={`/courses/${rec.course_id}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                      >
                        Explore <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Strongest vs Weakest Summary */}
        <div className="grid sm:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Strongest Topics
            </h3>
            {(perf.strong_topics || []).length === 0 ? (
              <p className="text-xs text-slate-500">Score 75%+ on a topic to see it here.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {perf.strong_topics.map((t) => (
                  <span
                    key={t.topic}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold"
                  >
                    {t.topic} ({t.average_score}%)
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
              <AlertTriangle className="w-4 h-4 text-rose-600" /> Needs Improvement
            </h3>
            {(perf.weak_topics || []).length === 0 ? (
              <p className="text-xs text-slate-500">No weak topics currently flagged.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {perf.weak_topics.map((t) => (
                  <span
                    key={t.topic}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold"
                  >
                    {t.topic} ({t.average_score}%)
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
