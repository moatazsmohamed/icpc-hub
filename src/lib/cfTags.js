/**
 * ربط وسوم Codeforces بمواضيع بنك مسائل المنصة.
 *
 * Codeforces بتوصف كل مسألة بمجموعة وسوم إنجليزي (dp, graphs, greedy…).
 * بنكنا بيستخدم مواضيع عربية/إنجليزي محدودة، فالخريطة دي بتقول أقرب موضوع
 * في بنكنا لكل وسم. الربط ده اقتراح تدريب — مش تصنيف رسمي للمسألة.
 */

export const TAG_TO_TOPIC = {
  dp: 'DP',
  graphs: 'Graphs',
  'graph matchings': 'Graphs',
  'shortest paths': 'Graphs',
  'dfs and similar': 'Graphs',
  'dsu': 'Graphs',
  greedy: 'Greedy',
  strings: 'Strings',
  'string suffix structures': 'Strings',
  math: 'Math',
  'number theory': 'Number Theory',
  combinatorics: 'Math',
  'data structures': 'Data Structures',
  'binary search': 'Binary Search',
  bitmasks: 'Bitmask',
  'bitmask': 'Bitmask',
  'two pointers': 'Two Pointers',
  sortings: 'Sorting',
  implementation: 'Implementation',
  'constructive algorithms': 'Implementation',
  brute: 'Brute Force',
  'brute force': 'Brute Force',
  geometry: 'Geometry',
  trees: 'Trees',
};

/** مواضيع بنكنا المرشحة لمسألة، الأقرب أولًا (بحد أقصى اثنين). */
export function topicsForTags(tags = []) {
  const out = [];
  for (const tag of tags ?? []) {
    const topic = TAG_TO_TOPIC[String(tag).toLowerCase().trim()];
    if (topic && !out.includes(topic)) out.push(topic);
  }
  return out.slice(0, 2);
}

/**
 * مستوى التدريب المقترح من حرف المسألة — تقدير، مش تصنيف رسمي.
 * A/B سهل، C/D متوسط، E وأبعد صعب.
 */
export function suggestedLevel(index) {
  const letter = String(index ?? '').toUpperCase();
  if (['A', 'B'].includes(letter)) return 'Easy';
  if (['C', 'D'].includes(letter)) return 'Medium';
  return 'Hard';
}

/** لينك بنك المسائل مفلتر على الموضوع والمستوى. */
export function bankLink(topic, difficulty) {
  const params = new URLSearchParams();
  if (topic) params.set('topic', topic);
  if (difficulty) params.set('difficulty', difficulty);
  const query = params.toString();
  return query ? `/problems?${query}` : '/problems';
}
