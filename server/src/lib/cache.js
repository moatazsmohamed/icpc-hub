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

/** ميدلوير: أي طلب جاي بتوكن معروف (req.user) ردّه مايتخزنش. */
export function noStoreForUsers(req, res, next) {
  if (req.user) markNoStore(res);
  next();
}
