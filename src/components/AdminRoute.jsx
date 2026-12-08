import { currentUser } from '../lib/session.js';
import { isAdmin } from '../lib/roles.js';
import Forbidden from '../pages/Forbidden';

/**
 * حارس مسارات الأدمن في الواجهة.
 *
 * الفحص هنا للعرض بس: لو حد عدّى عليه، كل نداء API في اللوحة لسه بيرجع 403
 * من السيرفر، والـ RLS بتمنع أي وصول مباشر للداتابيز. الحارس ده بيمنع
 * إن الصفحة تترسم أصلًا لغير الأدمن.
 */
export default function AdminRoute({ children }) {
  const user = currentUser();
  if (!user) return <Forbidden signedIn={false} />;
  if (!isAdmin(user.role)) return <Forbidden />;
  return children;
}
