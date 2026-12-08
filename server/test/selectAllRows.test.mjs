/**
 * اختبارات قراءة الجداول الكبيرة على صفحات.
 *
 * السبب: PostgREST بيرجّع 1000 صف كحد أقصى في الرد الواحد ويقصّ الباقي من غير
 * أي خطأ. لوحة الإدارة كانت بتعدّ تستات المسائل باستعلام واحد، فالمسائل اللي
 * صفوفها بعد أول 1000 كانت بتطلع "0 تستات" والإجمالي بيطلع 1000 بالظبط.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { selectAllRows } from '../src/lib/supabase.js';

/** استعلام مزيف بيحاكي PostgREST: أقصى 1000 صف في الرد الواحد. */
function fakeQuery(total, { cap = 1000, failOnCall = 0 } = {}) {
  const rows = Array.from({ length: total }, (_, i) => ({ id: String(i).padStart(6, '0') }));
  let calls = 0;
  const make = () => ({
    range(from, to) {
      calls += 1;
      if (failOnCall && calls === failOnCall) {
        return Promise.resolve({ data: null, error: new Error('db down') });
      }
      const size = Math.min(to - from + 1, cap, Math.max(0, rows.length - from));
      return Promise.resolve({ data: rows.slice(from, from + size), error: null });
    },
  });
  return { make, rows, calls: () => calls };
}

test('السقف الافتراضي لرد واحد = 1000 صف (السبب الأصلي للباج)', async () => {
  const q = fakeQuery(3625);
  const one = await q.make().range(0, 3624);
  assert.equal(one.data.length, 1000, 'الرد الواحد بيتقص عند 1000');
});

test('selectAllRows بترجّع كل الصفوف حتى لو أكبر من 1000', async () => {
  const q = fakeQuery(3625);
  const all = await selectAllRows(q.make);
  assert.equal(all.length, 3625);
  assert.equal(q.calls(), 4, 'أربع صفحات: 1000 + 1000 + 1000 + 625');
  assert.equal(new Set(all.map((r) => r.id)).size, 3625, 'مفيش صف متكرر');
});

test('جدول أصغر من الصفحة بيتقري بنداء واحد', async () => {
  const q = fakeQuery(545);
  const all = await selectAllRows(q.make);
  assert.equal(all.length, 545);
  assert.equal(q.calls(), 1);
});

test('جدول فاضي بيرجع قايمة فاضية', async () => {
  const q = fakeQuery(0);
  const all = await selectAllRows(q.make);
  assert.deepEqual(all, []);
  assert.equal(q.calls(), 1);
});

test('خطأ من القاعدة بيطلع كخطأ مش كقايمة ناقصة', async () => {
  const q = fakeQuery(2500, { failOnCall: 2 });
  await assert.rejects(() => selectAllRows(q.make), /db down/);
});
