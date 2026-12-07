/**
 * /healthz — بيتأكد إن السيرفر شغال، وإن الداتابيز والـ judge متاحين.
 * مفيد جدًا وقت التحكيم: أي عطل بيبان في ثانية.
 */
import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { judgeStatus } from '../judge/worker.js';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  const started = Date.now();
  let db = false;
  try {
    const { error } = await supabaseAdmin.from('problems').select('id', { head: true, count: 'exact' }).limit(1);
    db = !error;
  } catch {
    db = false;
  }

  let judge = null;
  try {
    judge = await judgeStatus();
  } catch {
    judge = null;
  }

  const ok = db;
  res.status(ok ? 200 : 503).json({
    ok,
    db,
    judge,
    uptime_s: Math.round(process.uptime()),
    latency_ms: Date.now() - started,
    time: new Date().toISOString(),
  });
});
