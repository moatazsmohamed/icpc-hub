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

export const statsRouter = Router();

const cache = createStatsCache();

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
