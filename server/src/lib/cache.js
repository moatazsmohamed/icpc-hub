/**
 * سياسة الكاش على مستوى الـ API.
 *
 * القاعدة: أي رد فيه بيانات مستخدم (أو توكن) مايتخزنش في أي كاش مشترك.
 * Vercel بترجّع افتراضيًا `public, max-age=0, must-revalidate` — يعني كاش
 * وسيط (CDN/بروكسي الشركة) مسموح له يخزّن الرد. الردود دي بتتحدد هنا.
 */

/** تمنع أي تخزين للرد (بما فيه ردود الدخول اللي فيها توكنات). */
export function markNoStore(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  // الرد بيختلف حسب هوية الطالب، فأي كاش لازم يفصل بينهم
  res.setHeader('Vary', 'Authorization, Origin');
}

/**
 * كاش على حدود Vercel للردود العامة — اللي هي واحدة لكل الزوار.
 *
 * ليه؟ كل نداء بيوصل للدالة بيتحسب زمن تنفيذ على الحساب، حتى لو الرد ثابت
 * ومش بيتغير من زائر لزائر. لما الرد بيطلع بـ`s-maxage`، الـ CDN بيخدمه من
 * الكاش والنداء ما بيوصلش للدالة أصلًا — يعني تنفيذ صفر.
 *
 * شرط الأمان: الهيدر بيتحط للطلبات اللي مفيهاش هوية بس. أي طلب فيه توكن
 * بيسيبه زي ما هو، و`noStoreForUsers` بتحط no-store على ردود المسجّلين.
 *
 * max-age=0 مقصود: المتصفح ما يخزّنش (البيانات ممكن تتغير)، الكاش المشترك
 * هو اللي بيخزّن. بيرجّع true لو الهيدر اتحط فعلًا.
 */
export function publicEdgeCache(req, res, { sMaxAge = 60, staleWhileRevalidate = 300 } = {}) {
  if (req?.user) return false;
  if (req?.headers?.authorization) return false;
  const edge = Math.max(0, Math.round(sMaxAge));
  const swr = Math.max(0, Math.round(staleWhileRevalidate));
  res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${edge}, stale-while-revalidate=${swr}`);
  return true;
}

/**
 * مسارات القراءة العامة ومدى صلاحية الكاش لكل واحد.
 *
 * كل مسار هنا لازم يبقى: قراءة، ونفس الرد بالحرف لكل زائر (مفيش بيانات
 * مستخدم، مفيش توكن). اللي مش في الجدول ما بيتكاشش — النسيان هنا بيسيب
 * المسار على السلوك القديم، مش بيكاشش حاجة غلط.
 */
export const EDGE_CACHE_POLICY = [
  // أعلام تشغيل ثابتة — أطول صلاحية في الجدول.
  { path: /^\/api\/features\/?$/, sMaxAge: 300, staleWhileRevalidate: 600 },
  { path: /^\/api\/stats\/?$/, sMaxAge: 60, staleWhileRevalidate: 300 },
  { path: /^\/api\/stats\/platform\/?$/, sMaxAge: 60, staleWhileRevalidate: 300 },
  // بنك المسائل للزائر: solved=false دايمًا، وعلامة القفل بتتأخر ٣٠ ثانية
  // (نص المسألة نفسه بيتقفل في /api/problems/:slug من غير كاش).
  { path: /^\/api\/problems\/?$/, sMaxAge: 30, staleWhileRevalidate: 120 },
  { path: /^\/api\/leaderboard\/public\/?$/, sMaxAge: 60, staleWhileRevalidate: 300 },
  { path: /^\/api\/contests\/?$/, sMaxAge: 30, staleWhileRevalidate: 120 },
  { path: /^\/api\/graph\/next\/?$/, sMaxAge: 120, staleWhileRevalidate: 600 },
];

/** بيرجّع قاعدة الكاش للمسار ده، أو null. */
export function edgeCacheRule(pathname) {
  return EDGE_CACHE_POLICY.find((rule) => rule.path.test(String(pathname ?? ''))) ?? null;
}

/**
 * ميدلوير الكاش: بيحط الهيدر قبل أي route، فأي مسار في الجدول بيتخدم من
 * كاش Vercel للزوار. القراءة بس، ومن غير توكن.
 */
export function edgeCacheMiddleware(req, res, next) {
  if (req.method !== 'GET' || req.headers?.authorization || req.user) return next();
  const rule = edgeCacheRule(req.path);
  if (rule) publicEdgeCache(req, res, rule);
  return next();
}

/** ميدلوير: أي طلب جاي بتوكن معروف (req.user) ردّه مايتخزنش. */
export function noStoreForUsers(req, res, next) {
  if (req.user) markNoStore(res);
  next();
}
