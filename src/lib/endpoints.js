/**
 * «اللي بعدها» من جراف المعرفة: مسائل نفس الموضوع الأقرب صعوبةً، ومتطلبات
 * سابقة. مسار عام، من غير توكن.
 */
export async function getGraphNext(slug) {
  return api.get(`/api/graph/next?problem=${encodeURIComponent(slug)}`, { auth: false });
}

/** مسار التعلّم: تقدّمك لكل موضوع + أضعف موضوع + اللي بعده. محتاج تسجيل دخول. */
export const getLearningPath = () => api.get('/api/graph/path');

/**
 * نداءات الـ API بالاسم — الصفحات بتستعمل الدوال دي بدل ما تتعامل مع fetch.
 * كل دالة بترجع شكل الـ API زي ما هو؛ التحويل لشكل الصفحة في adapters.js.
 */

import { api } from './api.js';
import { saveSession, clearSession, getSession } from './session.js';

/* ============ المصادقة ============ */

/**
 * مصادر مذاكرة للموضوع — السيرفر بينادي SerpApi ويخزّن النتيجة في كاش.
 * مسار عام (مفيش بيانات مستخدمين)، فبيتبعت من غير توكن.
 */
export async function getStudyResources(topic, lang = 'en') {
  const query = `topic=${encodeURIComponent(topic)}&lang=${encodeURIComponent(lang)}`;
  return api.get(`/api/resources?${query}`, { auth: false });
}

/** إعادة إرسال رسالة تأكيد الإيميل (بعد رسالة «أكد إيميلك الأول»). */
export const resendConfirmation = (email) =>
  api.post('/api/auth/resend-confirmation', { email }, { auth: Boolean(getSession()?.user) });

export async function login({ email, password, remember = true }) {
  const data = await api.post('/api/auth/login', { email, password }, { auth: false });
  const profile = await withToken(data.session.access_token, () => api.get('/api/auth/me'));
  const session = { ...data.session, user: profile.user };
  saveSession(session, { remember });
  return session;
}

/**
 * إنشاء حساب.
 *
 * السيرفر بيرد `202 { message }` من غير جلسة: الحساب بيتعمل لكنه مقفول لحد ما
 * الإيميل يتأكد. فالدالة بترجع `{ needsEmailConfirmation: true, message }`
 * بدل جلسة، والواجهة بتوري الرسالة وتحوّل لوضع الدخول.
 * لو البيئة رجعت جلسة مع الرد، بترجع `{ needsEmailConfirmation: false, session, user }`.
 *
 * مفيش `role` في الـ body: الحساب بيبدأ student دايمًا، والترقية لـ coach
 * أو admin بأدمن بس من لوحة الإدارة (طلب المدرب بيتم من الملف الشخصي
 * بعد التأكيد — شوف requestCoachRole تحت).
 */
export async function register({ email, password, name, handle, university, remember = true }) {
  const body = { email, password, name };
  if (handle) body.handle = handle;
  if (university) body.university = university;

  const data = await api.post('/api/auth/register', body, { auth: false });

  if (!data?.session?.access_token) {
    return {
      needsEmailConfirmation: true,
      message:
        data?.message ||
        'لو الإيميل ده مش مستخدم قبل كده، اتعمل حسابك وهيوصلك إيميل تأكيد. فعّل الإيميل الأول وبعدها سجّل الدخول.',
    };
  }

  const profile = await withToken(data.session.access_token, () => api.get('/api/auth/me'));
  const session = { ...data.session, user: profile.user };
  saveSession(session, { remember });
  return { needsEmailConfirmation: false, session, user: session.user };
}

/** طلب تفعيل دور مدرب: بيتسجل طلب عند السيرفر، والأدمن هو اللي يوافق. */
export const requestCoachRole = () => api.post('/api/auth/coach-request', {});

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

/**
 * تبنّي جلسة جاهزة جاية من رابط تأكيد الإيميل.
 *
 * Supabase بيرجّع التوكنات في الهاش بعد ما الإيميل يتأكد (`type=signup`)،
 * فبنستخدمها على طول بدل ما نطلب من الطالب يكتب الإيميل والباسورد تاني بعد
 * ما أكّد — وده كان بيخلي اللي بيأكد إيميله يحس إن حسابه مش متسجل.
 */
export async function adoptSession({ access_token, refresh_token, expires_at }) {
  const profile = await withToken(access_token, () => api.get('/api/auth/me'));
  const session = {
    access_token,
    refresh_token: refresh_token ?? null,
    expires_at: expires_at ? Number(expires_at) : null,
    user: profile.user,
  };
  saveSession(session);
  return session;
}

/** نسيت كلمة المرور: السيرفر بيطلب من Supabase يبعت رابط الاستعادة. */
export const requestPasswordReset = (email) =>
  api.post('/api/auth/forgot-password', { email }, { auth: false });

