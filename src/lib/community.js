/**
 * قواعد المجتمع في الواجهة — نفس قواعد السيرفر بالحرف، عشان الزرار يظهر
 * لصاحبه بس. السيرفر هو اللي بيحكم في الآخر؛ هنا مسألة عرض.
 *
 * الملف ده من غير JSX عشان الاختبارات تستورده مباشرة.
 */

import { CAIRO_TZ } from './adapters.js';

export function canAnnounce(role) {
  return role === 'coach' || role === 'admin';
}

export function canManagePost({ userId, role, post } = {}) {
  if (!userId || !post) return false;
  if (role === 'admin') return true;
  return post.author?.id === userId;
}

/** ترتيب الإعلانات: الأحدث فوق دايمًا. */
export function sortNewest(items = []) {
  return [...items].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

/**
 * وقت نسبي بسيط — من غير أي مكتبة تواريخ.
 *
 * بترجّع نص عربي لو محدّدش مترجم (t)، وبتترجم لو الواجهة إنجليزي: قبل كده
 * الأرقام كانت بتتكتب «30 دقيقة» و«3 ساعة» ثابتة بالعربي، فالواجهة الإنجليزية
 * كانت بتعرض نص عربي في نص إنجليزي.
 *
 * التاريخ الطويل بيتحسب بيوم القاهرة زي كل وقت تاني في المنصة — قبل كده كان
 * بياخد توقيت جهاز الزائر.
 */
export function timeAgo(iso, now = Date.now(), { t = null, lang = 'ar' } = {}) {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Math.max(0, now - then);
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const say = (key, n) => {
    if (typeof t !== 'function') return n === undefined ? key : key.replace('{n}', String(n));
    return n === undefined ? t(key) : t(key, { n });
  };
  if (diff < minute) return say('دلوقتي');
  if (diff < hour) return say('{n} دقيقة', Math.floor(diff / minute));
  if (diff < day) return say('{n} ساعة', Math.floor(diff / hour));
  if (diff < 7 * day) return say('{n} يوم', Math.floor(diff / day));
  return new Date(then).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: CAIRO_TZ });
}

/** وصف الدور للعرض جنب الاسم. */
export function roleLabel(role) {
  if (role === 'admin') return 'أدمن';
  if (role === 'coach') return 'مدرب';
  return 'طالب';
}
