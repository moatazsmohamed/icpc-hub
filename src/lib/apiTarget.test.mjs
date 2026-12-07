import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { apiTarget } from './api.js';
import { EN_DICT } from '../i18n/dict/index.js';

/**
 * النشرة بتتبني من غير متغيرات بيئة، ووقتها ممنوع أي عنوان محلي يظهر للمستخدم.
 * العنوان اللي في متغير البيئة هو اللي بيتعرض، ولو مفيش متغير بنقول كلام عام.
 */
const NOTE_WITH_HOST = 'تسجيل الدخول وإنشاء الحساب بيتبعتوا للـ API الحقيقي على {host}. مفيش أي مفتاح أو سر مخزّن في كود الواجهة، والتوكن بيتخزن في الجلسة بس. وضع الديمو بيشغّل نفس الصفحات ببيانات تجريبية لما الـ API مش متاح.';
const NOTE_GENERIC = 'تسجيل الدخول وإنشاء الحساب بيتبعتوا لسيرفر المنصة. مفيش أي مفتاح أو سر مخزّن في كود الواجهة، والتوكن بيتخزن في الجلسة بس. وضع الديمو بيشغّل نفس الصفحات ببيانات تجريبية لما السيرفر مش متاح.';

test('العنوان المهيّأ بيطلع منه الـ host بس', () => {
  const t = apiTarget({ VITE_API_URL: 'https://icpc-api.example.com/v1/' });
  assert.equal(t.configured, true);
  assert.equal(t.base, 'https://icpc-api.example.com/v1');
  assert.equal(t.host, 'icpc-api.example.com');
});

test('من غير متغير بيئة مفيش host خالص والـ base بيرجع للمحلي', () => {
  for (const env of [{}, { VITE_API_URL: '' }, { VITE_API_URL: '   ' }, { VITE_API_URL: undefined }, { VITE_API_URL: null }]) {
    const t = apiTarget(env);
    assert.equal(t.configured, false);
    assert.equal(t.host, '', 'مفيش host لما المتغير مش موجود');
    assert.equal(t.base, 'http://localhost:8787');
  }
});

test('لو المتغير مش URL كامل بنعرضه زي ما هو بدل ما نكسر الصفحة', () => {
  const t = apiTarget({ VITE_API_URL: '/api/' });
  assert.equal(t.configured, true);
  assert.equal(t.base, '/api');
  assert.equal(t.host, '/api');
});

test('النصين موجودين في القاموس ومترجمين للإنجليزي', () => {
  assert.ok(EN_DICT[NOTE_WITH_HOST], 'نص العنوان المهيّأ مش في القاموس');
  assert.ok(EN_DICT[NOTE_GENERIC], 'النص العام مش في القاموس');
  assert.match(EN_DICT[NOTE_WITH_HOST], /\{host\}/);
});

test('النص العام مفيهوش أي عنوان', () => {
  assert.doesNotMatch(NOTE_GENERIC, /localhost|127\.0\.0\.1|https?:\/\/|:\d{2,5}/);
  assert.doesNotMatch(EN_DICT[NOTE_GENERIC], /localhost|127\.0\.0\.1|https?:\/\/|:\d{2,5}/);
});

test('صفحة الدخول مبتحطش API_BASE في النص', () => {
  const login = readFileSync(new URL('../pages/Login.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(login, /API_BASE/, 'الصفحة لسه بتستخدم API_BASE (اللي فيه العنوان المحلي)');
  assert.match(login, /API_CONFIGURED/);
  assert.match(login, /API_HOST/);
});
