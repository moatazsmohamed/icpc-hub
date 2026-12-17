import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { profileNumbers } from './profileNumbers.js';

test('profileNumbers: أرقام ناقصة بتبقى صفر مش NaN', () => {
  const out = profileNumbers({ easy: 3 });
  assert.deepEqual(out, { easy: 3, medium: 0, hard: 0, total: 3, max: 3 });
  const empty = profileNumbers({});
  assert.equal(empty.max, 1, 'المقام مابينزلش تحت ١');
  assert.ok(Number.isFinite(empty.max));
  assert.equal(profileNumbers(undefined).max, 1);
});

test('البروفايل العام مايقعش لو الرد مفيهوش user', () => {
  const src = readFileSync(new URL('../pages/PublicProfile.jsx', import.meta.url), 'utf8');
  assert.match(src, /const user = data\?\.user \?\? null;/, 'لازم حماية قبل قراءة user.name');
  assert.match(src, /profileNumbers\(data\)/, 'الأرقام لازم تعدّي على المحوّل الآمن');
});
