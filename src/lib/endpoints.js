/**
 * نداءات الـ API بالاسم — الصفحات بتستعمل الدوال دي بدل ما تتعامل مع fetch.
 * كل دالة بترجع شكل الـ API زي ما هو؛ التحويل لشكل الصفحة في adapters.js.
 */

import { api } from './api.js';
import { saveSession, clearSession, getSession } from './session.js';

/* ============ المصادقة ============ */

export async function login({ email, password }) {
  const data = await api.post('/api/auth/login', { email, password }, { auth: false });
  const profile = await withToken(data.session.access_token, () => api.get('/api/auth/me'));
  const session = { ...data.session, user: profile.user };
  saveSession(session);
  return session;
}

export async function register({ email, password, name, handle, role, university }) {
  const body = { email, password, name, role };
  if (handle) body.handle = handle;
  if (university) body.university = university;
  const data = await api.post('/api/auth/register', body, { auth: false });
  const profile = await withToken(data.session.access_token, () => api.get('/api/auth/me'));
  const session = { ...data.session, user: profile.user };
  saveSession(session);
  return session;
}

/** نداء بتوكن لسه مش متسجل في التخزين (بعد التسجيل/الدخول مباشرة). */
async function withToken(token, fn) {
  const previous = getSession();
  saveSession({ access_token: token });
  try {
    return await fn();
  } finally {
    if (previous) saveSession(previous);
  }
}

export async function logout() {
  try {
    await api.post('/api/auth/logout', undefined);
  } catch {
    // حتى لو السيرفر مش متاح، الجلسة المحلية بتتمسح
  }
  clearSession();
}

export const me = () => api.get('/api/auth/me');

/* ============ بنك المسائل ============ */

export const listProblems = (params = {}) => {
  const qs = new URLSearchParams({ limit: '100', ...params }).toString();
  return api.get(`/api/problems?${qs}`);
};

export const getProblem = (slug) => api.get(`/api/problems/${encodeURIComponent(slug)}`);

/* ============ التسليمات ============ */

export const submitSolution = (payload) => api.post('/api/submissions', payload);

export const getSubmission = (id) => api.get(`/api/submissions/${encodeURIComponent(id)}`);

export const mySubmissions = (limit = 100) => api.get(`/api/submissions/mine?limit=${limit}`);

export const requestCodeReview = (submissionId) =>
  api.post(`/api/submissions/${encodeURIComponent(submissionId)}/review`, {});

/* ============ المسابقات ============ */

export const listContests = () => api.get('/api/contests');

export const getContest = (slug) => api.get(`/api/contests/${encodeURIComponent(slug)}`);

export const getScoreboard = (slug) => api.get(`/api/contests/${encodeURIComponent(slug)}/scoreboard`);

export const getContestFeed = (slug) => api.get(`/api/contests/${encodeURIComponent(slug)}/feed`);

/* ============ الفرق والترتيب ============ */

export const myTeam = () => api.get('/api/teams/mine');

export const leaderboard = () => api.get('/api/leaderboard');

/* ============ قدرات السيرفر ============ */

export const features = () => api.get('/api/features', { auth: false });
