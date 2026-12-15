/**
 * مصدر بيانات جراف المعرفة.
 *
 * النهاردة: بنقرا المسائل المنشورة والحلول المقبولة من Supabase، ونبني الجراف
 * في الذاكرة (knowledgeGraph.js) مع كاش ١٠ دقايق.
 *
 * بكرة (لما يبقى فيه Memgraph): نفس الدوال بتتنفّذ كـCypher على `MEMGRAPH_URI`.
 * الدرايفر بيتحمّل **وقت الحاجة بس** (`await import('neo4j-driver')`) عشان ما
 * يتحمّلش أي وزن على Vercel وهو مش مستخدم. لو الاتصال فشل أو الدرايفر مش
 * متثبت، بنرجع للجراف بتاع Postgres بهدوء — الميزة مش بتقع.
 */

import { buildGraph } from './knowledgeGraph.js';

export const GRAPH_TTL_MS = 10 * 60 * 1000;
const PAGE = 1000;

export function createGraphCache({ ttlMs = GRAPH_TTL_MS } = {}) {
  let entry = null;
  return {
    get(now = Date.now()) {
      if (!entry) return null;
      if (now - entry.at > ttlMs) return null;
      return entry.graph;
    },
    set(graph, now = Date.now()) {
      entry = { at: now, graph };
    },
    clear() {
      entry = null;
    },
  };
}

async function pageAll(fetchPage) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const rows = await fetchPage(from, from + PAGE - 1);
    if (!Array.isArray(rows) || rows.length === 0) break;
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}

/** بيقرا المسائل المنشورة + الحلول المقبولة ويبني الجراف. */
export async function loadGraphFromDb({ supabase, cache, now = Date.now() } = {}) {
  const cached = cache?.get(now);
  if (cached) return cached;

  const problems = await pageAll(async (from, to) => {
    const { data, error } = await supabase
      .from('problems')
      .select('id, slug, title, topic, difficulty, tags')
      .eq('is_published', true)
      .order('id', { ascending: true })
      .range(from, to);
    if (error) throw error;
    return data;
  });

  const solves = await pageAll(async (from, to) => {
    const { data, error } = await supabase
      .from('submissions')
      .select('user_id, problem_id')
      .eq('verdict', 'accepted')
      .order('id', { ascending: true })
      .range(from, to);
    if (error) throw error;
    return data;
  });

  const graph = buildGraph(
    problems,
    solves.map((row) => ({ userId: row.user_id, problemId: row.problem_id })),
  );
  cache?.set(graph, now);
  return graph;
}

/** نفس الأسئلة على Memgraph لما يبقى متظبط. بيرمي لو الاتصال فشل. */
export async function queryMemgraph({ uri, username, password, cypher, params }) {
  const { default: neo4j } = await import('neo4j-driver');
  const driver = neo4j.driver(uri, neo4j.auth.basic(username || '', password || ''), {
    connectionTimeout: 4000,
    maxConnectionLifetime: 60_000,
  });
  const session = driver.session();
  try {
    const result = await session.run(cypher, params);
    return result.records.map((record) => record.toObject());
  } finally {
    await session.close();
    await driver.close();
  }
}

export const CYPHER_NEXT = `
MATCH (p:Problem {id: $problemId})-[:IN_TOPIC]->(t:Topic)<-[:IN_TOPIC]-(next:Problem)
WHERE next.id <> $problemId
OPTIONAL MATCH (u:User)-[:SOLVED]->(p), (u)-[:SOLVED]->(next)
WITH next, count(DISTINCT u) AS together
RETURN next.id AS id, next.slug AS slug, next.title AS title, next.difficulty AS difficulty, together
ORDER BY together DESC
LIMIT $limit
`;
