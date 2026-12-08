/**
 * إعادة تصحيح تسليم فاضل pending.
 *
 * ليه محتاجينها؟ على Vercel العملية بتتجمّد بعد ما الرد يخرج، فالتسليم اللي
 * عدّى ميزانية الوقت بيفضل pending لحد ما حد ياخده. الكنس (/api/internal/judge/sweep)
 * موجود بس محتاج مُشغّل (cron) وده مش متاح على الخطة المجانية، فبدل ما الطالب
 * يقعد يستنى للأبد، العميل اللي واقف مستني نتيجته بيطلب من السيرفر ياخد الصف
 * تاني — وده آمن لأن:
 *   • التسليم بتاعه هو (بنفحص user_id).
 *   • مفيش تصحيح مزدوج: الحجز (claim) على judged_at شرطي في الداتابيز.
 *   • معدّل الطلبات محدود لكل مستخدم.
 */

// الحجز يعتبر قديم بعد دقيقتين: يعني العملية اللي حجزته ماتت وهو بيصحح،
// فمسموح ناخده تاني بدل ما يفضل معلّق للأبد.
export const CLAIM_STALE_MS = 120000;

// مش بنقبل طلب إعادة تصحيح قبل كده، عشان التسليم اللي لسه بيتصحح في الطلب
// الأصلي مايتصححش مرتين.
export const RECHECK_MIN_AGE_MS = 8000;

export function shouldRecheck(row, now = Date.now(), { minAgeMs = RECHECK_MIN_AGE_MS, claimStaleMs = CLAIM_STALE_MS } = {}) {
  if (!row || row.verdict !== 'pending') return false;
  const created = Date.parse(row.created_at ?? '');
  if (!Number.isFinite(created)) return false;
  if (now - created < minAgeMs) return false;
  if (row.judged_at) {
    const claimed = Date.parse(row.judged_at);
    if (!Number.isFinite(claimed)) return true;
    if (now - claimed < claimStaleMs) return false;
  }
  return true;
}

export function staleClaimIso(now = Date.now(), claimStaleMs = CLAIM_STALE_MS) {
  return new Date(now - claimStaleMs).toISOString();
}
