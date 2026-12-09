/**
 * الأدوار في الواجهة: التسمية والمسار اللي كل دور بيروحه بعد الدخول.
 *
 * الملف ده من غير JSX عشان الاختبارات تستورده مباشرة.
 */
export const ROLES = ['student', 'coach', 'admin'];

export const ROLE_LABELS = {
  admin: 'أدمن',
  coach: 'مدرب',
  student: 'طالب',
};

/** اسم الدور للعرض. أي دور غير معروف بيظهر كطالب (الأكثر أمانًا). */
export function roleLabel(role) {
  return ROLE_LABELS[role] ?? ROLE_LABELS.student;
}

export function isAdmin(role) {
  return role === 'admin';
}

/** فين يروح المستخدم بعد تسجيل الدخول: الأدمن للوحته، والمدرب للوحة فريقه، والطالب لملفه (لوحته الشخصية: تقدمه وآخر تسليماته). */
export function landingPathFor(role) {
  if (isAdmin(role)) return '/admin';
  if (role === 'coach') return '/coach';
  return '/profile';
}
