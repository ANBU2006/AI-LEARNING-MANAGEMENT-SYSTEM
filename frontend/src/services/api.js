import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('ailms_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const isAuthRoute = error.config?.url?.includes('/auth/login');
      if (!isAuthRoute) {
        localStorage.removeItem('ailms_token');
        localStorage.removeItem('ailms_user');
      }
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  logout: () => api.post('/auth/logout'),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (data) => api.post('/auth/reset-password', data),
  me: () => api.get('/auth/me'),
  updateProfile: (data) => api.put('/auth/me', data),
};

export const coursesAPI = {
  list: (params) => api.get('/courses', { params }),
  get: (id) => api.get(`/courses/${id}`),
  create: (data) => api.post('/courses', data),
  update: (id, data) => api.put(`/courses/${id}`, data),
  remove: (id) => api.delete(`/courses/${id}`),
  lessons: (id) => api.get(`/courses/${id}/lessons`),
  quizzes: (id) => api.get(`/courses/${id}/quizzes`),
  students: (id) => api.get(`/courses/${id}/students`),
};

export const enrollmentsAPI = {
  enroll: (course_id) => api.post('/enrollments', { course_id }),
  myCourses: () => api.get('/enrollments/my-courses'),
  progress: (enrollmentId) => api.get(`/enrollments/${enrollmentId}/progress`),
};

export const lessonsAPI = {
  create: (data) => api.post('/lessons', data),
  update: (id, data) => api.put(`/lessons/${id}`, data),
  remove: (id) => api.delete(`/lessons/${id}`),
  complete: (id) => api.post(`/lessons/${id}/complete`),
};

export const documentsAPI = {
  upload: (courseId, file) => {
    const formData = new FormData();
    formData.append('course_id', courseId);
    formData.append('file', file);
    return api.post('/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  byCourse: (courseId) => api.get(`/documents/course/${courseId}`),
  status: (docId) => api.get(`/documents/${docId}/status`),
  downloadUrl: (docId) => `${API_BASE_URL}/documents/${docId}/download`,
  downloadBlob: (docId) => api.get(`/documents/${docId}/download`, { responseType: 'blob' }),
  remove: (docId) => api.delete(`/documents/${docId}`),
};

export const aiAPI = {
  createSession: (data) => api.post('/ai/chat/sessions', data),
  listSessions: () => api.get('/ai/chat/sessions'),
  getHistory: (sessionId) => api.get(`/ai/chat/history/${sessionId}`),
  deleteSession: (sessionId) => api.delete(`/ai/chat/sessions/${sessionId}`),
  chat: (data) => api.post('/ai/chat', data),
  summarize: (data) => api.post('/ai/summarize', data),
  generateQuiz: (data) => api.post('/ai/generate-quiz', data),
};

export const quizzesAPI = {
  createManual: (data) => api.post('/quizzes', data),
  byCourse: (courseId) => api.get(`/quizzes/course/${courseId}`),
  getForAttempt: (quizId) => api.get(`/quizzes/${quizId}`),
  submit: (data) => api.post('/quizzes/submit', data),
  history: () => api.get('/quizzes/history'),
  attemptDetail: (attemptId) => api.get(`/quizzes/attempt/${attemptId}`),
  remove: (quizId) => api.delete(`/quizzes/${quizId}`),
};

export const recommendationsAPI = {
  list: () => api.get('/recommendations'),
  generate: () => api.post('/recommendations/generate'),
  markRead: (id) => api.patch(`/recommendations/${id}/read`),
};

export const analyticsAPI = {
  student: () => api.get('/analytics/student'),
  course: (courseId) => api.get(`/analytics/course/${courseId}`),
  admin: () => api.get('/analytics/admin'),
};

export const adminAPI = {
  users: (params) => api.get('/admin/users', { params }),
  updateUserStatus: (userId, account_status) =>
    api.patch(`/admin/users/${userId}/status`, { account_status }),
  courses: () => api.get('/admin/courses'),
  activity: (limit = 50) => api.get('/admin/activity', { params: { limit } }),
};

export const goalsAPI = {
  list: () => api.get('/goals'),
  create: (data) => api.post('/goals', data),
  update: (id, data) => api.patch(`/goals/${id}`, data),
  remove: (id) => api.delete(`/goals/${id}`),
};

export default api;
