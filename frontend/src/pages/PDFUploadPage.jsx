import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  Trash2,
  XCircle,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { coursesAPI, documentsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ErrorBanner, LoadingSpinner } from '../components/UI';
import { formatBytes, formatDateTime } from '../utils/constants';

export default function PDFUploadPage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [courses, setCourses] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [documents, setDocuments] = useState([]);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      try {
        const params = user?.role === 'teacher' ? { mine: true } : {};
        const { data } = await coursesAPI.list(params);
        setCourses(data);
        if (data.length > 0) {
          setSelectedCourseId(String(data[0].id));
        }
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load courses.');
      } finally {
        setLoading(false);
      }
    };
    init();
  }, []);

  const loadDocs = async (courseId) => {
    if (!courseId) return;
    try {
      const { data } = await documentsAPI.byCourse(courseId);
      setDocuments(data);
    } catch {
      setDocuments([]);
    }
  };

  useEffect(() => {
    if (selectedCourseId) loadDocs(selectedCourseId);
  }, [selectedCourseId]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedCourseId || !file) {
      addToast('Select a course and a PDF file.', 'error');
      return;
    }
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      addToast('Only .pdf files are allowed.', 'error');
      return;
    }

    setUploading(true);
    try {
      const { data } = await documentsAPI.upload(selectedCourseId, file);
      setDocuments((prev) => [data, ...prev]);
      setFile(null);
      if (data.processing_status === 'completed') {
        addToast(
          `Uploaded & indexed ${data.chunk_count} RAG chunks into FAISS!`,
          'success'
        );
      } else {
        addToast(
          `Uploaded, but indexing status: ${data.processing_status}. ${data.error_message || ''}`,
          'error'
        );
      }
    } catch (err) {
      addToast(err.response?.data?.detail || 'PDF upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (docId) => {
    try {
      await documentsAPI.remove(docId);
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      addToast('Document removed from course and FAISS vector index.', 'info');
    } catch (err) {
      addToast(err.response?.data?.detail || 'Failed to delete document.', 'error');
    }
  };

  if (loading) {
    return (
      <DashboardLayout title="PDF Materials & RAG Indexing">
        <LoadingSpinner size="lg" label="Loading document manager..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="PDF Materials & RAG Indexing">
      <div className="space-y-6">
        <ErrorBanner message={error} />

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Upload Panel */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm h-fit">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-2">
              <FileUp className="w-5 h-5 text-indigo-600" />
              Upload Course PDF
            </h3>
            <p className="text-xs text-slate-500 mb-5">
              PDFs are parsed via PyPDF, chunked with LangChain, embedded with Sentence Transformers,
              and stored in FAISS for the AI Chatbot.
            </p>

            <form onSubmit={handleUpload} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Course
                </label>
                <select
                  value={selectedCourseId}
                  onChange={(e) => setSelectedCourseId(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="">Select course...</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <label className="block border-2 border-dashed border-slate-300 hover:border-indigo-400 rounded-2xl p-6 text-center cursor-pointer transition bg-slate-50/50">
                <FileText className="w-8 h-8 text-indigo-500 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">
                  {file ? file.name : 'Click to select a PDF file'}
                </p>
                <p className="text-xs text-slate-400 mt-1">Max 20 MB • .pdf only</p>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>

              <button
                type="submit"
                disabled={uploading || !file}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition disabled:opacity-50"
              >
                {uploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Extracting & Indexing...
                  </>
                ) : (
                  <>
                    <FileUp className="w-4 h-4" /> Upload & Index PDF
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Uploaded Documents List */}
          <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">
              Uploaded Study Materials ({documents.length})
            </h3>
            {documents.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                No PDF materials uploaded for this course yet.
              </p>
            ) : (
              <div className="space-y-3">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-4 rounded-xl border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/40"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{doc.file_name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {formatBytes(doc.file_size)} • Uploaded {formatDateTime(doc.upload_date)} •{' '}
                        <strong>{doc.chunk_count}</strong> vector chunks
                      </p>
                      {doc.error_message && (
                        <p className="text-xs text-rose-600 mt-1">{doc.error_message}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {doc.processing_status === 'completed' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Indexed
                        </span>
                      ) : doc.processing_status === 'failed' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-xs font-semibold">
                          <XCircle className="w-3.5 h-3.5" /> Failed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-semibold">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> {doc.processing_status}
                        </span>
                      )}

                      <button
                        onClick={() => handleDelete(doc.id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                        title="Delete PDF"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
