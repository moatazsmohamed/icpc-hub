/**
 * الجلسة والوضع.
 *
 * قرار مقصود: التوكن بيقعد في sessionStorage مش localStorage — بيتمسح بمجرد
 * ما التاب يتقفل، ومش بيتكتب في أي كود. مفيش أي مفتاح أو سر في الواجهة
 * (ده بند الأمان في الخطة)، والتوكن ده توكن مستخدم عادي بعد تسجيل دخول.
 *
 * "وضع الديمو": لما الـ API مش متاح، الصفحات بتشتغل ببيانات تجريبية عشان
 * العرض ميقعش. الوضع ده بيتسجل هنا عشان الشريط العلوي يوضّحه للمستخدم.
 */

const SESSION_KEY = 'icpc.session';
const DEMO_KEY = 'icpc.demo';

function safeStorage() {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function getSession() {
  const store = safeStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  const store = safeStorage();
  if (!store) return;
  store.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  const store = safeStorage();
  if (store) store.removeItem(SESSION_KEY);
}

export function getAccessToken() {
  return getSession()?.access_token ?? null;
}

export function getRefreshToken() {
  return getSession()?.refresh_token ?? null;
}

export function currentUser() {
  return getSession()?.user ?? null;
}

export function isDemoMode() {
  const store = safeStorage();
  return store ? store.getItem(DEMO_KEY) === '1' : false;
}

export function setDemoMode(on) {
  const store = safeStorage();
  if (!store) return;
  if (on) store.setItem(DEMO_KEY, '1');
  else store.removeItem(DEMO_KEY);
}

export function initialsOf(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '؟';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]} ${parts[1][0]}`;
}
