import { lazy } from 'react';

/**
 * تحميل صفحة/مكوّن بـ dynamic import مع إنقاذ من «الـchunk القديم».
 *
 * كل نشرة جديدة بيدي أسماء ملفات جديدة (CodeEditor-CEl6r3PN.js …). أي تاب
 * فاتح من نشرة قديمة بيحاول يجيب اسم مش موجود، فيطلع:
 *   TypeError: Failed to fetch dynamically imported module
 * وده بيوصل Sentry كأنه كراش، مع إن الحل إعادة تحميل واحدة تاخد النشرة
 * الجديدة. الدالة دي بتعيد التحميل مرة واحدة بس (بفاصل ١٠ ثواني) عشان
 * مايحصلش loop لو الملف ناقص فعلاً على السيرفر.
 */
export const CHUNK_RELOAD_KEY = 'icpc-hub:chunk-reload-at';
const RELOAD_GAP_MS = 10000;

/** قرار إعادة التحميل — دالة نقية عشان تتختبر. */
export function shouldReloadAfterChunkError(lastReloadAt, now = Date.now()) {
  if (!lastReloadAt) return true;
  return now - Number(lastReloadAt) > RELOAD_GAP_MS;
}

function reloadOnce() {
  try {
    const last = window.sessionStorage.getItem(CHUNK_RELOAD_KEY);
    if (!shouldReloadAfterChunkError(last)) return false;
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    // sessionStorage مقفول (وضع خاص مثلًا) — نعيد التحميل برضه، والأسوأ
    // إن المستخدم يشوف الصفحة تاني بدل ما يقف على شاشة خطأ.
  }
  window.location.reload();
  return true;
}

/**
 * غلاف حوالين lazy(): لو الـimport فشل، بنعيد تحميل الصفحة مرة واحدة.
 * الـPromise اللي بيرجع مش بيحل أبدًا في حالة إعادة التحميل، عشان React
 * مايعرضش شاشة الخطأ في اللحظة اللي الصفحة بتتبني من جديد.
 */
export function lazyWithRetry(factory) {
  // لازم lazy() حوالين الدالة: اللي بيرجع لازم يكون كومبوننت React، مش
  // دالة عادية بترجع Promise (ده كان بيسيب الصفحة على «جاري التحميل…»).
  return lazy(() =>
    factory().catch((error) => {
      if (reloadOnce()) return new Promise(() => {});
      throw error;
    }),
  );
}
