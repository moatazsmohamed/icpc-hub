/**
 * /api/stats — الأرقام اللي الصفحة الرئيسية بتوريها.
 *
 * مسار عام، قراءة بس، مفيش أي بيانات مستخدمين: تلات أعداد.
 * لو الداتابيز وقعت بنرد 503 بدل ما نرد أصفار — الصفحة بتخفي الأرقام ساعتها
 * بدل ما تقول رقم غلط.
 */
import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { createStatsCache, loadStats } from '../lib/stats.js';
import { createPlatformCache, loadPlatformNumbers } from '../lib/platformStats.js';

export const statsRouter = Router();

const cache = createStatsCache();
// كاش منفصل لأرقام المنصة: الصفحة دي أغلى (بتقرا عينة تسليمات للمتوسطات)،
// ومينفعش تشارك كاش اللاندنج اللي بيتحسب من تلات استعلامات خفيفة.
const platformCache = createPlatformCache();

statsRouter.get('/', async (_req, res) => {
  try {
    const stats = await loadStats({ client: supabaseAdmin, cache });
    // كاش قصير على الحدود كمان: الصفحة عامة والزوار كتير.
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.json(stats);
  } catch {
    res.status(503).json({ error: 'stats_unavailable' });
  }
});

/**
 * GET /api/stats/platform — صفحة «أرقام المنصة».
 *
 * مسار عام، قراءة بس: عدد المسائل المنشورة، الاختبارات، المسابقات العامة،
 * الحسابات، التسليمات، الحلول المقبولة، عدد المتسابقين اللي حلّوا حاجة،
 * متوسط زمن التصحيح، ومتوسط زمن تشغيل الحل.
 *
 * زي الأرقام التانية: لو الداتابيز وقعت بنرد 503 بدل ما نرد أصفار — صفحة
 * أرقام بأصفار أسوأ من صفحة بتقول "مش متاح دلوقتي".
 */
statsRouter.get('/platform', async (_req, res) => {
  try {
    const numbers = await loadPlatformNumbers({ client: supabaseAdmin, cache: platformCache });
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.json(numbers);
  } catch {
    res.status(503).json({ error: 'stats_unavailable' });
  }
});
