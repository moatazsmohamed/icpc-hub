import test from 'node:test';
import assert from 'node:assert/strict';
import { createMailer, validRecipient } from '../src/lib/mailer.js';

test('التحقق من العنوان', () => {
  assert.equal(validRecipient('mtzm2225@gmail.com'), true);
  assert.equal(validRecipient(' مش-ايميل '), false);
  assert.equal(validRecipient('a@b'), false);
  assert.equal(validRecipient(null), false);
});

test('من غير مزوّد: وضع جاف، مفيش أي نداء شبكة', async () => {
  let called = 0;
  const mailer = createMailer({
    fetchImpl: async () => {
      called += 1;
      return { ok: true, json: async () => ({ id: 'x' }) };
    },
  });
  const out = await mailer.send({ to: 'mtzm2225@gmail.com', subject: 'تجربة', text: 'أهلاً' });
  assert.equal(out.status, 'dry_run');
  assert.equal(called, 0);
  assert.equal(mailer.dryRun, true);
});

test('Resend: بيبعت الطلب الصح ويرجّع sent', async () => {
  const calls = [];
  const mailer = createMailer({
    provider: 'resend',
    apiKey: 'k_test',
    from: 'ICPC Hub <no-reply@icpchub.dev>',
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return { ok: true, json: async () => ({ id: 'mail_1' }) };
    },
  });
  const out = await mailer.send({ to: 'mtzm2225@gmail.com', subject: 'تجربة', text: 'أهلاً' });
  assert.equal(out.status, 'sent');
  assert.equal(out.id, 'mail_1');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  assert.equal(calls[0].init.method, 'POST');
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(body.to, ['mtzm2225@gmail.com']);
  assert.equal(body.subject, 'تجربة');
});

test('فشل المزوّد بيرجّع error مش exception', async () => {
  const mailer = createMailer({
    provider: 'resend',
    apiKey: 'k_test',
    from: 'ICPC Hub <no-reply@icpchub.dev>',
    fetchImpl: async () => ({ ok: false, status: 422, json: async () => ({ message: 'invalid from' }) }),
  });
  const out = await mailer.send({ to: 'mtzm2225@gmail.com', subject: 'x', text: 'y' });
  assert.equal(out.status, 'error');
  assert.equal(out.code, 422);
});

test('استثناء الشبكة بيتاكل ويرجّع error', async () => {
  const mailer = createMailer({
    provider: 'resend',
    apiKey: 'k_test',
    from: 'ICPC Hub <no-reply@icpchub.dev>',
    fetchImpl: async () => {
      throw new Error('network down');
    },
  });
  const out = await mailer.send({ to: 'mtzm2225@gmail.com', subject: 'x', text: 'y' });
  assert.equal(out.status, 'error');
  assert.match(out.error, /network down/);
});

test('عنوان غلط أو رسالة فاضية: skipped من غير أي إرسال', async () => {
  const mailer = createMailer({ provider: 'resend', apiKey: 'k', from: 'a@b.co', fetchImpl: async () => {
    throw new Error('should not be called');
  } });
  assert.equal((await mailer.send({ to: 'nope', subject: 's', text: 't' })).status, 'skipped');
  assert.equal((await mailer.send({ to: 'mtzm2225@gmail.com', subject: '', text: '' })).status, 'skipped');
});
