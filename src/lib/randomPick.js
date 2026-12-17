/**
 * اختيار مسألة عشوائية من البنك.
 *
 * الزرار كان بياخد من كل المسائل: بيتجاهل الفلاتر اللي الطالب ظبطها (موضوع،
 * مستوى، مش محلولة) وبياخد مسألة محلولة أصلًا. القاعدة هنا: بنختار من اللي
 * ظاهر بعد الفلترة، وبنفضّل اللي لسه ماتحلتش — ولو كله محلول بنرجع للكل
 * بدل ما الزرار يبان بايظ.
 */
export function pickRandomProblem(pool = [], { random = Math.random } = {}) {
  const list = (pool ?? []).filter((item) => item && item.slug);
  if (!list.length) return null;
  const unsolved = list.filter((item) => item.solved !== true);
  const candidates = unsolved.length ? unsolved : list;
  const index = Math.min(candidates.length - 1, Math.floor(random() * candidates.length));
  return candidates[index];
}
