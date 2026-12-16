/**
 * لينك «بلغ عن مسألة»: العنوان والجسم لازم يوصّلوا رقم المسألة ولينكها،
 * والقيم الناقصة مايتكتبش مكانها "undefined".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { reportIssueBody, reportIssueTitle, reportIssueUrl, REPO, SITE_URL } from './reportProblem.js';

test('العنوان فيه كود المسألة واسمها', () => {
  assert.equal(reportIssueTitle({ code: 'A', title: 'فاتورة الكهرباء' }), '[مسألة A] فاتورة الكهرباء');
});

test('العنوان بيمشي لو الكود أو الاسم ناقص', () => {
  assert.equal(reportIssueTitle({ title: 'فاتورة الكهرباء' }), '[مسألة] فاتورة الكهرباء');
  assert.equal(reportIssueTitle({ code: 'B' }), '[مسألة B] مشكلة في المسألة');
  assert.equal(reportIssueTitle(), '[مسألة] مشكلة في مسألة');
});

test('الجسم فيه اللينك والـslug', () => {
  const body = reportIssueBody({ slug: 'electricity-bill', code: 'A', title: 'فاتورة الكهرباء' });
  assert.match(body, /electricity-bill/);
  assert.ok(body.includes(`${SITE_URL}/problem/electricity-bill`));
  assert.match(body, /### إيه اللي حصل/);
});

test('الجسم ما فيهوش undefined ولا null لما المدخلات ناقصة', () => {
  const body = reportIssueBody({});
  assert.ok(!/undefined|null/.test(body));
});

test('اللينك على الريبو الصح وبيرمّز القيم', () => {
  const url = reportIssueUrl({ slug: 'a b', code: 'C', title: 'سؤال عن "التست"' });
  assert.ok(url.startsWith(`https://github.com/${REPO}/issues/new?`));
  const params = new URL(url).searchParams;
  assert.equal(params.get('title'), '[مسألة C] سؤال عن "التست"');
  assert.ok(params.get('body').includes('/problem/a b'));
  assert.equal(params.get('labels'), 'problem-report');
});

test('عنوان الموقع اللي في الآخر بيتشال قبل التركيب', () => {
  const body = reportIssueBody({ slug: 'x', siteUrl: 'https://example.test/' });
  assert.ok(body.includes('https://example.test/problem/x'));
  assert.ok(!body.includes('example.test//problem'));
});
