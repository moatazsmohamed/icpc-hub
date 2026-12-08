/**
 * روابط التنقّل الأساسية — مصدر واحد للسايدبار (سطح المكتب) وقائمة الموبايل،
 * عشان أي رابط يتضاف أو يتشال يظهر في الاتنين مع بعض.
 *
 * الملف ده من غير JSX عن قصد: الاختبارات بتستورد منه مباشرة.
 */
export const NAV_LINKS = [
  { to: '/start', label: 'ابدأ من هنا', icon: 'bolt' },
  { to: '/problems', label: 'بنك المسائل', icon: 'grid' },
  { to: '/contest', label: 'المحاكاة الحية', icon: 'trophy', live: true },
  { to: '/leaderboard', label: 'الترتيب العام', icon: 'trophy' },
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

/** روابط التنقّل للدور الحالي: الأدمن بيشوف روابطه مع الباقي. */
export function navLinksFor(role) {
  return role === 'admin' ? [...NAV_LINKS, ...ADMIN_NAV_LINKS] : NAV_LINKS;
}

export function isNavActive(to, pathname) {
  if (pathname === to) return true;
  if (to === '/problems') return pathname.startsWith('/problem/');
  return false;
}
