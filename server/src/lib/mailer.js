/**
 * إرسال الإيميلات — طبقة واحدة رقيقة فوق مزوّد واحد، أو وضع جاف.
 *
 * المبدأ: مفيش أي إرسال حقيقي من غير مفتاح متظبط في البيئة. لو مفيش مزوّد،
 * الدالة بترجّع `dry_run` وبس — مش بترمي، ومش بتبعت لحد. ده اللي بيخلي
 * الاختبارات والتجربة على حساب واحد بس آمنة.
 *
 * المزوّد الحالي: Resend (HTTP، مفيش مكتبة). أي مزوّد تاني بيتضاف هنا في
 * دالة واحدة من غير ما يلمس باقي الكود.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validRecipient(to) {
  return typeof to === 'string' && EMAIL_RE.test(to.trim());
}

export function createMailer({
  provider = 'none',
  apiKey = '',
  from = '',
  fetchImpl = globalThis.fetch,
  dryRun = null,
  log = () => {},
} = {}) {
  const isDry = dryRun ?? !(provider === 'resend' && apiKey && from);

  async function send({ to, subject, text, html = null }) {
    if (!validRecipient(to)) {
      return { status: 'skipped', reason: 'عنوان المستلم مش صالح' };
    }
    if (!subject || !text) {
      return { status: 'skipped', reason: 'الرسالة فاضية' };
    }

    if (isDry) {
      log({ to, subject, status: 'dry_run' });
      return { status: 'dry_run' };
    }

    const body = { from, to: [to.trim()], subject, text };
    if (html) body.html = html;

    try {
      const res = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { status: 'error', code: res.status, error: data?.message || 'send failed' };
      }
      return { status: 'sent', id: data?.id ?? null };
    } catch (err) {
      return { status: 'error', error: String(err?.message || err) };
    }
  }

  return { send, dryRun: isDry, provider: isDry ? 'dry_run' : provider };
}
