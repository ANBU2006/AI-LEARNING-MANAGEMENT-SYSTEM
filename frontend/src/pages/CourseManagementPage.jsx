import { useEffect, useState } from 'react';
import {
  BookOpen,
  Edit3,
  FilePlus2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { aiAPI, coursesAPI, lessonsAPI, quizzesAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ErrorBanner, LoadingSpinner } from '../components/UI';
import { COURSE_CATEGORIES, DIFFICULTY_LEVELS } from '../utils/constants';

export default function CourseManagementPage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [lessons, setLessons] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Course Form State
  const [editingCourseId, setEditingCourseId] = useState(null);
  const [courseForm, setCourseForm] = useState({
    title: '',
    description: '',
    category: COURSE_CATEGORIES[0],
    difficulty: 'Beginner',
    duration: '4 weeks',
    thumbnail: '',
  });

  // Lesson Form State
  const [lessonForm, setLessonForm] = useState({
    title: '',
    topic: '',
    content: '',
    video_url: '',
    lesson_order: 1,
    duration_minutes: 20,
  });

  // Manual Quiz Form State
  const [manualQuiz, setManualQuiz] = useState({
    title: '',
    topic: '',
    difficulty: 'Beginner',
    time_limit_minutes: 15,
    question_text: '',
    option_a: '',
    option_b: '',
    option_c: '',
    option_d: '',
    correct_answer: 'A',
    explanation: '',
  });

  const loadCourses = async () => {
    setLoading(true);
    setError('');
    try {
      const params = user?.role === 'teacher' ? { mine: true } : {};
      const { data } = await coursesAPI.list(params);
      setCourses(data);
      if (data.length > 0 && !selectedCourse) {
        selectCourse(data[0]);
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load courses.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCourses();
  }, []);

  const selectCourse = async (course) => {
    setSelectedCourse(course);
    try {
      const [lRes, qRes] = await Promise.all([
        coursesAPI.lessons(course.id),
        coursesAPI.quizzes(course.id),
      ]);
      setLessons(lRes.data);
      setQuizzes(qRes.data);
      setLessonForm((prev) => ({ ...prev, lesson_order: lRes.data.length + 1 }));
    } catch {
      addToast('Failed to load course lessons/quizzes.', 'error');
    }
  };

  const handleSaveCourse = async (e) => {
    e.preventDefault();
    try {
      if (editingCourseId) {
        const { data } = await coursesAPI.update(editingCourseId, courseForm);
        setCourses((prev) => prev.map((c) => (c.id === editingCourseId ? data : c)));
        if (selectedCourse?.id === editingCourseId) setSelectedCourse(data);
        addToast('Course updated.', 'success');
      } else {
        const { data } = await coursesAPI.create(courseForm);
        setCourses((prev) => [data, ...prev]);
        selectCourse(data);
        addToast('Course created!', 'success');
      }
      setEditingCourseId(null);
      setCourseForm({
        title: '',
        description: '',
        category: COURSE_CATEGORIES[0],
        difficulty: 'Beginner',
        duration: '4 weeks',
        thumbnail: '',
      });
    } catch (err) {
      addToast(err.response?.data?.detail || 'Failed to save course.', 'error');
    }
  };

  const handleEditCourse = (c) => {
    setEditingCourseId(c.id);
    setCourseForm({
      title: c.title,
      description: c.description,
      category: c.category,
      difficulty: c.difficulty,
      duration: c.duration,
      thumbnail: c.thumbnail || '',
    });
  };

  const handleDeleteCourse = async (courseId) => {
    if (!window.confirm('Delete this course and all its lessons, PDFs, and quizzes?')) return;
    try {
      await coursesAPI.remove(courseId);
      const remaining = courses.filter((c) => c.id !== courseId);
      setCourses(remaining);
      if (selectedCourse?.id === courseId) {
        setSelectedCourse(remaining[0] || null);
      }
      addToast('Course deleted.', 'success');
    } catch (err) {
      addToast(err.response?.data?.detail || 'Could not delete course.', 'error');
    }
  };

  const handleAddLesson = async (e) => {
    e.preventDefault();
    if (!selectedCourse) return;
    try {
      const { data } = await lessonsAPI.create({
        ...lessonForm,
        course_id: selectedCourse.id,
        lesson_order: Number(lessonForm.lesson_order),
        duration_minutes: Number(lessonForm.duration_minutes),
        video_url: lessonForm.video_url || null,
      });
      setLessons((prev) => [...prev, data]);
      setLessonForm({
        title: '',
        topic: '',
        content: '',
        video_url: '',
        lesson_order: lessons.length + 2,
        duration_minutes: 20,
      });
      addToast('Lesson added!', 'success');
    } catch (err) {
      addToast(err.response?.data?.detail || 'Could not add lesson.', 'error');
    }
  };

  const handleDeleteLesson = async (lessonId) => {
    try {
      await lessonsAPI.remove(lessonId);
      setLessons((prev) => prev.filter((l) => l.id !== lessonId));
      addToast('Lesson removed.', 'info');
    } catch {
      addToast('Could not delete lesson.', 'error');
    }
  };

  const handleCreateManualQuiz = async (e) => {
    e.preventDefault();
    if (!selectedCourse) return;
    try {
      const { data } = await quizzesAPI.createManual({
        course_id: selectedCourse.id,
        title: manualQuiz.title,
        topic: manualQuiz.topic,
        difficulty: manualQuiz.difficulty,
        time_limit_minutes: Number(manualQuiz.time_limit_minutes),
        questions: [
          {
            question_text: manualQuiz.question_text,
            option_a: manualQuiz.option_a,
            option_b: manualQuiz.option_b,
            option_c: manualQuiz.option_c,
            option_d: manualQuiz.option_d,
            correct_answer: manualQuiz.correct_answer,
            explanation: manualQuiz.explanation,
            difficulty: manualQuiz.difficulty,
          },
        ],
      });
      setQuizzes((prev) => [data, ...prev]);
      setManualQuiz({
        title: '',
        topic: '',
        difficulty: 'Beginner',
        time_limit_minutes: 15,
        question_text: '',
        option_a: '',
        option_b: '',
        option_c: '',
        option_d: '',
        correct_answer: 'A',
        explanation: '',
      });
      addToast('Manual quiz created!', 'success');
    } catch (err) {
      addToast(err.response?.data?.detail || 'Failed to create manual quiz.', 'error');
    }
  };

  const handleQuickAIQuiz = async () => {
    if (!selectedCourse) return;
    const topic = window.prompt('Enter topic for AI-generated quiz:', selectedCourse.category);
    if (!topic) return;
    try {
      await aiAPI.generateQuiz({
        course_id: selectedCourse.id,
        topic,
        difficulty: selectedCourse.difficulty,
        num_questions: 5,
      });
      const qRes = await coursesAPI.quizzes(selectedCourse.id);
      setQuizzes(qRes.data);
      addToast('AI Quiz generated and added to course!', 'success');
    } catch (err) {
      addToast(err.response?.data?.detail || 'AI Quiz generation failed.', 'error');
    }
  };

  if (loading) {
    return (
      <DashboardLayout title="Course Management">
        <LoadingSpinner size="lg" label="Loading course management..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="Course Management">
      <div className="space-y-6">
        <ErrorBanner message={error} onRetry={loadCourses} />

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Create / Edit Course Form */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm h-fit">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-4">
              <FilePlus2 className="w-4 h-4 text-indigo-600" />
              {editingCourseId ? 'Edit Course' : 'Create New Course'}
            </h3>
            <form onSubmit={handleSaveCourse} className="space-y-3.5">
              <input
                type="text"
                required
                placeholder="Course Title"
                value={courseForm.title}
                onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <textarea
                required
                rows={3}
                placeholder="Course Description"
                value={courseForm.description}
                onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <select
                value={courseForm.category}
                onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {COURSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={courseForm.difficulty}
                  onChange={(e) => setCourseForm({ ...courseForm, difficulty: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {DIFFICULTY_LEVELS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Duration (e.g. 6 weeks)"
                  value={courseForm.duration}
                  onChange={(e) => setCourseForm({ ...courseForm, duration: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <input
                type="url"
                placeholder="Thumbnail URL (optional)"
                value={courseForm.thumbnail}
                onChange={(e) => setCourseForm({ ...courseForm, thumbnail: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
                >
                  {editingCourseId ? 'Save Changes' : 'Create Course'}
                </button>
                {editingCourseId && (
                  <button
                    type="button"
                    onClick={() => setEditingCourseId(null)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Courses List & Selected Course Builder */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-indigo-600" />
                Managed Courses ({courses.length})
              </h3>
              <div className="space-y-2.5 max-h-72 overflow-y-auto">
                {courses.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => selectCourse(c)}
                    className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition ${
                      selectedCourse?.id === c.id
                        ? 'border-indigo-600 bg-indigo-50/60'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 truncate">{c.title}</p>
                      <p className="text-xs text-slate-500">
                        {c.category} • {c.difficulty} • {c.lesson_count} lessons
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEditCourse(c);
                        }}
                        className="p-2 rounded-lg text-slate-500 hover:bg-white hover:text-indigo-600"
                        title="Edit course"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCourse(c.id);
                        }}
                        className="p-2 rounded-lg text-slate-500 hover:bg-white hover:text-rose-600"
                        title="Delete course"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {selectedCourse && (
              <>
                {/* Lessons Builder */}
                <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm space-y-5">
                  <h3 className="text-base font-bold text-slate-900">
                    Lessons for "{selectedCourse.title}"
                  </h3>

                  <div className="space-y-2">
                    {lessons.map((l) => (
                      <div
                        key={l.id}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-800">
                            {l.lesson_order}. {l.title}
                          </p>
                          <p className="text-xs text-slate-500">
                            Topic: {l.topic} • {l.duration_minutes} mins
                          </p>
                        </div>
                        <button
                          onClick={() => handleDeleteLesson(l.id)}
                          className="text-slate-400 hover:text-rose-600 p-1.5"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleAddLesson} className="pt-4 border-t border-slate-100 space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Add New Lesson
                    </p>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        placeholder="Lesson Title"
                        value={lessonForm.title}
                        onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Topic (e.g. SQL Joins)"
                        value={lessonForm.topic}
                        onChange={(e) => setLessonForm({ ...lessonForm, topic: e.target.value })}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>
                    <textarea
                      required
                      rows={3}
                      placeholder="Lesson Content / Notes"
                      value={lessonForm.content}
                      onChange={(e) => setLessonForm({ ...lessonForm, content: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                    <div className="grid grid-cols-3 gap-3">
                      <input
                        type="url"
                        placeholder="Video URL (optional)"
                        value={lessonForm.video_url}
                        onChange={(e) => setLessonForm({ ...lessonForm, video_url: e.target.value })}
                        className="col-span-3 sm:col-span-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                      <input
                        type="number"
                        min={1}
                        placeholder="Order"
                        value={lessonForm.lesson_order}
                        onChange={(e) =>
                          setLessonForm({ ...lessonForm, lesson_order: e.target.value })
                        }
                        className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                      <input
                        type="number"
                        min={1}
                        placeholder="Minutes"
                        value={lessonForm.duration_minutes}
                        onChange={(e) =>
                          setLessonForm({ ...lessonForm, duration_minutes: e.target.value })
                        }
                        className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                    >
                      <Plus className="w-4 h-4" /> Add Lesson
                    </button>
                  </form>
                </div>

                {/* Quizzes Builder */}
                <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      Quizzes ({quizzes.length})
                    </h3>
                    <button
                      type="button"
                      onClick={handleQuickAIQuiz}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-50 text-purple-700 text-xs font-semibold hover:bg-purple-100"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Quick Generate AI Quiz
                    </button>
                  </div>

                  <form onSubmit={handleCreateManualQuiz} className="space-y-3 pt-2 border-t border-slate-100">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Create Manual Quiz
                    </p>
                    <div className="grid sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        required
                        placeholder="Quiz Title"
                        value={manualQuiz.title}
                        onChange={(e) => setManualQuiz({ ...manualQuiz, title: e.target.value })}
                        className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Topic"
                        value={manualQuiz.topic}
                        onChange={(e) => setManualQuiz({ ...manualQuiz, topic: e.target.value })}
                        className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                      <select
                        value={manualQuiz.difficulty}
                        onChange={(e) =>
                          setManualQuiz({ ...manualQuiz, difficulty: e.target.value })
                        }
                        className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                      >
                        {DIFFICULTY_LEVELS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      required
                      placeholder="Question Text"
                      value={manualQuiz.question_text}
                      onChange={(e) =>
                        setManualQuiz({ ...manualQuiz, question_text: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      {['a', 'b', 'c', 'd'].map((k) => (
                        <input
                          key={k}
                          type="text"
                          required
                          placeholder={`Option ${k.toUpperCase()}`}
                          value={manualQuiz[`option_${k}`]}
                          onChange={(e) =>
                            setManualQuiz({ ...manualQuiz, [`option_${k}`]: e.target.value })
                          }
                          className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                        />
                      ))}
                    </div>
                    <div className="grid sm:grid-cols-3 gap-3">
                      <select
                        value={manualQuiz.correct_answer}
                        onChange={(e) =>
                          setManualQuiz({ ...manualQuiz, correct_answer: e.target.value })
                        }
                        className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                      >
                        <option value="A">Correct: A</option>
                        <option value="B">Correct: B</option>
                        <option value="C">Correct: C</option>
                        <option value="D">Correct: D</option>
                      </select>
                      <input
                        type="text"
                        required
                        placeholder="Answer Explanation"
                        value={manualQuiz.explanation}
                        onChange={(e) =>
                          setManualQuiz({ ...manualQuiz, explanation: e.target.value })
                        }
                        className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                    >
                      Save Manual Quiz
                    </button>
                  </form>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
