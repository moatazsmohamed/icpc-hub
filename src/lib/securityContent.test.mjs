import test from 'node:test';
import assert from 'node:assert/strict';
import { SECURITY_CONTENT } from './securityContent.js';

const LANGS = ['ar', 'en'];

/**
 * النسختين لازم يكونوا نفس الشكل بالحرف: نفس عدد الأقسام، نفس ترتيب الأرقام،
 * ونفس عدد البنود في كل قسم. من غير كده الترجمة بتفقد بند في صمت.
 */
test('النسختين العربية والإنجليزية بنفس الهيكل', () => {
  const ar = SECURITY_CONTENT.ar;
  const en = SECURITY_CONTENT.en;

  assert.equal(ar.sections.length, en.sections.length, 'عدد الأقسام');
  assert.equal(ar.stats.length, en.stats.length, 'عدد الإحصاءات');
  assert.equal(ar.known.rows.length, en.known.rows.length, 'عدد القيود المعروفة');
  assert.equal(ar.verify.lines.length, en.verify.lines.length, 'عدد أوامر التحقق');

  ar.sections.forEach((section, i) => {
    const other = en.sections[i];
    assert.equal(section.num, other.num, `رقم القسم ${i}`);
    assert.equal(
      section.rows?.length ?? 0,
      other.rows?.length ?? 0,
      `بنود القسم ${section.num}`,
    );
    assert.equal(
      section.table?.rows.length ?? 0,
      other.table?.rows.length ?? 0,
      `صفوف جدول القسم ${section.num}`,
    );
  });
});

test('مفيش نص فاضي في أي نسخة', () => {
  for (const lang of LANGS) {
    const c = SECURITY_CONTENT[lang];
    const strings = [c.badge, c.title, c.lead, c.meta, c.foot, c.verify.title, c.known.title];
    for (const section of c.sections) {
      strings.push(section.title, section.intro);
      for (const row of section.rows ?? []) strings.push(row.k, row.v, row.where);
      for (const row of section.table?.rows ?? []) strings.push(row[0], row[1]);
      if (section.note) strings.push(section.note);
    }
    for (const stat of c.stats) strings.push(stat.value, stat.label);
    for (const row of c.known.rows) strings.push(row.k, row.v);
    // سطور فاضية في بلوك الأوامر مسموحة (مسافات للقراءة بس)
    for (const line of c.verify.lines) if (line.trim()) strings.push(line);

    strings.forEach((value, i) => {
      assert.equal(typeof value, 'string', `${lang} #${i} نوع`);
      assert.ok(value.trim().length > 0, `${lang} #${i} نص فاضي`);
    });
  }
});

test('كل بند بيذكر مكانه في الكود', () => {
  for (const lang of LANGS) {
    for (const section of SECURITY_CONTENT[lang].sections) {
      for (const row of section.rows ?? []) {
        assert.match(row.where, /^[\w./-]+$/, `${lang}: ${row.k} من غير مسار كود صالح`);
      }
    }
  }
});
