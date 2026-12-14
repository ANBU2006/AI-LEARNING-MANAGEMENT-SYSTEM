import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Bot,
  FileText,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { aiAPI, coursesAPI } from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatDateTime } from '../utils/constants';

export default function AIChatbotPage() {
  const [searchParams] = useSearchParams();
  const { addToast } = useToast();
  const bottomRef = useRef(null);

  const [courses, setCourses] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState(searchParams.get('courseId') || '');
  const [mode, setMode] = useState('rag'); // 'rag' | 'general'
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    const init = async () => {
      try {
        const [cRes, sRes] = await Promise.all([coursesAPI.list(), aiAPI.listSessions()]);
        setCourses(cRes.data);
        setSessions(sRes.data);
        if (!searchParams.get('courseId') && cRes.data.length > 0) {
          setSelectedCourseId(String(cRes.data[0].id));
        }
        if (sRes.data.length > 0) {
          selectSession(sRes.data[0]);
        }
      } catch {
        addToast('Failed to load chat workspace.', 'error');
      }
    };
    init();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const selectSession = async (session) => {
    setActiveSessionId(session.id);
    setMode(session.mode || 'rag');
    if (session.course_id) setSelectedCourseId(String(session.course_id));
    setLoadingHistory(true);
    try {
      const { data } = await aiAPI.getHistory(session.id);
      setMessages(data);
    } catch {
      addToast('Failed to load chat history.', 'error');
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleNewSession = async () => {
    try {
      const { data } = await aiAPI.createSession({
        course_id: selectedCourseId ? Number(selectedCourseId) : null,
        mode,
        title: mode === 'rag' ? 'Course PDF Study Session' : 'General AI Study Session',
      });
      setSessions((prev) => [data, ...prev]);
      setActiveSessionId(data.id);
      setMessages([]);
    } catch {
      addToast('Could not create a new session.', 'error');
    }
  };

  const handleDeleteSession = async (sessionId, e) => {
    e.stopPropagation();
    try {
      await aiAPI.deleteSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (activeSessionId === sessionId) {
        setActiveSessionId(null);
        setMessages([]);
      }
    } catch {
      addToast('Failed to delete session.', 'error');
    }
  };

  const handleSend = async (customPrompt) => {
    const text = (customPrompt ?? input).trim();
    if (!text || sending) return;
    if (mode === 'rag' && !selectedCourseId) {
      addToast('Select a course first for RAG material Q&A.', 'error');
      return;
    }

    if (!customPrompt) setInput('');
    const optimisticUser = {
      id: `temp-${Date.now()}`,
      role: 'user',
      message: text,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setSending(true);

    try {
      const { data } = await aiAPI.chat({
        session_id: activeSessionId,
        course_id: selectedCourseId ? Number(selectedCourseId) : null,
        mode,
        message: text,
      });

      if (!activeSessionId) {
        setActiveSessionId(data.session_id);
        const sRes = await aiAPI.listSessions();
        setSessions(sRes.data);
      }

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUser.id),
        data.user_message,
        data.assistant_message,
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
      addToast(err.response?.data?.detail || 'AI assistant could not respond.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleSummarizeCourse = async () => {
    if (!selectedCourseId) {
      addToast('Select a course with uploaded PDFs to summarize.', 'error');
      return;
    }
    setSending(true);
    try {
      const { data } = await aiAPI.summarize({ course_id: Number(selectedCourseId) });
      const summaryText = `**Summary: ${data.title}**\n\n${data.summary}\n\n**Key Takeaways:**\n${data.key_points
        .map((p) => `• ${p}`)
        .join('\n')}`;
      setMessages((prev) => [
        ...prev,
        {
          id: `sum-${Date.now()}`,
          role: 'assistant',
          message: summaryText,
          created_at: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      addToast(err.response?.data?.detail || 'No processed PDFs available to summarize.', 'error');
    } finally {
      setSending(false);
    }
  };

  const quickPrompts = [
    'Explain this topic in simple language with an example',
    'Generate concise revision short notes',
    'Give me a practical code example',
    'What are the key concepts covered in the uploaded material?',
  ];

  return (
    <DashboardLayout title="AI Learning Assistant">
      <div className="grid lg:grid-cols-4 gap-5 h-[calc(100vh-8.5rem)] min-h-[560px]">
        {/* Left Sidebar: Sessions */}
        <div className="lg:col-span-1 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <button
              onClick={handleNewSession}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition shadow-sm"
            >
              <MessageSquarePlus className="w-4 h-4" /> New Chat
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 mb-1">
              Conversation History
            </p>
            {sessions.length === 0 ? (
              <p className="text-xs text-slate-400 px-2 py-4">No previous sessions yet.</p>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  onClick={() => selectSession(s)}
                  className={`group flex items-center justify-between gap-2 p-2.5 rounded-xl cursor-pointer transition ${
                    activeSessionId === s.id
                      ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                      : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{s.title}</p>
                    <p className="text-[10px] text-slate-400 uppercase">{s.mode}</p>
                  </div>
                  <button
                    onClick={(e) => handleDeleteSession(s.id, e)}
                    className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-600 p-1"
                    aria-label="Delete session"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Main Chat Panel */}
        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex flex-col overflow-hidden">
          {/* Controls Header */}
          <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setMode('rag')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  mode === 'rag'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> Ask Uploaded Course Materials (RAG)
              </button>
              <button
                onClick={() => setMode('general')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  mode === 'general'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" /> General AI Learning Assistance
              </button>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium bg-white max-w-[220px]"
              >
                <option value="">Select Course Context</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
              {mode === 'rag' && (
                <button
                  onClick={handleSummarizeCourse}
                  disabled={sending || !selectedCourseId}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 disabled:opacity-50"
                >
                  <BookOpen className="w-3.5 h-3.5" /> Summarize PDFs
                </button>
              )}
            </div>
          </div>

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {loadingHistory ? (
              <div className="flex items-center justify-center h-full">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
                  <Bot className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  {mode === 'rag'
                    ? 'Ask Questions About Uploaded Course PDFs'
                    : 'General AI Learning & Coding Tutor'}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {mode === 'rag'
                    ? 'Your question is embedded with Sentence Transformers, matched in FAISS, and answered strictly from course PDFs with source citations.'
                    : 'Ask for intuitive concept explanations, programming help, or concise revision notes.'}
                </p>
                <div className="grid sm:grid-cols-2 gap-2 mt-5 w-full">
                  {quickPrompts.map((qp) => (
                    <button
                      key={qp}
                      onClick={() => handleSend(qp)}
                      className="text-left p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 text-xs text-slate-700 transition"
                    >
                      {qp}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => {
                const isUser = m.role === 'user';
                return (
                  <div
                    key={m.id}
                    className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0 mt-1">
                        <Bot className="w-4 h-4" />
                      </div>
                    )}
                    <div className={`max-w-[80%] space-y-2 ${isUser ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`px-4 py-3 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed ${
                          isUser
                            ? 'bg-indigo-600 text-white rounded-br-sm'
                            : 'bg-slate-100 text-slate-800 rounded-bl-sm'
                        }`}
                      >
                        {m.message}
                      </div>

                      {/* RAG Source Citations */}
                      {!isUser && m.sources_json && m.sources_json.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {m.sources_json.map((src, i) => (
                            <span
                              key={i}
                              title={src.snippet}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-[11px] font-medium text-indigo-700"
                            >
                              <FileText className="w-3 h-3" />
                              {src.file_name} (p.{src.page})
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="text-[10px] text-slate-400 px-1">
                        {formatDateTime(m.created_at)}
                      </p>
                    </div>
                    {isUser && (
                      <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-1">
                        <User className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {sending && (
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="px-4 py-3 rounded-2xl bg-slate-100 text-slate-500 text-xs flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                  {mode === 'rag' ? 'Searching course PDFs & synthesizing answer...' : 'Thinking...'}
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-4 border-t border-slate-100 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                mode === 'rag'
                  ? 'Ask a question about the selected course PDFs...'
                  : 'Ask anything about concepts, examples, or code...'
              }
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
