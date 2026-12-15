/**
 * جراف المعرفة على Memgraph — Cypher عبر Bolt.
 *
 * القاعدة الأساسية: **المنصة ما تقفش أبدًا**. لو `MEMGRAPH_URI` مش متظبط، أو
 * الدرايفر مش متثبت، أو الاتصال فشل، أو أي استعلام رمى — كل دالة هنا بترجّع
 * `null` وبيقع الكود على جراف Postgres القديم (knowledgeGraph.js). مفيش أي
 * مسار بيرمي استثناء للمستخدم بسبب Memgraph.
 *
 * الدرايفر بيتحمّل وقت الحاجة بس (`await import('neo4j-driver')`) عشان ما
 * يتحمّلش أي وزن على Vercel وهو مش مستخدم.
 */

export const DEFAULT_MEMGRAPH_TIMEOUT_MS = 4000;

export function memgraphConfig(env = process.env) {
  const uri = String(env.MEMGRAPH_URI ?? '').trim();
  const user = String(env.MEMGRAPH_USER ?? '').trim();
  const password = String(env.MEMGRAPH_PASSWORD ?? '');
  return { uri, user, password, enabled: Boolean(uri) };
}

const NODES_CYPHER = `
UNWIND $rows AS row
MERGE (p:Problem {id: row.id})
SET p.slug = row.slug, p.title = row.title, p.topic = row.topic, p.difficulty = row.difficulty
MERGE (t:Topic {name: row.topic})
MERGE (p)-[:IN_TOPIC]->(t)
`;

const SIMILAR_CYPHER = `
MATCH (p:Problem {slug: $slug})-[:IN_TOPIC]->(t:Topic)<-[:IN_TOPIC]-(other:Problem)
WHERE other.id <> p.id
WITH p, other,
     CASE other.difficulty WHEN 'Easy' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END AS d1,
     CASE p.difficulty   WHEN 'Easy' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END AS d2
RETURN other.id AS id, other.slug AS slug, other.title AS title,
       other.topic AS topic, other.difficulty AS difficulty,
       abs(d1 - d2) AS difficulty_gap
ORDER BY difficulty_gap ASC, other.slug ASC
LIMIT $limit
`;

const PATH_CYPHER = `
MATCH (p:Problem {slug: $slug})-[:IN_TOPIC]->(t:Topic)
MATCH (candidate:Problem)-[:IN_TOPIC]->(t)
WHERE candidate.difficulty = 'Easy'
RETURN candidate.id AS id, candidate.slug AS slug, candidate.title AS title,
       candidate.topic AS topic, candidate.difficulty AS difficulty
ORDER BY candidate.slug ASC
LIMIT $limit
`;

const CANDIDATES_CYPHER = `
MATCH (p:Problem {id: $id})-[:IN_TOPIC]->(t:Topic)<-[:IN_TOPIC]-(other:Problem)
WHERE other.id <> p.id
RETURN DISTINCT other.id AS id
LIMIT $limit
`;

/**
 * عميل Memgraph. كل الدوال بترجّع null بدل ما ترمي.
 */
export function createMemgraphClient({
  uri,
  user,
  password,
  driverFactory = null,
  timeoutMs = DEFAULT_MEMGRAPH_TIMEOUT_MS,
  log = () => {},
} = {}) {
  let driver = null;
  let healthy = null;

  async function makeDriver() {
    if (driver) return driver;
    if (driverFactory) {
      driver = driverFactory({ uri, user, password });
      return driver;
    }
    const mod = await import('neo4j-driver');
    const neo4j = mod.default ?? mod;
    driver = neo4j.driver(uri, neo4j.auth.basic(user || '', password || ''), {
      connectionTimeout: timeoutMs,
      maxConnectionPoolSize: 4,
    });
    return driver;
  }

  async function run(cypher, params) {
    if (!uri) return null;
    try {
      const d = await makeDriver();
      const session = d.session();
      try {
        const result = await session.run(cypher, params);
        healthy = true;
        return result.records;
      } finally {
        await session.close().catch(() => {});
      }
    } catch (err) {
      healthy = false;
      log({ err: String(err?.message || err), cypher: cypher.slice(0, 40) }, 'memgraph query failed');
      return null;
    }
  }

  return {
    enabled: Boolean(uri),

    async ping() {
      if (!uri) return false;
      try {
        const d = await makeDriver();
        if (typeof d.verifyConnectivity === 'function') await d.verifyConnectivity();
        healthy = true;
        return true;
      } catch {
        healthy = false;
        return false;
      }
    },

    isHealthy() {
      return healthy === true;
    },

    /** مزامنة المسائل (idempotent — MERGE). */
    async syncProblems(rows = []) {
      if (!rows.length) return true;
      const records = await run(NODES_CYPHER, { rows });
      return records !== null;
    },

    async similarProblems(slug, { limit = 3 } = {}) {
      const records = await run(SIMILAR_CYPHER, { slug, limit });
      if (!records) return null;
      return records.map((r) => ({
        id: r.get('id'),
        slug: r.get('slug'),
        title: r.get('title'),
        topic: r.get('topic'),
        difficulty: r.get('difficulty'),
        difficulty_gap: Number(r.get('difficulty_gap') ?? 0),
      }));
    },

    async learningPath(slug, { limit = 3 } = {}) {
      const records = await run(PATH_CYPHER, { slug, limit });
      if (!records) return null;
      return records.map((r) => ({
        id: r.get('id'),
        slug: r.get('slug'),
        title: r.get('title'),
        topic: r.get('topic'),
        difficulty: r.get('difficulty'),
      }));
    },

    /** فلتر أولي لكشف التشابه: مرشحين من نفس الموضوع بدل مقارنة كل زوج. */
    async similarityCandidates(problemId, { limit = 40 } = {}) {
      const records = await run(CANDIDATES_CYPHER, { id: problemId, limit });
      if (!records) return null;
      return records.map((r) => r.get('id')).filter(Boolean);
    },

    async close() {
      if (driver?.close) await driver.close().catch(() => {});
      driver = null;
      healthy = null;
    },
  };
}

/**
 * مصدر الجراف: Memgraph لو شغال، وإلا Postgres. الواجهة واحدة في الحالتين.
 */
export function createGraphSource({ memgraph, postgres } = {}) {
  async function withFallback(method, args, pgMethod) {
    if (memgraph?.enabled) {
      const out = await memgraph[method](...args);
      // نتيجة فاضية = الجراف لسه ما اتمزامنش، فبنروح على Postgres بدل ما
      // نرجّع قايمة فاضية للمستخدم ونقول إنها من Memgraph.
      if (Array.isArray(out) && out.length) return { source: 'memgraph', data: out };
    }
    return { source: 'postgres', data: pgMethod ? await pgMethod() : null };
  }

  return {
    async similarProblems(slug, opts, pgMethod) {
      return withFallback('similarProblems', [slug, opts], pgMethod);
    },
    async learningPath(slug, opts, pgMethod) {
      return withFallback('learningPath', [slug, opts], pgMethod);
    },
    async similarityCandidates(problemId, opts, pgMethod) {
      return withFallback('similarityCandidates', [problemId, opts], pgMethod);
    },
  };
}
