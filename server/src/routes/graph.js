/**
 * /api/graph — جراف المعرفة: «اللي حل X جرّب Y» ومسار التعلّم.
 *
 * قراءة بس، وبيانات المنصة العامة (مسائل وحلول مجمّعة، من غير أسماء مستخدمين).
 * المصدر: جراف Postgres في الذاكرة، أو Memgraph لو `MEMGRAPH_URI` متظبط.
 */
import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { config } from '../config.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { optionalAuth, requireAuth, isAdmin } from '../lib/auth.js';
import { SEALED_MESSAGE, dropSealedNodes, loadSealedProblemIds, problemSealDecision } from '../lib/contestSeal.js';
import { createGraphCache, loadGraphFromDb } from '../lib/graphStore.js';
import { learningPath, nextProblems, prerequisitesOf } from '../lib/knowledgeGraph.js';
import { memgraphConfig, createMemgraphClient, createGraphSource } from '../lib/memgraph.js';

export const graphRouter = Router();

/** بيضيف العنوان الإنجليزي لو الجراف عارفه — الواجهة تختار حسب اللغة. */
function withTitleEn(node) {
  if (!node) return node;
  return { ...node, title_en: node.title_en ?? null };
}

const cache = createGraphCache();

// مصدر الجراف: Memgraph لو متظبط وشغال، وإلا Postgres (knowledgeGraph).
const memgraphClient = createMemgraphClient({
  ...memgraphConfig({
    MEMGRAPH_URI: config.MEMGRAPH_URI,
    MEMGRAPH_USER: config.MEMGRAPH_USER,
    MEMGRAPH_PASSWORD: config.MEMGRAPH_PASSWORD,
  }),
});
const graphSource = createGraphSource({ memgraph: memgraphClient });

// مزامنة واحدة لكل عملية تشغيل: بنبني جراف Postgres وبعدها نبعته لـMemgraph.
// لو المزامنة فشلت، بنعيد المحاولة في الطلب اللي بعده (مش كل طلب).
let syncedToMemgraph = false;

/**
 * مسائل المسابقة اللي لسه مابدأتش: الجراف بيتبني من كل المسائل المنشورة،
 * فمن غير الفلترة دي /api/graph/next كان بيرجّع مسائل الجولة في "اللي بعدها"
 * وفي "المتطلبات" — بنفس الـslug والعنوان — والمسألة نفسها بتترفض من
 * /api/problems/:slug بـ403. يعني القفل كان بيتخطى بسؤالين.
 */
async function sealedIdsFor(req) {
  if (isAdmin(req.user)) return new Set();
  return loadSealedProblemIds(supabaseAdmin, { userId: req.user?.id ?? null });
}

async function graph() {
  const g = await loadGraphFromDb({ supabase: supabaseAdmin, cache });
  if (!syncedToMemgraph && memgraphClient.enabled) {
    syncedToMemgraph = true;
    const rows = [...g.nodes.values()].map((n) => ({
      id: n.id, slug: n.slug, title: n.title, topic: n.topic, difficulty: n.difficulty,
    }));
    memgraphClient
      .syncProblems(rows)
      .then((ok) => { if (!ok) syncedToMemgraph = false; })
      .catch(() => { syncedToMemgraph = false; });
  }
  return g;
}

/** بيدور على المسألة بالـid أو الـslug (الواجهة بتبعت الـslug عادةً). */
function findProblem(g, key) {
  if (!key) return null;
  for (const node of g.nodes.values()) {
    if (node.id === key || node.slug === key) return node;
  }
  return null;
}

graphRouter.get('/next', optionalAuth, async (req, res, next) => {
  try {
    const key = String(req.query.problem ?? '').trim();
    if (!key) return next(badRequest('محتاج رقم المسألة أو اسمها في اللينك'));
    const g = await graph();
    const node = findProblem(g, key);
    if (!node) return next(notFound('المسألة مش موجودة'));

    // مسألة جولة لسه مابدأتش: نفس رد /api/problems/:slug بالظبط.
    const sealedIds = await sealedIdsFor(req);
    if (problemSealDecision({ problemId: node.id, sealedIds, isAdminUser: isAdmin(req.user) }).sealed) {
      return next(forbidden(SEALED_MESSAGE));
    }
    const limit = Math.min(5, Math.max(1, Number(req.query.limit) || 3));
    // Memgraph لو شغال، وإلا جراف Postgres — نفس الشكل للمستخدم.
    const similar = await graphSource.similarProblems(
      node.slug,
      { limit },
      async () => nextProblems(g, node.id, { limit }),
    );
    return res.json({
      problem: {
        id: node.id,
        slug: node.slug,
        title: node.title,
        title_en: node.title_en ?? null,
        topic: node.topic,
        difficulty: node.difficulty,
      },
      // العنوان الإنجليزي كمان: صفحة الحل في وضع en كانت بتطبع عنوان عربي.
      next: dropSealedNodes(similar.data, sealedIds).map(withTitleEn),
      source: similar.source,
      prerequisites: dropSealedNodes(prerequisitesOf(g, node.id, { limit }), sealedIds).map(withTitleEn),
    });
  } catch (err) {
    return next(err);
  }
});

graphRouter.get('/path', requireAuth, async (req, res, next) => {
  try {
    const g = await graph();
    const { data, error } = await supabaseAdmin
      .from('submissions')
      .select('problem_id')
      .eq('user_id', req.user.id)
      .eq('verdict', 'accepted');
    if (error) throw error;
    const solvedIds = [...new Set((data ?? []).map((row) => row.problem_id))];
    const sealedIds = await sealedIdsFor(req);
    const path = learningPath(g, solvedIds, { limit: 3 });
    // خطة التعلّم كمان مش بتقترح مسألة جولة لسه مابدأتش.
    path.next = dropSealedNodes(path.next, sealedIds);
    return res.json({
      solved: solvedIds.length,
      total: g.problemCount,
      ...path,
      source: config.MEMGRAPH_URI ? 'memgraph-ready' : 'postgres',
    });
  } catch (err) {
    return next(err);
  }
});
