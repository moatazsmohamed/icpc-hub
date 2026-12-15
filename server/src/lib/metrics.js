/**
 * ميتريكس للـAPI على Datadog — من غير أي مكتبة تقيلة.
 *
 * بنبعت نقط بسيطة على Datadog HTTP API v2: مدة الطلب، وكود الحالة، وعدّاد
 * أخطاء. الهدف إن لو الـAPI بدأت تبطأ أو ترجّع 5xx في الهاكاثون، الداشبورد
 * يقول قبل ما الطلاب يشتكوا.
 *
 * قواعد:
 *   • من غير `DD_API_KEY` الحاجة كلها مقفولة — مفيش أي أثر على السلوك أو السرعة.
 *   • **Sampling**: بنبعت نسبة صغيرة من الطلبات بس (افتراضي ١٠٪). إحنا على خطة
 *     مجانية، وكل نقطة ليها تكلفة؛ الدقة الكاملة مش محتاجة لرصد الاتجاه.
 *   • الإرسال fire-and-forget ومش بيأخّر الرد: أي فشل بيتاكل في صمت (مش بنكسر
 *     طلب عشان مونيتورنج).
 */

export const DD_DEFAULT_SITE = 'datadoghq.com';
export const DEFAULT_SAMPLE_RATE = 0.1;

export function createMetricsReporter({
  apiKey,
  site = DD_DEFAULT_SITE,
  fetchImpl = fetch,
  sampleRate = DEFAULT_SAMPLE_RATE,
  service = 'icpc-hub-api',
  env = 'production',
  random = Math.random,
  now = () => Date.now(),
} = {}) {
  const enabled = Boolean(apiKey);

  function shouldSend() {
    if (!enabled) return false;
    if (sampleRate >= 1) return true;
    return random() < sampleRate;
  }

  function buildSeries({ route, method, status, durationMs }) {
    const tags = [`service:${service}`, `env:${env}`, `route:${route}`, `method:${method}`, `status:${status}`];
    return [
      { metric: 'icpc_hub.api.request_duration_ms', type: 0, points: [{ timestamp: Math.floor(now() / 1000), value: Math.max(0, Math.round(durationMs)) }], tags },
      { metric: 'icpc_hub.api.requests', type: 1, points: [{ timestamp: Math.floor(now() / 1000), value: 1 }], tags },
    ];
  }

  return {
    enabled,
    /** بيسجل طلب واحد. بيرجّع true لو اتبعت فعلًا (مفيد في التستات). */
    record(request) {
      if (!shouldSend()) return false;
      const series = buildSeries(request);
      const url = `https://api.${site}/api/v2/series`;
      Promise.resolve()
        .then(() =>
          fetchImpl(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'DD-API-KEY': apiKey },
            body: JSON.stringify({ series }),
          }),
        )
        .catch(() => {});
      return true;
    },
  };
}

/** اسم المسار المنمّط (من غير ids) عشان التاجات ما تنفجرش بعدد لا نهائي. */
export function routeTag(req) {
  const base = req?.baseUrl && req?.route?.path ? `${req.baseUrl}${req.route.path}` : req?.path ?? 'unknown';
  return String(base)
    .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '/:id')
    .replace(/\/\d+/g, '/:n')
    // تاجات Datadog بتتفصل بفاصلة، والسطر الجديد بيكسر التاج: مسار زي
    // `/api/x,env:production` كان بيضيف تاجات من عند العميل. بنسيب المحارف
    // الآمنة بس قبل ما التاج يوصل لـDatadog.
    .replace(/[^a-zA-Z0-9/_.:-]/g, '_')
    .slice(0, 120);
}
