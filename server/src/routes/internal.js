/**
 * مسارات داخلية بتتنادى من الـ scheduler (Vercel cron) مش من المتصفح.
 *
 * الحماية: توكن في الهيدر (أو Authorization: Bearer)، مقارنة بوقت ثابت.
 * لو التوكن مش متظبط في البيئة، المسار بيرجع 404 كأنه مش موجود أصلًا.
 *
 * GET وPOST الاتنين بيكنسوا: Vercel cron بيبعت GET، وبعض الـ schedulers
 * بتبعت POST. أي حاجة تانية مالهاش لازمة.
 */
import { Router } from 'express';
import { config } from '../config.js';
import { notFound } from '../lib/errors.js';
import { sweepTokenOk } from '../lib/runtime.js';
import { sweepPending } from '../judge/worker.js';
import { log } from '../lib/logger.js';

export const internalRouter = Router();

function guard(req) {
  if (!config.JUDGE_SWEEP_TOKEN) throw notFound();
  const given = req.get('x-judge-sweep-token') || req.get('authorization');
  if (!sweepTokenOk(config.JUDGE_SWEEP_TOKEN, given)) throw notFound();
}

async function runSweep(req, res, next) {
  try {
    guard(req);
    const asked = Number(req.query.budget_ms);
    const budgetMs = Number.isFinite(asked) && asked > 0 ? Math.min(Math.max(asked, 1000), 55000) : 25000;
    const result = await sweepPending({ budgetMs, limit: 5 });
    log.info('internal.sweep', result);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

internalRouter.get('/judge/sweep', runSweep);
internalRouter.post('/judge/sweep', runSweep);
