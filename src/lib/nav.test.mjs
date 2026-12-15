import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { NAV_LINKS, navLinksFor, isNavActive } from './nav.js';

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

test('navLinksFor بيكيّف الروابط مع الدور: الزائر والطالب والمدرب والأدمن', () => {
  const tos = (links) => links.map((l) => l.to);

  const guest = tos(navLinksFor(null));
  assert.ok(!guest.includes('/coach'), 'الزائر مايشوفش لوحة المدرب');
  assert.ok(!guest.includes('/community'), 'الزائر مايشوفش المجتمع');
  assert.ok(!guest.includes('/submissions'), 'الزائر مايشوفش تسليماته');
  assert.ok(!guest.includes('/profile'), 'الزائر مايشوفش ملفه');
  assert.ok(guest.includes('/problems') && guest.includes('/contest'), 'الزائر يشوف الصفحات العامة');

  const studentLinks = navLinksFor('student');
  const student = tos(studentLinks);
  // الطالب بيعمل فريقه بنفسه، فالصفحة عنده اسمها «فريقي» مش «لوحة المدرب».
  assert.ok(student.includes('/coach'), 'الطالب لازم يوصل لصفحة فريقه');
  assert.equal(studentLinks.find((l) => l.to === '/coach').label, 'فريقي');
  assert.ok(student.includes('/profile') && student.includes('/community'), 'الطالب يشوف ملفه ومجتمعه');
  assert.ok(!student.includes('/admin'), 'الطالب مايشوفش لوحة الإدارة');

  const coach = tos(navLinksFor('coach'));
  assert.ok(coach.includes('/coach'), 'المدرب يشوف لوحته');
  assert.ok(!coach.includes('/admin'), 'المدرب مايشوفش لوحة الإدارة');

  const admin = tos(navLinksFor('admin'));
  assert.ok(admin.includes('/coach') && admin.includes('/admin'), 'الأدمن يشوف الكل');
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
