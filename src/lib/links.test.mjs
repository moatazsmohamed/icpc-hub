import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * مفيش لينك ميت: كل `to="/..."` ثابت في الصفحات والمكوّنات لازم يطابق مسار
 * مسجّل في الراوتر. اللينكات اللي جواها تعبير ({`/problem/${slug}`}) مش
 * بتتغطى هنا لأن المسار بيتحدد وقت التشغيل.
 */
const root = new URL('..', import.meta.url);
const appSource = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
const routePaths = [...appSource.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]);

function routeMatcher(path) {
  const pattern = path
    .split('/')
    .map((part) => (part.startsWith(':') ? '[^/]+' : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('/');
  return new RegExp(`^${pattern}$`);
}

const matchers = routePaths.map(routeMatcher);

function sourceFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.jsx$/.test(entry.name)) out.push(full);
  }
  return out;
}

// fileURLToPath مش pathname — pathname متشفّر وبيبدأ بـ / على ويندوز.
const files = [...sourceFiles(fileURLToPath(new URL('../pages', import.meta.url))), ...sourceFiles(fileURLToPath(new URL('../components', import.meta.url)))];

function staticLinks(source) {
  const links = [];
  for (const match of source.matchAll(/to="([^"{]+)"/g)) {
    const raw = match[1].trim();
    if (!raw || raw === '#') continue;
    links.push(raw.split('?')[0].split('#')[0] || '/');
  }
  return links;
}

test('كل لينك ثابت في الواجهة بيوصل لمسار مسجّل', () => {
  assert.ok(matchers.length > 0, 'الراوتر مفيهوش مسارات');
  const dead = [];
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    for (const link of staticLinks(source)) {
      if (!matchers.some((matcher) => matcher.test(link))) {
        dead.push(`${file.split('/src/')[1]} -> ${link}`);
      }
    }
  }
  assert.deepEqual(dead, [], 'لينكات ميتة: ' + dead.join(', '));
});

test('فيه لينكات كفاية عشان الاختبار يبقى له معنى', () => {
  const total = files.reduce((sum, file) => sum + staticLinks(readFileSync(file, 'utf8')).length, 0);
  assert.ok(total > 20, `عدد اللينكات الثابتة قليل جدًا: ${total}`);
});