/** تعيين كلمة مرور جديدة بتوكنات رابط الاستعادة اللي Supabase بعتها. */
export const resetPassword = ({ access_token, refresh_token, password }) =>
  api.post('/api/auth/reset-password', { access_token, refresh_token, password }, { auth: false });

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

/**
 * حذف الحساب نهائيًا. السيرفر بيطلب كلمة المرور و`confirm: 'DELETE'`،
 * وبعد نجاح الحذف بنمسح الجلسة من المتصفح.
 */
export async function deleteAccount({ password, confirm }) {
  const data = await api.post('/api/auth/delete-account', { password, confirm });
  clearSession();
  return data;
}

/**
 * كل مسائل البنك — الـ API بيرجّع 100 في الصفحة، فبنقرأ الباقي عشان أي
 * صفحة محتاجة أسماء المسائل تلاقيها كلها مش أول 100 بس. العدد نفسه بييجي
 * من `total` بتاع السيرفر (مصدر واحد)، مش مكتوب هنا.
 */
export async function listAllProblems(params = {}) {
  const first = await listProblems({ limit: 100, offset: 0, ...params });
  const items = [...(first.items ?? [])];
  const total = Number(first.total ?? items.length);
  const offsets = [];
  for (let offset = 100; offset < total; offset += 100) offsets.push(offset);
  const rest = await Promise.all(offsets.map((offset) => listProblems({ limit: 100, offset, ...params })));
  for (const page of rest) items.push(...(page.items ?? []));
  return { items, total };
}

export const getProblem = (slug) => api.get(`/api/problems/${encodeURIComponent(slug)}`);

/**
 * فتح التلميح اللي بعده. السيرفر هو اللي بيحدد المستوى وبيسجّل الفتح،
 * والرد فيه نص التلميح ده بس — التلميحات المقفولة ما بتوصلش للمتصفح.
 */
export const openHint = (slug) => api.post(`/api/problems/${encodeURIComponent(slug)}/hints`, {});

/* ============ التسليمات ============ */

export const submitSolution = (payload) => api.post('/api/submissions', payload);

export const getSubmission = (id) => api.get(`/api/submissions/${encodeURIComponent(id)}`);
// صاحب التسليم بس: يسمح لزمايله في الفريق يشوفوا الكود ويراجعوه، أو يقفلها تاني.
export const setSubmissionSharing = (id, shared) =>
  api.patch(`/api/submissions/${encodeURIComponent(id)}/sharing`, { shared });
// بتطلب من السيرفر ياخد التسليم المعلّق تاني (التصحيح اللي عدّى ميزانية وقته).
export const recheckSubmission = (id) => api.post(`/api/submissions/${encodeURIComponent(id)}/recheck`, {});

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

// إنشاء فريق (مدرب/أدمن) والانضمام بكود الدعوة (أي حساب مسجّل).
export const createTeam = (payload) => api.post('/api/teams', payload);
export const joinTeam = (inviteCode) => api.post('/api/teams/join', { invite_code: inviteCode });

/* ============ وضع الفريق: مسابقات داخلية ============ */

// مسابقات فريقي (مدرب أو عضو). الترتيب والمواضيع بتيجي من getTeamContest.
export const myTeamContests = () => api.get('/api/teams/contests');
export const createTeamContest = (payload) => api.post('/api/teams/contests', payload);
export const getTeamContest = (id) => api.get(`/api/teams/contests/${encodeURIComponent(id)}`);
export const cancelTeamContest = (id) =>
  api.post(`/api/teams/contests/${encodeURIComponent(id)}/cancel`, {});

export const leaderboard = () => api.get('/api/leaderboard');

/* الترتيب العام والبروفايل العام — من غير تسجيل دخول. */
export const publicLeaderboard = ({ period = 'all', limit = 50 } = {}) =>
  api.get(`/api/leaderboard/public?period=${encodeURIComponent(period)}&limit=${limit}`, { auth: false });

export const publicUser = (handle) => api.get(`/api/users/${encodeURIComponent(handle)}`, { auth: false });

/* ============ لوحة الإدارة (أدمن بس) ============ */

export const adminListProblems = () => api.get('/api/admin/problems');

export const adminGetProblem = (id) => api.get(`/api/admin/problems/${encodeURIComponent(id)}`);

export const adminUpdateProblem = (id, patch) =>
  api.patch(`/api/admin/problems/${encodeURIComponent(id)}`, patch);

export const adminListContests = () => api.get('/api/admin/contests');

/** تقرير نزاهة المسابقة (كشف الغش) — أدمن بس. */
export const adminIntegrityReport = (contestId) =>
  api.get(`/api/admin/integrity/contests/${contestId}`);

/** بالونات المسابقة — أدمن. */
export const adminContestBalloons = (contestId) =>
  api.get(`/api/admin/contests/${contestId}/balloons`);

