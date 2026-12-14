import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, Award, CheckCircle2, Clock, Sparkles, XCircle } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { quizzesAPI } from '../services/api';
import { ErrorBanner, LoadingSpinner } from '../components/UI';
import { formatDurationSeconds } from '../utils/constants';

export default function QuizResultPage() {
  const { attemptId } = useParams();
  const location = useLocation();
  const [result, setResult] = useState(location.state?.result || null);
  const [loading, setLoading] = useState(!location.state?.result);
  const [error, setError] = useState('');

  useEffect(() => {
    if (result) return;
    quizzesAPI
      .attemptDetail(attemptId)
      .then((res) => setResult(res.data))
      .catch((err) => setError(err.response?.data?.detail || 'Could not load quiz results.'))
      .finally(() => setLoading(false));
  }, [attemptId]);

  if (loading) {
    return (
      <DashboardLayout title="Quiz Results">
        <LoadingSpinner size="lg" label="Loading your quiz results..." />
      </DashboardLayout>
    );
  }

  if (error || !result) {
    return (
      <DashboardLayout title="Quiz Results">
        <ErrorBanner message={error || 'Result not found.'} />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="Quiz Results & Explanations">
      <div className="max-w-4xl mx-auto space-y-6">
        <Link
          to="/quizzes"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-600"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Quiz Studio
        </Link>

        {/* Score Summary Banner */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div>
            <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold">
              Topic: {result.topic}
            </span>
            <h2 className="text-2xl font-bold text-slate-900 mt-2">{result.quiz_title}</h2>
            <div className="flex flex-wrap items-center gap-4 mt-2 text-sm text-slate-600">
              <span className="flex items-center gap-1.5">
                <Award className="w-4 h-4 text-indigo-600" />
                Score: <strong>{result.score} / {result.total_questions}</strong>
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-600" />
                Time: {formatDurationSeconds(result.time_taken_seconds)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div
              className={`px-6 py-4 rounded-2xl text-center border ${
                result.percentage >= 75
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : result.percentage >= 60
                  ? 'bg-amber-50 border-amber-200 text-amber-700'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              <p className="text-3xl font-extrabold">{result.percentage}%</p>
              <p className="text-xs font-semibold uppercase tracking-wider mt-0.5">
                {result.percentage >= 75 ? 'Mastered' : result.percentage >= 60 ? 'Fair' : 'Needs Review'}
              </p>
            </div>
          </div>
        </div>

        {/* Action Prompt */}
        <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-indigo-900">
            <Sparkles className="w-5 h-5 text-indigo-600 shrink-0" />
            <span>
              Your topic performance has been updated in MySQL. Refresh your AI Learning Path to get updated recommendations.
            </span>
          </div>
          <Link
            to="/recommendations"
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
          >
            View AI Recommendations
          </Link>
        </div>

        {/* Question-by-question Breakdown */}
        <div className="space-y-4">
          {result.reviews.map((rev, idx) => {
            const optionMap = {
              A: rev.option_a,
              B: rev.option_b,
              C: rev.option_c,
              D: rev.option_d,
            };
            return (
              <div
                key={rev.question_id}
                className={`bg-white rounded-2xl p-6 border shadow-sm ${
                  rev.is_correct ? 'border-emerald-200' : 'border-rose-200'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <h3 className="text-base font-bold text-slate-900">
                    {idx + 1}. {rev.question_text}
                  </h3>
                  {rev.is_correct ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Correct
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 text-rose-700 text-xs font-bold shrink-0">
                      <XCircle className="w-3.5 h-3.5" /> Incorrect
                    </span>
                  )}
                </div>

                <div className="mt-4 grid sm:grid-cols-2 gap-2.5">
                  {['A', 'B', 'C', 'D'].map((key) => {
                    const isCorrectOpt = rev.correct_answer === key;
                    const isSelectedOpt = rev.selected_answer === key;
                    let cls = 'border-slate-200 bg-slate-50/50 text-slate-700';
                    if (isCorrectOpt) cls = 'border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold';
                    else if (isSelectedOpt && !rev.is_correct)
                      cls = 'border-rose-400 bg-rose-50 text-rose-900';
                    return (
                      <div key={key} className={`p-3 rounded-xl border text-xs ${cls}`}>
                        <span className="font-bold mr-2">{key}.</span>
                        {optionMap[key]}
                        {isCorrectOpt && <span className="ml-2 text-emerald-700">(Correct)</span>}
                        {isSelectedOpt && !isCorrectOpt && (
                          <span className="ml-2 text-rose-700">(Your Answer)</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700">
                  <strong className="text-slate-900">Explanation: </strong>
                  {rev.explanation}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </DashboardLayout>
  );
}
