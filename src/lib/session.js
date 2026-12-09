/**
 * الجلسة والوضع.
 *
 * التخزين بيدور على ٣ أماكن بالترتيب:
 *   1) localStorage — الجلسة بتفضل بعد قفل التاب وبتتشارك بين التابات.
 *   2) sessionStorage — لو localStorage مقفول (بعض إعدادات الخصوصية).
 *   3) الذاكرة — لو الاتنين مقفولين (متصفحات جوه التطبيقات، وضع التصفح الخاص
 *      في متصفحات قديمة، أو "منع كل الكوكيز").
 *
 * ليه ده مهم: قبل كده كان sessionStorage بس، ومعناه إن أي تاب جديد = خروج،
 * وإن المتصفح اللي بيمنع التخزين كان بيضيّع الجلسة في صمت بعد الدخول —
 * المستخدم يشوف نفسه راجع لصفحة الدخول من غير سبب واضح.
 *
 * مفيش أي مفتاح أو سر في الواجهة: التوكن ده توكن مستخدم عادي بعد تسجيل دخول.
 *
 * "وضع الديمو": لما الـ API مش متاح، الصفحات بتشتغل ببيانات تجريبية عشان
 * العرض ميقعش. الوضع ده بيتسجل هنا عشان الشريط العلوي يوضّحه للمستخدم.
 */

const SESSION_KEY = 'icpc.session';
const PROBE_KEY = '__icpc_probe__';

// نسخة في الذاكرة: مصدر الحقيقة في التاب الحالي، وبديل لما التخزين مقفول.
let memory = null;

function availableStores() {
  const list = [];
  if (typeof window === 'undefined') return list;
  for (const name of ['localStorage', 'sessionStorage']) {
    try {
      const store = window[name];
      if (!store) continue;
      // لمسة كتابة حقيقية: بعض المتصفحات بتدي كائن التخزين وبعدين ترمي عند الكتابة.
      store.setItem(PROBE_KEY, '1');
      store.removeItem(PROBE_KEY);
      list.push(store);
    } catch {
      /* التخزين مقفول هنا — بنكمل على اللي بعده */
    }
  }
  return list;
}

function parseSession(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function getSession() {
  for (const store of availableStores()) {
    let raw = null;
    try {
      raw = store.getItem(SESSION_KEY);
    } catch {
      continue;
    }
    if (raw === null) continue;
    const parsed = parseSession(raw);
    if (parsed) return parsed;
    // قيمة بايظة: بنشيلها ونكمل
    try {
      store.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
  }
  return memory;
}

export function saveSession(session, { remember = true } = {}) {
  memory = session ?? null;
  const serialized = JSON.stringify(session);
  let stores = availableStores();
  if (!remember) {
    // "افتكرني" متشال: الجلسة لتاب المتصفح الحالي بس (sessionStorage + الذاكرة)،
    // وأي نسخة دائمة أقدم بتتشال عشان ما تفضلش عايشة بعد قفل المتصفح.
    try {
      window.localStorage?.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
    stores = stores.filter((s) => s === window.sessionStorage);
  }
  for (const store of stores) {
    try {
      store.setItem(SESSION_KEY, serialized);
    } catch {
      /* ignore */
    }
  }
}

export function clearSession() {
  memory = null;
  for (const store of availableStores()) {
    try {
      store.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
  }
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

export function initialsOf(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '؟';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]} ${parts[1][0]}`;
}
