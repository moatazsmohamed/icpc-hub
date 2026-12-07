/**
 * اختبارات التلميحات: السيرفر هو اللي بيحدد المستوى، والعميل مش قادر يتخطى الخصم.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  openedLevelFromRecords,
  nextHintLevel,
  hintPenaltyPct,
  openedHints,
  loadOpenedLevel,
} from '../src/lib/hintAccess.js';

const HINTS = [
  { level: 1, title: 'ابدأ من المدخلات', text: '…', penalty_pct: 10 },
  { level: 2, title: 'فكّر في الحدود', text: '…', penalty_pct: 15 },
  { level: 3, title: 'جرّب مثال صغير', text: '…', penalty_pct: 20 },
];

test('أعلى مستوى مفتوح بيتقرا من السجلات', () => {
  assert.equal(openedLevelFromRecords([]), 0);
  assert.equal(openedLevelFromRecords(undefined), 0);
  assert.equal(openedLevelFromRecords([{ meta: { level: 2 } }, { meta: { level: 1 } }]), 2);
  assert.equal(openedLevelFromRecords([{ meta: {} }, { meta: { level: 'x' } }]), 0);
});

test('التلميح اللي بعده: أصغر مستوى أكبر من المفتوح', () => {
  assert.equal(nextHintLevel({ hints: HINTS, openedLevel: 0 }), 1);
  assert.equal(nextHintLevel({ hints: HINTS, openedLevel: 1 }), 2);
  assert.equal(nextHintLevel({ hints: HINTS, openedLevel: 3 }), null);
  // مستويات مش متتابعة: بعد 1 بييجي 3
  assert.equal(nextHintLevel({ hints: [{ level: 1 }, { level: 3 }], openedLevel: 1 }), 3);
  assert.equal(nextHintLevel({ hints: [], openedLevel: 0 }), null);
});

test('الخصم بيتجمع وبيتقص عند 100%', () => {
  assert.equal(hintPenaltyPct(HINTS, 0), 0);
  assert.equal(hintPenaltyPct(HINTS, 1), 10);
  assert.equal(hintPenaltyPct(HINTS, 2), 25);
  assert.equal(
    hintPenaltyPct([{ level: 1, penalty_pct: 60 }, { level: 2, penalty_pct: 60 }], 2),
    100,
  );
});

test('المفتوح بس هو اللي ليه نص', () => {
  const visible = openedHints(HINTS, 2);
  assert.deepEqual(visible.map((h) => h.level), [1, 2]);
  assert.equal(visible.some((h) => h.level === 3), false);
  assert.deepEqual(openedHints(HINTS, 0), []);
});

test('loadOpenedLevel بيقرا من audit_log بعملية الفتح والمسألة', async () => {
  const queries = [];
  const fake = {
    from(table) {
      const q = {
        table,
        filters: {},
        select(cols) {
          q.cols = cols;
          return q;
        },
        eq(col, val) {
          q.filters[col] = val;
          return q;
        },
        order() {
          return q;
        },
        limit(n) {
          queries.push({ table: q.table, filters: q.filters, limit: n });
          return Promise.resolve({ data: [{ meta: { level: 2 } }, { meta: { level: 1 } }], error: null });
        },
      };
      return q;
    },
  };

  const level = await loadOpenedLevel(fake, { userId: 'u1', problemId: 'p1' });
  assert.equal(level, 2);
  assert.equal(queries[0].table, 'audit_log');
  assert.equal(queries[0].filters.action, 'hint.opened');
  assert.equal(queries[0].filters.target, 'p1');
  assert.equal(queries[0].filters.user_id, 'u1');
});

test('من غير مستخدم أو مسألة: مفيش قراءة أصلًا', async () => {
  const fake = {
    from() {
      throw new Error('ماكانش المفروض يتعمل استعلام');
    },
  };
  assert.equal(await loadOpenedLevel(fake, { userId: null, problemId: 'p1' }), 0);
  assert.equal(await loadOpenedLevel(fake, { userId: 'u1', problemId: null }), 0);
});
