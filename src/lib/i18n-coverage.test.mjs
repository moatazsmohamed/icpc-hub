/**
 * تغطية الترجمة: أي نص بيمر على t('...') لازم يكون له مقابل إنجليزي في القاموس
 * (أو قاعدة في patterns.js للنصوص اللي بتتولّد وقت التشغيل).
 *
 * من غير الاختبار ده، نصوص جديدة بتتضاف عربي وبس، والمستخدم اللي بيحوّل
 * للإنجليزي بيلاقي جُمل عربي وسط الصفحة.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { EN_DICT } from '../i18n/dict/index.js';
import PATTERNS from '../i18n/dict/patterns.js';

// fileURLToPath مش pathname: على ويندوز pathname بيبقى /C:/... ومتشفّر (non-ASCII)،
// فبيبوّظ المسار لو اسم المجلد فيه حروف غير لاتينية.
const SRC = fileURLToPath(new URL('..', import.meta.url));

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(jsx|js)$/.test(entry.name) && !entry.name.endsWith('.test.mjs')) out.push(full);
  }
  return out;
}

function keysInSource() {
  const keys = new Map();
  for (const file of walk(SRC)) {
    const src = fs.readFileSync(file, 'utf8');
    for (const m of src.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) {
      const key = m[1].replace(/\\'/g, "'");
      if (!keys.has(key)) keys.set(key, path.relative(SRC, file));
    }
  }
  return keys;
}

const covered = (key) =>
  EN_DICT[key] !== undefined || PATTERNS.some(([re]) => re.test(key));

test('كل نص t(…) له ترجمة إنجليزي أو قاعدة نمط', () => {
  const missing = [...keysInSource().entries()]
    .filter(([key]) => !covered(key))
    .map(([key, file]) => `${file}: ${key}`);

  assert.deepEqual(missing, [], `نصوص من غير ترجمة إنجليزي:\n${missing.join('\n')}`);
});

test('مفيش ترجمة فاضية أو نسخة عربي من نفس النص', () => {
  // أسماء النتائج (Accepted, Wrong Answer…) إنجليزي أصلًا، فتكرارها كنفس النص
  // مقبول؛ اللي مرفوض: قيمة فاضية، أو مفتاح عربي قيمته نفس المفتاح.
  const ARABIC = /[\u0600-\u06FF]/;
  const bad = Object.entries(EN_DICT)
    .filter(([ar, en]) => typeof en !== 'string' || !en.trim() || (en === ar && ARABIC.test(ar)))
    .map(([ar]) => ar);
  assert.deepEqual(bad, [], `مدخلات قاموس فاضية أو عربي زي ما هي: ${bad.join(' | ')}`);
});
