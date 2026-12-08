/**
 * قواعد المجتمع في الواجهة — نفس قواعد السيرفر بالحرف، عشان الزرار يظهر
 * لصاحبه بس. السيرفر هو اللي بيحكم في الآخر؛ هنا مسألة عرض.
 *
 * الملف ده من غير JSX عشان الاختبارات تستورده مباشرة.
 */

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

/** وقت نسبي بسيط بالعربي — من غير أي مكتبة تواريخ. */
export function timeAgo(iso, now = Date.now()) {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Math.max(0, now - then);
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return 'دلوقتي';
  if (diff < hour) return `${Math.floor(diff / minute)} دقيقة`;
  if (diff < day) return `${Math.floor(diff / hour)} ساعة`;
  if (diff < 7 * day) return `${Math.floor(diff / day)} يوم`;
  return new Date(then).toLocaleDateString('ar-EG');
}

/** وصف الدور للعرض جنب الاسم. */
export function roleLabel(role) {
  if (role === 'admin') return 'أدمن';
  if (role === 'coach') return 'مدرب';
  return 'طالب';
}
