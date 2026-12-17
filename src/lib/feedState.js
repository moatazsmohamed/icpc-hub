/**
 * حالة فيد (نقاشات، مسابقات، تسليمات): فشل الطلب مش نفس «مفيش حاجة».
 *
 * الصفحات كانت بتعمل `.catch(() => ({ items: [] }))` فالطلب اللي بيفشل بيوصل
 * للواجهة كقايمة فاضية، والطالب يقرا «مفيش نقاشات لسه» وهو فعلاً فيه نقاشات
 * بس الـAPI وقع. الدالة دي بتفرّق بين الأربع حالات عشان النص يبقى صادق.
 */
export function feedState({ loading = false, error = null, items = [] } = {}) {
  if (loading) return 'loading';
  if (error) return 'error';
  if (!Array.isArray(items) || items.length === 0) return 'empty';
  return 'ready';
}
