/**
 * جراف المعرفة — المسائل والمواضيع والمتطلبات السابقة، والتوصيات المبنية عليه.
 *
 * الملف ده **حسابي بحت**: بياخد مصفوفتين (مسائل + حلول) ويبني جراف في الذاكرة،
 * وبعدها بيجاوب على تلات أسئلة:
 *   ١) «اللي حل X جرّب Y»  → nextProblems
 *   ٢) المتطلبات السابقة    → prerequisitesOf
 *   ٣) مسار تعلّم للطالب    → learningPath
 *
 * ليه في الذاكرة مش Cypher؟ عشان نفس المنطق يشتغل على Postgres النهاردة وعلى
 * Memgraph بكرة من غير ما يتكتب مرتين: المصدر بيتغيّر (graphStore)، والقرار
 * هنا واحد. أي طبقة تخزين جراف لازم ترجّع نفس الشكل اللي هنا.
 */

export const DIFFICULTY_ORDER = ['Easy', 'Medium', 'Hard'];

const rank = (difficulty) => {
  const index = DIFFICULTY_ORDER.indexOf(difficulty);
  return index === -1 ? 1 : index;
};

/**
 * @param problems [{ id, slug, title, topic, difficulty, tags }]
 * @param solves   [{ userId, problemId }] — حلول مقبولة بس
 */
export function buildGraph(problems = [], solves = []) {
  const nodes = new Map();
  for (const problem of problems) {
    nodes.set(problem.id, {
      id: problem.id,
      slug: problem.slug,
      title: problem.title,
      topic: problem.topic,
      difficulty: problem.difficulty,
      tags: Array.isArray(problem.tags) ? problem.tags : [],
      solvers: new Set(),
    });
  }

  for (const solve of solves) {
    const node = nodes.get(solve.problemId);
    if (node) node.solvers.add(solve.userId);
  }

  // مسائل نفس الموضوع بترتيب الصعوبة: دي الحافة اللي بتصنع «اللي بعدها».
  const byTopic = new Map();
  for (const node of nodes.values()) {
    if (!byTopic.has(node.topic)) byTopic.set(node.topic, []);
    byTopic.get(node.topic).push(node);
  }
  for (const list of byTopic.values()) list.sort((a, b) => rank(a.difficulty) - rank(b.difficulty) || a.title.localeCompare(b.title));

  return { nodes, byTopic, problemCount: nodes.size, solveCount: solves.length };
}

/**
 * «اللي حل المسألة دي جرّب إيه بعدها»: مسائل نفس الموضوع، أصعب منها أو زيها،
 * ومرتبة بعدد الناس اللي حلوا الاتنين. لو مفيش مشاركين مشتركين، بنرجع للمسألة
 * اللي بعدها في ترتيب الصعوبة جوه الموضوع — توصية مفهومة مش رقم مخترع.
 */
export function nextProblems(graph, problemId, { limit = 3 } = {}) {
  const source = graph.nodes.get(problemId);
  if (!source) return [];
  const sourceRank = rank(source.difficulty);
  const candidates = (graph.byTopic.get(source.topic) ?? []).filter((node) => node.id !== source.id);
  const scored = candidates.map((node) => {
    let together = 0;
    for (const solver of node.solvers) if (source.solvers.has(solver)) together += 1;
    return {
      problem: node,
      together,
      rankGap: Math.abs(rank(node.difficulty) - sourceRank),
      harder: rank(node.difficulty) >= sourceRank,
    };
  });
  scored.sort((a, b) => {
    if (a.together !== b.together) return b.together - a.together;
    if (a.harder !== b.harder) return a.harder ? -1 : 1;
    return a.rankGap - b.rankGap || a.problem.title.localeCompare(b.problem.title);
  });
  return scored.slice(0, limit).map((row) => publicNode(row.problem, { together: row.together }));
}

/** المتطلبات السابقة: أسهل مسائل نفس الموضوع اللي بتُحل قبلها عادةً. */
export function prerequisitesOf(graph, problemId, { limit = 3 } = {}) {
  const source = graph.nodes.get(problemId);
  if (!source) return [];
  const sourceRank = rank(source.difficulty);
  return (graph.byTopic.get(source.topic) ?? [])
    .filter((node) => node.id !== source.id && rank(node.difficulty) < sourceRank)
    .slice()
    // الأسهل الأول: المتطلب بيتذاكر من تحت لفوق، ومش بنبدأ بأصعب «أساس».
    .sort((a, b) => rank(a.difficulty) - rank(b.difficulty) || b.solvers.size - a.solvers.size)
    .slice(0, limit)
    .map((node) => publicNode(node));
}

/**
 * مسار تعلّم: أقوى موضوع للطالب، وأضعف موضوع، والمسألة التالية في الأضعف.
 * «الضعف» = نسبة المسائل المحلولة في الموضوع، مش عددها الخام (موضوع فيه ١٠٠
 * مسألة مش زي موضوع فيه ١٠).
 */
export function learningPath(graph, solvedProblemIds = [], { limit = 3 } = {}) {
  const solved = new Set(solvedProblemIds);
  const topics = [];
  for (const [topic, list] of graph.byTopic.entries()) {
    const total = list.length;
    const solvedCount = list.filter((node) => solved.has(node.id)).length;
    topics.push({ topic, total, solvedCount, ratio: total ? solvedCount / total : 0 });
  }
  if (topics.length === 0) return { topics: [], next: [], weakestTopic: null, strongestTopic: null };

  topics.sort((a, b) => a.ratio - b.ratio || b.total - a.total);
  const weakest = topics[0];
  const strongest = topics.slice().sort((a, b) => b.ratio - a.ratio || b.total - a.total)[0];
  const next = (graph.byTopic.get(weakest.topic) ?? [])
    .filter((node) => !solved.has(node.id))
    .slice(0, limit)
    .map((node) => publicNode(node));

  return {
    topics: topics.map((row) => ({ ...row, ratio: Number(row.ratio.toFixed(3)) })),
    weakestTopic: weakest.topic,
    strongestTopic: strongest.topic,
    next,
  };
}

function publicNode(node, extra = {}) {
  return {
    id: node.id,
    slug: node.slug,
    title: node.title,
    topic: node.topic,
    difficulty: node.difficulty,
    solvers: node.solvers.size,
    ...extra,
  };
}
