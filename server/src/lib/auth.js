/**
 * المصادقة: Supabase Auth هو مصدر الهوية الوحيد (مفيش نظام تسجيل دخول مكتوب
 * من الصفر — ده كان شرط دليل الأمان).
 *
 * requireAuth بيعمل 3 حاجات بالترتيب:
 *   1) يقرأ التوكن من هيدر Authorization: Bearer
 *   2) يتأكد منه عند Supabase نفسه (getUser) — مش بيفك الـ JWT محليًا،
 *      عشان لو مستخدم اتقفل أو التوكن اتلغى، الطلب يترفض فورًا.
 *   3) يجيب الدور من جدول users ويحطه على req.user.
 *
 * الفحص هنا مش بديل عن RLS: ده الفحص اللي بيقول "مين بيعمل إيه" قبل أي
 * عملية، وRLS هو الشبكة التانية لو الكود نسى شرط.
 */
import { supabaseAdmin, supabaseAuth } from './supabase.js';
import { forbidden, unauthorized } from './errors.js';
import { log } from './logger.js';
import { remember } from './microCache.js';

function bearer(req) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token;
}

export async function optionalAuth(req, _res, next) {
  const token = bearer(req);
  if (!token) return next();
  try {
    req.user = await resolveUser(token);
  } catch {
    /* توكن غلط = زائر، مش خطأ 500 */
  }
  next();
}

export async function requireAuth(req, _res, next) {
  const token = bearer(req);
  if (!token) return next(unauthorized());
  try {
    req.user = await resolveUser(token);
    next();
  } catch (err) {
    next(err);
  }
}

async function resolveUser(token) {
  const { data, error } = await supabaseAuth.auth.getUser(token);
  if (error || !data?.user) throw unauthorized('التوكن غلط أو انتهت صلاحيته');

  // التحقق من التوكن (getUser) بيفضل على كل طلب — الإلغاء فوري. اللي
  // بيتكاش ٣٠ ثانية هو قراءة البروفايل بس: رحلة شبكة كاملة لكل طلب مسجّل،
  // والبيانات دي بتتغير نادرًا. الخطأ مايتخزنش (بنرميه جوه الدالة).
  const { data: profile } = await remember(
    `profile:${data.user.id}`,
    async () => {
      const result = await supabaseAdmin
        .from('users')
        .select('id, handle, name, role, university, faculty, created_at')
        .eq('id', data.user.id)
        .maybeSingle();
      if (result.error) throw result.error;
      return result;
    },
    { ttlMs: 30_000, max: 500 },
  );
  if (!profile) {
    // ممكن يحصل لو التريجر اتأخر لحظة التسجيل
    throw forbidden('البروفايل مش جاهز، جرّب تاني');
  }

  return {
    id: profile.id,
    email: data.user.email,
    // Supabase بيقول إن الإيميل اتأكد ولا لأ — بنمرّره للواجهة كبادج،
    // مش كحاجز: أي حساب مسجّل بيستخدم المنصة عادي.
    email_confirmed: Boolean(data.user.email_confirmed_at || data.user.confirmed_at),
    handle: profile.handle,
    name: profile.name,
    role: profile.role,
    university: profile.university,
    faculty: profile.faculty,
    created_at: profile.created_at,
    token,
  };
}

/** requireRole('coach','admin') — بيترفض قبل ما أي كود تاني يشتغل. */
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) {
      log.warn('auth.role_denied', {
        request_id: req.id,
        user_id: req.user.id,
        need: roles,
        have: req.user.role,
        path: req.path,
      });
      return next(forbidden('الدور بتاعك مش مسموح له بالعملية دي'));
    }
    next();
  };
}

export const isAdmin = (user) => user?.role === 'admin';
