import test from 'node:test';
import assert from 'node:assert/strict';

import { analysisCoverage } from './analysisCoverage.js';

test('كل التسليمات محمّلة: مفيش تحذير', () => {
  assert.deepEqual(analysisCoverage({ shown: 40, total: 40 }), { shown: 40, total: 40, truncated: false });
  assert.equal(analysisCoverage({ shown: 40, total: null }).truncated, false);
});

test('فيه تسليمات أقدم من النافذة: بنقول', () => {
  const c = analysisCoverage({ shown: 100, total: 234 });
  assert.equal(c.truncated, true);
  assert.equal(c.total, 234);
  // إجمالي بايظ أصغر من المعروض = بنتجاهله بدل ما نقول رقم غلط.
  assert.equal(analysisCoverage({ shown: 100, total: 50 }).truncated, false);
});
