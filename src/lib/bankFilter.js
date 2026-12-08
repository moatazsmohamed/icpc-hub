/**
 * فلترة بنك المسائل — منطق نقي (بدون React) عشان يتختبر لوحده.
 *
 * الفلاتر بتتجمع مع بعض (موضوع + مستوى + حالة الحل + كلمة بحث)، والترتيب
 * بيتطبق بعد الفلترة، والنتيجة ثابتة: نفس الفلاتر = نفس الترتيب.
 */

export const ALL = 'الكل';
export const STATUSES = ['all', 'solved', 'unsolved'];
export const SORTS = ['default', 'rate', 'rate-asc', 'hard'];

const DIFF_ORDER = { Easy: 0, Medium: 1, Hard: 2 };

export function normalizeQuery(query) {
  return String(query ?? '')
    .trim()
    .toLowerCase();
}

/** نص البحث بيغطي العنوان العربي، الاسم الإنجليزي، الموضوع، والتاجات. */
export function haystack(problem) {
  return [problem?.title, problem?.en, problem?.topic, ...(problem?.tags ?? [])]
    .filter((part) => part !== null && part !== undefined && String(part).length > 0)
    .map((part) => String(part).toLowerCase());
}

export function matchesFilters(problem, filters = {}) {
  if (!problem) return false;
  const { topic = ALL, difficulty = ALL, status = 'all', query = '' } = filters;

  if (topic && topic !== ALL && problem.topic !== topic) return false;
  if (difficulty && difficulty !== ALL && problem.difficulty !== difficulty) return false;
  if (status === 'solved' && !problem.solved) return false;
  if (status === 'unsolved' && problem.solved) return false;

  const q = normalizeQuery(query);
  if (!q) return true;
  return haystack(problem).some((part) => part.includes(q));
}

export function sortProblems(list, sort = 'default') {
  if (sort === 'rate') return [...list].sort((a, b) => b.solveRate - a.solveRate);
  if (sort === 'rate-asc') return [...list].sort((a, b) => a.solveRate - b.solveRate);
  if (sort === 'hard') {
    return [...list].sort(
      (a, b) => (DIFF_ORDER[b.difficulty] ?? 0) - (DIFF_ORDER[a.difficulty] ?? 0),
    );
  }
  return list;
}

export function filterProblems(items, filters = {}) {
  const matched = (items ?? []).filter((problem) => matchesFilters(problem, filters));
  return sortProblems(matched, filters.sort);
}

/** عدد المسائل لكل قيمة في عمود معين — بيتحط جنب الـ chip. */
export function countsBy(items, key) {
  const out = {};
  for (const item of items ?? []) {
    const value = item?.[key];
    if (value === undefined || value === null) continue;
    out[value] = (out[value] ?? 0) + 1;
  }
  return out;
}

export function countStatuses(items) {
  let solved = 0;
  for (const item of items ?? []) if (item?.solved) solved += 1;
  return { all: (items ?? []).length, solved, unsolved: (items ?? []).length - solved };
}

/** كام فلتر مشترك؟ عشان نعرض زرار "امسح الفلاتر" بس لما يبقى فيه حاجة نشيلها. */
export function activeFilterCount(filters = {}) {
  let count = 0;
  if (filters.topic && filters.topic !== ALL) count += 1;
  if (filters.difficulty && filters.difficulty !== ALL) count += 1;
  if (filters.status && filters.status !== 'all') count += 1;
  if (normalizeQuery(filters.query)) count += 1;
  return count;
}

/**
 * الفلاتر في الرابط (?topic=&level=&status=&q=&sort=) عشان الطالب يقدر
 * يبعت رابط الفلتر لزميله، والقيم الافتراضية مش بتتحط في الرابط.
 */
export function readFilters(searchParams) {
  const get = (name) => {
    if (!searchParams) return '';
    if (typeof searchParams.get === 'function') return searchParams.get(name) ?? '';
    return searchParams[name] ?? '';
  };
  const status = get('status');
  const sort = get('sort');
  return {
    topic: get('topic') || ALL,
    difficulty: get('level') || ALL,
    status: STATUSES.includes(status) ? status : 'all',
    query: get('q') || '',
    sort: SORTS.includes(sort) ? sort : 'default',
  };
}

export function writeFilters(filters = {}) {
  const out = {};
  if (filters.topic && filters.topic !== ALL) out.topic = filters.topic;
  if (filters.difficulty && filters.difficulty !== ALL) out.level = filters.difficulty;
  if (filters.status && filters.status !== 'all') out.status = filters.status;
  const q = normalizeQuery(filters.query);
  if (q) out.q = String(filters.query).trim();
  if (filters.sort && filters.sort !== 'default') out.sort = filters.sort;
  return out;
}

export function clearFilters() {
  return { topic: ALL, difficulty: ALL, status: 'all', query: '', sort: 'default' };
}
