/**
 * تسخين حزم الصفحات بعد أول تحميل.
 *
 * ليه: الـ service worker بيكاش أي ملف بيتطلب من الشبكة، فالصفحات اللي
 * المستخدم فتحها بتشتغل أوفلاين. لكن أول ما يدخل المنصة أونلاين، الصفحات
 * التانية لسه ما اتطلبتش — ومعناها إن النت لو قطع في القاعة، هيلاقي صفحة
 * واحدة شغالة بس.
 *
 * عشان كده بنطلب حزم الصفحات الأساسية في وقت الفراغ بعد أول رسم: الحزمة
 * بتتحمّل مرة واحدة، والـ service worker بيكاشها، والزيارة بعد كده بتشتغل
 * أوفلاين. التكلفة صغيرة (كل صفحة ١٠–٣٠ كيلو)، وبنحترم «توفير البيانات»:
 * لو المستخدم مفعّل Save-Data أو الشبكة بطيئة جدًا، مش بنسخّن حاجة.
 */

const loaders = [
  () => import('../pages/ProblemBank'),
  () => import('../pages/ProblemSolve'),
  () => import('../pages/Review'),
  () => import('../pages/Practice'),
  () => import('../pages/Submissions'),
  () => import('../pages/LearningPath'),
  () => import('../pages/Community'),
  () => import('../pages/Profile'),
];

/** الشبكة تستحمل تسخين؟ (Save-Data أو 2G/3G بطيئة = لأ) */
export function shouldPrefetch(connection) {
  if (!connection) return true;
  if (connection.saveData) return false;
  const type = String(connection.effectiveType ?? '');
  return !['slow-2g', '2g'].includes(type);
}

/**
 * بيطلب كل حزمة مرة واحدة. بيرجّع عدد الحزم اللي اتطلبت (للاختبار والقياس).
 * أي فشل بيتسجل صامت: تسخين الحزم رفاهية، ومش المفروض يكسر الصفحة.
 */
export function prefetchPages({ pages = loaders, connection, onError } = {}) {
  const conn = connection ?? (typeof navigator === 'undefined' ? null : navigator.connection);
  if (!shouldPrefetch(conn)) return 0;

  let started = 0;
  for (const load of pages) {
    try {
      const result = load();
      started += 1;
      if (result && typeof result.catch === 'function') {
        result.catch((error) => {
          if (typeof onError === 'function') onError(error);
        });
      }
    } catch (error) {
      if (typeof onError === 'function') onError(error);
    }
  }
  return started;
}