/** لوحة القائد الحية لفريق في مسابقة — أعضاء الفريق بس. */
export const teamLive = (teamId, contestId) =>
  api.get(`/api/teams/${teamId}/live?contest=${encodeURIComponent(contestId)}`);

export const adminCreateContest = (payload) => api.post('/api/admin/contests', payload);

export const adminUpdateContest = (id, patch) =>
  api.patch(`/api/admin/contests/${encodeURIComponent(id)}`, patch);

export const adminSetContestProblems = (id, problemIds) =>
  api.put(`/api/admin/contests/${encodeURIComponent(id)}/problems`, { problem_ids: problemIds });

export const adminListUsers = () => api.get('/api/admin/users');

/** تأكيد إيميل مستخدم يدويًا — أدمن بس، ومسجّل في audit_log. */
export const adminVerifyUserEmail = (id) =>
  api.post(`/api/admin/users/${encodeURIComponent(id)}/verify-email`, {});
export const adminSetUserRole = (id, role) =>
  api.patch(`/api/admin/users/${encodeURIComponent(id)}/role`, { role });

/* ============ قدرات السيرفر ============ */

export const features = () => api.get('/api/features', { auth: false });

/* ============ المجتمع ============ */

export const communityAnnouncements = ({ limit = 20, offset = 0 } = {}) =>
  api.get(`/api/community/announcements?limit=${limit}&offset=${offset}`);

export const postAnnouncement = ({ title, body }) =>
  api.post('/api/community/announcements', { title, body });

/** أحدث الأسئلة عبر كل المسائل — فيد صفحة المجتمع. */
export const communityRecentPosts = ({ limit = 6, offset = 0 } = {}) =>
  api.get(`/api/community/posts?limit=${limit}&offset=${offset}`);

export const problemPosts = (problemId, { limit = 20, offset = 0 } = {}) =>
  api.get(`/api/community/problems/${encodeURIComponent(problemId)}/posts?limit=${limit}&offset=${offset}`);

export const createPost = ({ problemId, parentId, body }) => {
  const payload = { problem_id: problemId, body };
  if (parentId) payload.parent_id = parentId;
  return api.post('/api/community/posts', payload);
};

export const updatePost = (id, patch) => api.patch(`/api/community/posts/${encodeURIComponent(id)}`, patch);

export const deletePost = (id) => api.del(`/api/community/posts/${encodeURIComponent(id)}`);

/* ============ مراجعات التسليمات ============ */

export const listReviews = (submissionId, { limit = 20, offset = 0 } = {}) =>
  api.get(
    `/api/reviews?submission_id=${encodeURIComponent(submissionId)}&limit=${limit}&offset=${offset}`,
  );

export const createReview = ({ submissionId, rating, comment }) =>
  api.post('/api/reviews', { submission_id: submissionId, rating, comment });

/* 

==== خريطة المهارات ============ */

/** تحليل مسابقة كاملة: لكل متسابق خريطة مهارات وخطة من البنك. */
export const getContestAnalysis = (slug) => api.get(`/api/contests/${encodeURIComponent(slug)}/analysis`);

/** خريطتي من كل تسليماتي (مش مسابقة واحدة). */
export const mySkillMap = () => api.get('/api/me/skill-map');

/* ============ أرقام المنصة ============ */

/** أرقام المنصة العامة (مسائل/تسليمات/متوسط زمن التصحيح) — مسار عام. */
export const platformNumbers = () => api.get('/api/stats/platform', { auth: false });

/* ============ التحدي المباشر ============ */

/**
 * التحدي المباشر: اتنين على نفس المسألة، وأول قبول بيكسب.
 * `scope`: open (مفتوحة لأي حد) / active (شغالة) / mine (بتاعتي) / finished.
 */
export const listDuels = ({ scope = 'open', limit = 20 } = {}) =>
  api.get(`/api/duels?scope=${encodeURIComponent(scope)}&limit=${limit}`);

/** تحدي واحد بحالته اللحظية — نفس النداء اللي الصفحة بتـpoll عليه. */
export const getDuel = (id) => api.get(`/api/duels/${encodeURIComponent(id)}`);

export const createDuel = ({ problemId, durationSeconds, opponentHandle }) =>
  api.post('/api/duels', {
    problem_id: problemId,
    duration_seconds: durationSeconds,
    ...(opponentHandle ? { opponent_handle: opponentHandle } : {}),
  });

export const joinDuel = (id) => api.post(`/api/duels/${encodeURIComponent(id)}/join`, {});
export const cancelDuel = (id) => api.post(`/api/duels/${encodeURIComponent(id)}/cancel`, {});
export const forfeitDuel = (id) => api.post(`/api/duels/${encodeURIComponent(id)}/forfeit`, {});

/** ترتيب المتصدرين — محسوب من التحديات المخلّصة على السيرفر. */
export const duelLeaderboard = () => api.get('/api/duels/leaderboard');
