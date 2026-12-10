/**
 * محوّلات لوحة الإدارة — من شكل الـ API لشكل الشاشة وبالعكس.
 * كلها دوال نقية (مفيش fetch ولا React) عشان تتختبر لوحدها.
 */
import { problemCode } from './problemCode.js';

const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];

/** قايمة المسائل: صف لكل مسألة + الإجماليات. */
export function problemRowsFromApi(payload) {
  const items = Array.isArray(payload?.items) ? payload.items : [];
  return {
    items: items.map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.title,
      topic: p.topic,
      difficulty: DIFFICULTIES.includes(p.difficulty) ? p.difficulty : 'Easy',
      points: Number(p.points ?? 0),
      published: Boolean(p.is_published),
      tests: Number(p.tests_total ?? 0),
      hints: Number(p.hints_total ?? 0),
      updatedAt: p.updated_at ?? p.created_at ?? null,
    })),
    totals: payload?.totals ?? {
      problems: items.length,
      published: items.filter((p) => p.is_published).length,
      drafts: items.filter((p) => !p.is_published).length,
      tests: items.reduce((sum, p) => sum + Number(p.tests_total ?? 0), 0),
    },
  };
}

/** المسائل مقسومة: مسودات الأول (اللي محتاجة شغل)، وبعدها المنشورة. */
export function sortProblemsForAdmin(items) {
  return [...items].sort((a, b) => {
    if (a.published !== b.published) return a.published ? 1 : -1;
    return String(a.title).localeCompare(String(b.title), 'ar');
  });
}

/** جسم التعديل: الحقول المعروفة بس، والأرقام أرقام، والفاضي بيتشال. */
export function problemPatchBody(form) {
  const body = {};
  const text = (key) => {
    const v = String(form?.[key] ?? '').trim();
    if (v) body[key] = v;
  };
  text('title');
  text('topic');
  text('statement_ar');
  if (DIFFICULTIES.includes(form?.difficulty)) body.difficulty = form.difficulty;

  const number = (key, min, max) => {
    const raw = form?.[key];
    if (raw === '' || raw == null) return;
    const n = Number(raw);
    if (Number.isFinite(n) && n >= min && n <= max) body[key] = n;
  };
  number('points', 0, 10000);
  number('time_limit_ms', 100, 15000);
  number('memory_limit_mb', 16, 1024);

  if (typeof form?.is_published === 'boolean') body.is_published = form.is_published;
  return body;
}

/** قايمة المسابقات: صف لكل مسابقة مع مسائلها بترتيبها. */
export function contestRowsFromApi(payload) {
  const items = Array.isArray(payload?.items) ? payload.items : [];
  return items.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    startTime: c.start_time,
    endTime: c.end_time,
    freezeMinutes: Number(c.freeze_minutes ?? 60),
    isPublic: Boolean(c.is_public),
    problems: Array.isArray(c.problems) ? [...c.problems].sort((a, b) => a.ordinal - b.ordinal) : [],
  }));
}

/** ISO → قيمة <input type="datetime-local"> بالتوقيت المحلي. */
export function toDateTimeLocal(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** قيمة <input type="datetime-local"> → ISO UTC، أو null لو مش صالحة. */
export function fromDateTimeLocal(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

/** جسم إنشاء/تعديل مسابقة. التعديل مابيبعتش الـ slug (مش بيتغيّر). */
export function contestFormBody(form, { mode = 'create' } = {}) {
  const body = {
    name: String(form?.name ?? '').trim(),
    start_time: fromDateTimeLocal(form?.start_time),
    end_time: fromDateTimeLocal(form?.end_time),
    freeze_minutes: Number(form?.freeze_minutes ?? 60),
    is_public: Boolean(form?.is_public),
  };
  if (mode === 'create') body.slug = String(form?.slug ?? '').trim();
  return body;
}

/**
 * خطة حفظ المسابقة: إنشاء ولا تعديل، ومعاها المسائل المختارة بترتيبها.
 *
 * اللي كان بيحصل: «مسابقة جديدة» كانت بتحفظ المسابقة بس، والمسائل المختارة
 * بتتنسى — فبعد الحفظ بتظهر «مفيش مسائل مربوطة» رغم إن الأدمن اختارها.
 * الخطة بتخلي الربط خطوة إجبارية في الحالتين، مش اختيارية في التعديل بس.
 */
export function contestSavePlan(draft) {
  const payload = contestFormBody(draft?.form, { mode: draft?.mode });
  const problemIds = Array.isArray(draft?.selected) ? [...draft.selected] : [];
  if (draft?.mode === 'create') return { mode: 'create', payload, problemIds };
  const { slug, ...patch } = payload;
  return { mode: 'edit', id: draft?.id, patch, problemIds };
}

/** المسائل المختارة للمسابقة بترتيبها وحروفها (معاينة قبل الحفظ). */
export function contestSelectionPreview(selectedIds) {
  return (Array.isArray(selectedIds) ? selectedIds : []).map((id, i) => ({ problem_id: id, code: problemCode(i) }));
}

/** إضافة/شيل مسألة من الاختيار مع الحفاظ على الترتيب. */
export function toggleSelection(selectedIds, problemId) {
  const list = Array.isArray(selectedIds) ? selectedIds : [];
  return list.includes(problemId) ? list.filter((id) => id !== problemId) : [...list, problemId];
}

/** المسابقة مظبوطة؟ نفس قاعدة السيرفر، عشان الزرار يتقفل قبل النداء. */
export function contestFormError(form) {
  const start = fromDateTimeLocal(form?.start_time);
  const end = fromDateTimeLocal(form?.end_time);
  if (!String(form?.name ?? '').trim()) return 'اكتب اسم المسابقة';
  if (!start || !end) return 'حدد وقت البداية والنهاية';
  if (Date.parse(end) <= Date.parse(start)) return 'وقت النهاية لازم يكون بعد البداية';
  return null;
}

/**
 * ids المسائل المربوطة بأي مسابقة.
 *
 * القفل قبل بداية المسابقة بيشتغل من لحظة الربط، مش من لحظة النشر، فلوحة
 * الأدمن بتحذّر الأدمن لو بينشر مسألة مش مربوطة بأي مسابقة.
 */
export function linkedProblemIds(contests) {
  const ids = new Set();
  for (const contest of contests ?? []) {
    for (const link of contest?.problems ?? []) {
      if (link?.problem_id) ids.add(link.problem_id);
    }
  }
  return ids;
}
