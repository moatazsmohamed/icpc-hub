/**
 * روابط التنقّل الأساسية — مصدر واحد للسايدبار (سطح المكتب) وقائمة الموبايل،
 * عشان أي رابط يتضاف أو يتشال يظهر في الاتنين مع بعض.
 *
 * الملف ده من غير JSX عن قصد: الاختبارات بتستورد منه مباشرة.
 */
export const NAV_LINKS = [
  { to: '/start', label: 'ابدأ من هنا', icon: 'bolt' },
  { to: '/path', label: 'مسار التعلّم', icon: 'target' },
  { to: '/review', label: 'مراجعة اليوم', icon: 'repeat' },
  { to: '/problems', label: 'بنك المسائل', icon: 'grid' },
  { to: '/contest', label: 'المحاكاة الحية', icon: 'trophy', live: true },
  { to: '/practice', label: 'محاكاة تدريبية', icon: 'bolt' },
  { to: '/post-mortem', label: 'تحليل بعد المسابقة', icon: 'clock' },
  { to: '/skills', label: 'خريطة المهارات', icon: 'target' },
  { to: '/cf-postmortem', label: 'تحليل Codeforces', icon: 'trophy' },
  { to: '/team', label: 'تدريب الفريق', icon: 'users' },
  { to: '/duel', label: 'تحدي مباشر', icon: 'bolt' },
  { to: '/team-mode', label: 'وضع الفريق', icon: 'trophy' },
  { to: '/leaderboard', label: 'الترتيب العام', icon: 'trophy' },
  { to: '/numbers', label: 'أرقام المنصة', icon: 'grid' },
  { to: '/coach', label: 'لوحة المدرب', icon: 'users' },
  { to: '/community', label: 'المجتمع', icon: 'send' },
  { to: '/submissions', label: 'سجل التسليمات', icon: 'clock' },
  { to: '/profile', label: 'ملفي الشخصي', icon: 'user' },
];

/**
 * الرابط ده هو الصفحة الحالية؟ بنك المسائل بيفضل مضيء وانت جوه صفحة مسألة.
 */
/**
 * روابط الأدمن — بتظهر بس لو الدور admin. منفصلة عن NAV_LINKS عشان
 * السايدبار وقائمة الموبايل يفضلوا مصدر واحد، وعشان الاختبار يتأكد
 * إنها مسارات حقيقية في الراوتر.
 */
export const ADMIN_NAV_LINKS = [{ to: '/admin', label: 'لوحة الإدارة', icon: 'shield' }];

/** صفحات محتاجة تسجيل دخول — مش بتظهر للزائر أصلًا في التنقّل. */
const AUTH_ONLY_PATHS = [
  '/coach', '/community', '/submissions', '/profile', '/practice', '/path',
  '/review', '/skills', '/team-mode',
];

/**
 * روابط التنقّل للدور الحالي (التنقّل بيتكيّف مع الصلاحية، مش بس بيخفي):
 *   • زائر: الصفحات العامة بس.
 *   • طالب: كل روابط الطالب، و/coach عنده اسمه «فريقي» — الطالب هو اللي
 *     بيعمل فريقه وبيوزّع كود الدعوة، مش المدرب بس.
 *   • مدرب: كل روابط الطالب + لوحة المدرب.
 *   • أدمن: الكل + لوحة الإدارة.
 * الحماية الحقيقية في السيرفر والـ RLS — دي بس بتخفي وجهات مش متاحة.
 */
export function navLinksFor(role, { coachPending = false } = {}) {
  let links = NAV_LINKS;
  if (!role) links = links.filter((l) => !AUTH_ONLY_PATHS.includes(l.to));
  else if (role === 'student') {
    // نفس الصفحة، اسم مختلف: الطالب بيدخلها يشوف فريقه مش يدير طلبة حد تاني.
    links = links.map((l) => (l.to === '/coach' ? { ...l, label: 'فريقي' } : l));
  }
  // طلب دور مدرب مستني موافقة: تنبيه في التنقّل بدل ما الطالب يفضل يسأل.
  if (coachPending && role) {
    links = links.map((l) => (l.to === '/coach' ? { ...l, badge: 'طلب معلّق' } : l));
  }
  return role === 'admin' ? [...links, ...ADMIN_NAV_LINKS] : links;
}

export function isNavActive(to, pathname) {
  if (pathname === to) return true;
  if (to === '/problems') return pathname.startsWith('/problem/');
  return false;
}
