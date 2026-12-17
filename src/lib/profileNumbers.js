/**
 * أرقام توزيع صعوبة البروفايل العام.
 *
 * الرد اللي مش فيه `easy/medium/hard` كان بيخلّي `Math.max(undefined, 1)` =
 * NaN، و`width: NaN%` بيكسر شريط التوزيع وبيطلع «NaN» على الصفحة. أي رقم
 * مش عددي بيبقى صفر، والمقام مابينزلش تحت ١.
 */
export function profileNumbers({ easy, medium, hard } = {}) {
  const num = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  };
  const e = num(easy);
  const m = num(medium);
  const h = num(hard);
  return { easy: e, medium: m, hard: h, total: e + m + h, max: Math.max(e, m, h, 1) };
}
