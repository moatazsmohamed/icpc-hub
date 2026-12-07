/**
 * روابط التنقّل الأساسية — مصدر واحد للسايدبار (سطح المكتب) وقائمة الموبايل،
 * عشان أي رابط يتضاف أو يتشال يظهر في الاتنين مع بعض.
 *
 * الملف ده من غير JSX عن قصد: الاختبارات بتستورد منه مباشرة.
 */
export const NAV_LINKS = [
  { to: '/problems', label: 'بنك المسائل', icon: 'grid', badge: '20' },
  { to: '/contest', label: 'المحاكاة الحية', icon: 'trophy', live: true },
  { to: '/coach', label: 'لوحة المدرب', icon: 'users' },
  { to: '/profile', label: 'ملفي الشخصي', icon: 'user' },
];

/**
 * الرابط ده هو الصفحة الحالية؟ بنك المسائل بيفضل مضيء وانت جوه صفحة مسألة.
 */
export function isNavActive(to, pathname) {
  if (pathname === to) return true;
  if (to === '/problems') return pathname.startsWith('/problem/');
  return false;
}
