/**
 * PWA — تسجيل الـ service worker ومتابعة حالة الاتصال.
 *
 * الفكرة: القاعة ممكن النت يقطع في نص التدريب. الـ service worker (public/sw.js)
 * بيكاش الصفحات والمسائل اللي اتفتحت، والملفات هنا هي الطرف التاني: التسجيل
 * مرة واحدة بعد أول رسم، وحالة الاتصال اللي الشريط الأوفلاين بيقرا منها.
 *
 * المنطق هنا نقي (من غير React) عشان يتختبر لوحده.
 */

export const SW_PATH = '/sw.js';
export const SW_SCOPE = '/';

/** المتصفح بيدعم service worker؟ (Safari القديم ووضع التصفح الخاص بيمنعوه) */
export function canRegisterServiceWorker(browser) {
  return Boolean(
    browser && 'serviceWorker' in browser && typeof browser.serviceWorker.register === 'function',
  );
}

/**
 * تسجيل الـ service worker في الإنتاج بس: في التطوير vite بيخدم الملفات من
 * الذاكرة والكاش بيكسر التحديث السريع، فبنمنعه هناك.
 * أي فشل في التسجيل مابيكسرش الصفحة — المنصة بتفضل شغالة أونلاين زي العادي.
 */
export function registerServiceWorker({ browser, env } = {}) {
  const nav = browser ?? (typeof navigator === 'undefined' ? null : navigator);
  const environment = env ?? (import.meta.env ?? {});
  if (!environment.PROD) return null;
  if (!canRegisterServiceWorker(nav)) return null;
  try {
    return nav.serviceWorker.register(SW_PATH, { scope: SW_SCOPE }).catch(() => null);
  } catch {
    return null;
  }
}

/** أونلاين ولا لأ؟ أي حاجة غير `onLine: false` بتتحسب أونلاين (المتصفحات القديمة). */
export function isOnline(browser) {
  const nav = browser ?? (typeof navigator === 'undefined' ? null : navigator);
  if (!nav) return true;
  return nav.onLine !== false;
}

/**
 * متابعة تغيّر الاتصال. بترجع دالة إلغاء الاشتراك.
 * بتبلّغ بالحالة الحالية على طول عشان الصفحة تبدأ من الحقيقة مش من افتراض.
 */
export function watchConnectivity({ browser, target, onChange } = {}) {
  const nav = browser ?? (typeof navigator === 'undefined' ? null : navigator);
  const events = target ?? (typeof window === 'undefined' ? null : window);
  const notify = () => {
    if (typeof onChange === 'function') onChange(isOnline(nav));
  };
  notify();
  if (!events || typeof events.addEventListener !== 'function') return () => {};
  events.addEventListener('online', notify);
  events.addEventListener('offline', notify);
  return () => {
    events.removeEventListener('online', notify);
    events.removeEventListener('offline', notify);
  };
}
