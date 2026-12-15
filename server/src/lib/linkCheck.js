/**
 * التحقق من لينكات «مصادر المذاكرة» بمتصفح حقيقي (Browserless).
 *
 * ليه محتاجينه؟ SerpApi بترجّع لينكات من فهرس جوجل، ومش مضمون إن الصفحة لسه
 * شغالة أو إن محتواها اتغيّر أو إن الصفحة بتحتاج JavaScript عشان تعرض حاجة.
 * الفتح العادي (fetch) مش كفاية لناس كتير من المواقع دي، فبنسأل Browserless
 * تفتح الصفحة بكروم وترجّع الـHTML بعد التنفيذ.
 *
 * القواعد:
 *   • من غير توكن الميزة بتتخطى بالكامل — الكارت بيفضل شغال زي ما هو.
 *   • سقف وقت صغير لكل لينك: طالب مستني على صفحة مسألة، مش مستني فحص لينكات.
 *   • أي فشل أو تايم آوت = «مش متأكدين»، واللينك بيفضل زي ما هو (مش بنشيله).
 *   • بنشيل اللينك بس لما المتصفح يقول إن الصفحة مش موجودة فعلًا (404/410).
 */

export const DEFAULT_BROWSERLESS_URL = 'https://production-sfo.browserless.io';
export const LINK_CHECK_TIMEOUT_MS = 6000;

export function createLinkChecker({ token, baseUrl = DEFAULT_BROWSERLESS_URL, fetchImpl = fetch, timeoutMs = LINK_CHECK_TIMEOUT_MS } = {}) {
  const enabled = Boolean(token);
  return {
    enabled,
    /** بيرجّع { ok: true|false|null, title, reason } — null يعني «معرفناش». */
    async check(url) {
      if (!enabled || !url) return { ok: null, title: '', reason: 'disabled' };
      const endpoint = `${baseUrl.replace(/\/+$/, '')}/content?token=${encodeURIComponent(token)}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetchImpl(endpoint, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ url, gotoOptions: { waitUntil: 'domcontentloaded', timeout: timeoutMs - 1000 } }),
        });
        if (res.status === 404 || res.status === 410) return { ok: false, title: '', reason: 'gone' };
        if (!res.ok) return { ok: null, title: '', reason: `status_${res.status}` };
        const html = await res.text();
        return inspectHtml(html);
      } catch (err) {
        return { ok: null, title: '', reason: err?.name === 'AbortError' ? 'timeout' : 'error' };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/** فحص الـHTML اللي رجع: صفحة فاضية أو صفحة «مش موجودة» مش مصدر صالح. */
export function inspectHtml(html) {
  const text = String(html ?? '');
  if (text.trim().length < 400) return { ok: null, title: '', reason: 'thin' };
  const titleMatch = text.match(/<title[^>]*>([\s\S]{1,200}?)<\/title>/i);
  const title = (titleMatch?.[1] ?? '').replace(/\s+/g, ' ').trim();
  const notFound = /(page not found|404 not found|لا يوجد|الصفحة غير موجودة)/i.test(title) || /<h1[^>]*>\s*404\s*<\/h1>/i.test(text);
  if (notFound) return { ok: false, title, reason: 'not_found' };
  return { ok: true, title, reason: 'ok' };
}

/**
 * بيطبّق التحقق على قائمة نتايج: بيشيل اللي متأكدين إنه ميت، وبيستبدل العنوان
 * بالعنوان الحقيقي للصفحة لو العنوان اللي رجع من البحث مش موجود.
 * `budgetMs` سقف كلي — لو عدّى، الباقي بيفضل زي ما هو.
 */
export async function verifyItems(items, checker, { limit = 2, budgetMs = 7000 } = {}) {
  if (!checker?.enabled || !Array.isArray(items) || items.length === 0) return items;
  const targets = items.slice(0, limit);
  const started = Date.now();
  const results = await Promise.all(
    targets.map(async (item) => {
      const left = budgetMs - (Date.now() - started);
      if (left <= 0) return { item, result: { ok: null } };
      return { item, result: await checker.check(item.link) };
    }),
  );
  const dead = new Set(results.filter((r) => r.result?.ok === false).map((r) => r.item.link));
  const kept = items.filter((item) => !dead.has(item.link));
  return kept.map((item) => {
    const hit = results.find((r) => r.item.link === item.link);
    if (!hit || hit.result?.ok !== true || !hit.result.title) return item;
    const title = hit.result.title.length >= 8 ? hit.result.title : item.title;
    return { ...item, title, verified: true };
  });
}
