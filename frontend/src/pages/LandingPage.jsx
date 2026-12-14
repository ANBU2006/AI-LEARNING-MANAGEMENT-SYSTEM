import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Bot,
  BrainCircuit,
  CheckCircle2,
  GraduationCap,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LandingPage() {
  const { user } = useAuth();

  const dashboardPath =
    user?.role === 'admin'
      ? '/admin/dashboard'
      : user?.role === 'teacher'
      ? '/teacher/dashboard'
      : '/dashboard';

  const features = [
    {
      icon: Bot,
      title: 'RAG AI Study Assistant',
      desc: 'Ask questions directly from teacher-uploaded PDF materials using Sentence Transformers, FAISS vector search, and Gemini.',
      color: 'bg-indigo-50 text-indigo-600',
    },
    {
      icon: BrainCircuit,
      title: 'AI Quiz Generator',
      desc: 'Generate adaptive multiple-choice quizzes by topic and difficulty with instant grading and clear explanations.',
      color: 'bg-blue-50 text-blue-600',
    },
    {
      icon: Sparkles,
      title: 'Personalized Recommendations',
      desc: 'Analyzes real quiz scores and lesson progress to pinpoint weak topics and suggest exact next lessons.',
      color: 'bg-purple-50 text-purple-600',
    },
    {
      icon: BarChart3,
      title: 'Performance Analytics',
      desc: 'Interactive Chart.js visualizations tracking weekly activity, topic mastery, and score improvement trends.',
      color: 'bg-emerald-50 text-emerald-600',
    },
    {
      icon: BookOpen,
      title: 'Structured Course Modules',
      desc: '8 computer science categories with step-by-step lessons, resume-where-you-left-off, and completion tracking.',
      color: 'bg-amber-50 text-amber-600',
    },
    {
      icon: ShieldCheck,
      title: 'Role-Based Dashboards',
      desc: 'Dedicated portals for Students, Teachers (with PDF ingestion), and Administrators (with approval workflows).',
      color: 'bg-rose-50 text-rose-600',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-sm">
              <GraduationCap className="w-5 h-5" />
            </div>
            <span className="font-bold text-xl tracking-tight">AI-LMS</span>
          </Link>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to={dashboardPath}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition shadow-sm"
              >
                Go to Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100 transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition shadow-sm"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-indigo-50/70 via-white to-slate-50 pt-16 pb-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-100 text-indigo-700 text-xs font-semibold mb-6">
            <Sparkles className="w-3.5 h-3.5" />
            Powered by Google Gemini, LangChain RAG & FAISS
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 max-w-4xl mx-auto leading-tight">
            Personalized Learning Driven by{' '}
            <span className="bg-gradient-to-r from-indigo-600 to-blue-600 bg-clip-text text-transparent">
              Real-Time AI Intelligence
            </span>
          </h1>
          <p className="text-lg text-slate-600 max-w-2xl mx-auto mt-6">
            Master Computer Science and Engineering with an AI tutor grounded in your course PDFs,
            instant AI-generated quizzes, and adaptive learning paths tailored to your strengths and weak topics.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 mt-8">
            <Link
              to={user ? dashboardPath : '/register'}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700 transition shadow-md shadow-indigo-200"
            >
              {user ? 'Open My Workspace' : 'Start Learning Free'}
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 transition"
            >
              Sign In with Demo Account
            </Link>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-6 text-sm text-slate-500">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Grounded PDF Q&A
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Adaptive Topic Analytics
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Student, Teacher & Admin Portals
            </span>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-slate-900">Everything Needed for Smarter Education</h2>
          <p className="text-slate-600 mt-2">
            Built with React, FastAPI, MySQL, FAISS vector search, and Google Gemini.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm hover:shadow-md transition"
              >
                <div className={`w-11 h-11 rounded-xl ${f.color} flex items-center justify-center mb-4`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">{f.title}</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-8 text-center text-sm text-slate-500">
        AI-Based Personalized Learning Management System (AI-LMS)
      </footer>
    </div>
  );
}
