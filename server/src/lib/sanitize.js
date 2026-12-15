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

/**
 * الـ IP اللي بيتسجل في اللوج وبيتبني عليه كل حدود المعدل.
 *
 * بناخد req.ip بس — اللي Express بيحسبه من الإعداد trust proxy (عدد الهوبات
 * أو قايمة الـ proxies الموثوقة في config.TRUST_PROXY).
 *
 * ليه مش بنقرا x-forwarded-for بإيدينا؟ لأن الهيدر ده أي عميل بيقدر يكتبه.
 * قبل الإصلاح كان `forwarded.split(',')[0]` معناه: المهاجم بيبعت
 * `X-Forwarded-For: 10.0.0.<رقم>` في كل محاولة، فكل محاولة بتتحسب من IP جديد،
 * وقفل الدخول وحدود المعدل وسجل التحقيق (submissions.client_ip) كلهم بيتلغوا.
 * Express بيرمي الهيدر ده لو الـ peer مش proxy موثوق، وده اللي بنعتمد عليه.
 */
export function clientIp(req) {
  const ip = req?.ip ?? req?.socket?.remoteAddress ?? '';
  // ::ffff:1.2.3.4 → 1.2.3.4 (عشان نفس الجهاز مايتحسبش مرتين)
  return String(ip).replace(/^::ffff:/, '');
}

/**
 * نص البحث الحر (بنك المسائل).
 *
 * النص ده بيدخل فلتر PostgREST `or=(title.ilike.%<نص>%,...)`. قبل التنضيف
 * كانت `'` و`--` و`=` و`(` و`,` و`%` بتعدّي، وده كان بيعمل حاجتين:
 *   1) نص شكله حقن (`' OR 1=1 --`) كان WAF اللي قدام قاعدة البيانات بيرد
 *      عليه صفحة HTML، فالـAPI كان يرجّع 503 «خدمة البيانات مش متاحة» +
 *      حدث Sentry كأنه خطأ سيرفر — لأي زائر، من غير تسجيل دخول.
 *   2) `+` كان بيتفسّر مسافة، فالبحث عن «C++» كان بيرجّع صفر نتيجة.
 * الحل: نسيب حروف (عربي/لاتيني) وأرقام ومسافات بس.
 */
export function searchTerm(value, { max = 60 } = {}) {
  return String(value ?? '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}
