import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { NAV_LINKS, isNavActive } from './nav.js';

/**
 * روابط التنقّل مصدرها واحد للسايدبار وقائمة الموبايل، فلازم تكون كلها
 * مسارات حقيقية موجودة في الراوتر — وإلا الرابط بيبقى ميت على الاتنين.
 */
const appSource = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
const routePaths = [...appSource.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]);

test('كل روابط التنقّل مسارات مسجّلة في App.jsx', () => {
  assert.ok(routePaths.length >= NAV_LINKS.length, 'الراوتر فيه مسارات أقل من روابط التنقّل');
  for (const { to } of NAV_LINKS) {
    assert.ok(routePaths.includes(to), `الرابط ${to} مش موجود في الراوتر`);
  }
});

test('روابط التنقّل مالهاش تكرار وكلها فيها عنوان وأيقونة', () => {
  const paths = NAV_LINKS.map((l) => l.to);
  assert.equal(new Set(paths).size, paths.length, 'فيه مسار مكرر');
  for (const link of NAV_LINKS) {
    assert.match(link.to, /^\//, 'المسار لازم يبدأ بـ /');
    assert.ok(link.label && link.label.trim().length > 0, `رابط بدون عنوان: ${link.to}`);
    assert.ok(link.icon, `رابط بدون أيقونة: ${link.to}`);
  }
});

test('isNavActive بيميّز الصفحة الحالية وصفحة المسألة جوه بنك المسائل', () => {
  assert.equal(isNavActive('/problems', '/problems'), true);
  assert.equal(isNavActive('/problems', '/problem/p1'), true);
  assert.equal(isNavActive('/problems', '/contest'), false);
  assert.equal(isNavActive('/contest', '/contest'), true);
  assert.equal(isNavActive('/profile', '/problems'), false);
  // مسار مش معروف مابيضيّش حاجة
  assert.equal(isNavActive('/profile', '/problem/p1'), false);
});
