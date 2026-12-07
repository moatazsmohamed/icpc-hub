/**
 * تنظيف النصوص قبل التخزين.
 *
 * ملاحظة مهمة: إحنا مش بنحوّل النص لـ HTML escape هنا. الحماية من XSS
 * بتحصل عند العرض (React بيعمل escape تلقائي) + CSP صارم في helmet.
 * اللي بنعمله هنا: نشيل المحارف اللي بتكسر الواجهة أو اللوج (control chars)،
 * ونحدد الطول، ونطبع المسافات الزايدة. الـ escaping المزدوج بيبوّظ النص العربي
 * وبيخلي المستخدم شايف &amp; بدل &.
 */

// كل control chars ما عدا \n و \t
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function cleanText(value, { max = 2000, multiline = true } = {}) {
  if (typeof value !== 'string') return '';
  let out = value.replace(CONTROL, '');
  if (!multiline) out = out.replace(/\s+/g, ' ');
  else out = out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  out = out.trim();
  return out.slice(0, max);
}

/** للاستخدام لو حبينا نطبع نص في HTML يدويًا (مش محتاجينه في React). */
export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** الـ IP اللي بيتسجل في اللوج — لو ورا proxy بناخد أول عنوان حقيقي. */
export function clientIp(req) {
  const forwarded = req.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.ip;
}
