/**
 * /api/resources?topic=DP — مصادر مذاكرة للموضوع، من غير أي بيانات مستخدمين.
 *
 * لو المفتاح مش متظبط في env، بترد `{ available: false }` بـ 200 عشان
 * الواجهة تخفي الكارت بهدوء بدل ما توري خطأ لطالب مش فارق معاه.
 * لو الكوتة خلصت أو SerpApi وقع، 503 — الواجهة بتخفي الكارت برضه.
 */
import { Router } from 'express';
import { config } from '../config.js';
import {
  createCallBudget,
  createResourcesCache,
  normalizeLang,
  ResourcesUnavailable,
  searchResources,
} from '../lib/resources.js';

export const resourcesRouter = Router();

const cache = createResourcesCache();
const budget = createCallBudget();

resourcesRouter.get('/', async (req, res) => {
  const topic = String(req.query.topic ?? '').trim();
  const lang = normalizeLang(req.query.lang);
  if (!topic) {
    return res.status(400).json({ error: { code: 'topic_required', message: 'محتاج تحديد الموضوع' } });
  }
  try {
    const { items, cached } = await searchResources({
      topic,
      apiKey: config.SERPAPI_KEY || '',
      cache,
      budget,
      lang,
    });
    res.set('Cache-Control', 'public, max-age=600');
    return res.json({ topic, lang, available: true, cached, items });
  } catch (err) {
    const code = err instanceof ResourcesUnavailable ? err.code : 'upstream';
    if (code === 'not_configured' || code === 'unknown_topic') {
      return res.json({ topic, lang, available: false, items: [] });
    }
    return res
      .status(503)
      .json({ error: { code: 'resources_unavailable', reason: code, message: 'المصادر مش متاحة دلوقتي' } });
  }
});
