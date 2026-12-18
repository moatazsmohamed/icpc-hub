import test from 'node:test';
import assert from 'node:assert/strict';
import { canAnnounce, canManagePost, sortNewest, timeAgo, roleLabel } from './community.js';

test('canAnnounce: مدرب وأدمن بس', () => {
  assert.equal(canAnnounce('student'), false);
  assert.equal(canAnnounce('coach'), true);
  assert.equal(canAnnounce('admin'), true);
  assert.equal(canAnnounce(undefined), false);
});

test('canManagePost: صاحب المنشور أو الأدمن', () => {
  const post = { author: { id: 'u1' } };
  assert.equal(canManagePost({ userId: 'u1', role: 'student', post }), true);
  assert.equal(canManagePost({ userId: 'u2', role: 'student', post }), false);
  assert.equal(canManagePost({ userId: 'u2', role: 'admin', post }), true);
  assert.equal(canManagePost({ userId: 'u1', role: 'student', post: null }), false);
});

test('sortNewest: الأحدث الأول', () => {
  const items = [
    { id: 'a', created_at: '2026-12-08T00:00:00Z' },
    { id: 'b', created_at: '2026-12-08T02:00:00Z' },
    { id: 'c', created_at: '2026-12-08T01:00:00Z' },
  ];
  assert.deepEqual(sortNewest(items).map((i) => i.id), ['b', 'c', 'a']);
});

test('timeAgo: دقايق وساعات وأيام', () => {
  const now = Date.parse('2026-12-08T12:00:00Z');
  assert.equal(timeAgo('2026-12-08T11:59:30Z', now), 'دلوقتي');
  assert.equal(timeAgo('2026-12-08T11:30:00Z', now), '30 دقيقة');
  assert.equal(timeAgo('2026-12-08T09:00:00Z', now), '3 ساعة');
  assert.equal(timeAgo('2026-12-06T12:00:00Z', now), '2 يوم');
});

test('roleLabel', () => {
  assert.equal(roleLabel('admin'), 'أدمن');
  assert.equal(roleLabel('coach'), 'مدرب');
  assert.equal(roleLabel('student'), 'طالب');
});

test('timeAgo: الواجهة الإنجليزية بتاخد نص إنجليزي مش عربي', () => {
  const dict = { 'دلوقتي': 'just now', '{n} دقيقة': '{n} min', '{n} ساعة': '{n} h', '{n} يوم': '{n} d' };
  const t = (key, vars) => {
    const out = dict[key] ?? key;
    return vars && vars.n !== undefined ? out.replace('{n}', String(vars.n)) : out;
  };
  const now = Date.parse('2026-12-08T12:00:00Z');
  const en = (iso) => timeAgo(iso, now, { t, lang: 'en' });
  assert.equal(en('2026-12-08T11:59:30Z'), 'just now');
  assert.equal(en('2026-12-08T11:30:00Z'), '30 min');
  assert.equal(en('2026-12-08T09:00:00Z'), '3 h');
  assert.equal(en('2026-12-06T12:00:00Z'), '2 d');
  // من غير مترجم: نفس العربي القديم بالظبط (مفيش كسر للسلوك).
  assert.equal(timeAgo('2026-12-08T11:30:00Z', now), '30 دقيقة');
});
