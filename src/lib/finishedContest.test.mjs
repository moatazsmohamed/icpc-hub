/**
 * مسابقة خلصت: الصفحة كانت بتعرض بادج «يتجمّد عند 2:58 ص» وبادج «لحظي» على
 * تغذية مفيش فيها تحديث، وتقول «مفيش تسليمات لسه» كأن فيه حاجة جاية.
 * الاختبار ده بيثبت إن الحالتين مربوطين بحالة `finished`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../pages/LiveContest.jsx', import.meta.url), 'utf8');

test('بادج التجميد مابيظهرش في مسابقة خلصت', () => {
  assert.match(src, /\{!finished && \(\s*<span className=\{`badge \$\{contest\.frozen/, 'بادج التجميد لسه بيظهر بعد النهاية');
});

test('بادج «لحظي» مابيظهرش في مسابقة خلصت', () => {
  assert.match(src, /\{!finished && \(\s*<span className="badge badge--live"/, 'بادج «لحظي» لسه بيظهر بعد النهاية');
});

test('النص الفاضي بيبقى صيغة ماضي في مسابقة خلصت', () => {
  assert.match(src, /finished\s*\n?\s*\? t\('مفيش تسليمات في المسابقة دي\.'\)/, 'مفيش صيغة ماضي للنص الفاضي');
});
