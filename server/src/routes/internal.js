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
import { supabaseAdmin } from '../lib/supabase.js';
import { planSync, reminderMessage, resultMessage } from '../lib/contestSchedule.js';
import { createMailer } from '../lib/mailer.js';

export const internalRouter = Router();

function guard(req) {
  if (!config.JUDGE_SWEEP_TOKEN) throw notFound();
  const given = req.get('x-judge-sweep-token') || req.get('authorization');
  if (!sweepTokenOk(config.JUDGE_SWEEP_TOKEN, given)) throw notFound();
}

/**
 * حارس نداء المسابقات: توكن مستقل (CONTEST_CRON_TOKEN) ولو مش متظبط
 * بيرجع لتوكن الـsweep. التوكن الغلط بيرجّع 404 زي أي مسار مش موجود.
 */
function contestGuard(req) {
  const expected = config.CONTEST_CRON_TOKEN || config.JUDGE_SWEEP_TOKEN;
  if (!expected) throw notFound();
  const given =
    req.get('x-contest-cron-token') || req.get('x-judge-sweep-token') || req.get('authorization');
  if (!sweepTokenOk(expected, given)) throw notFound();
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

// ---- جدولة المسابقات ------------------------------------------------------
// بيتنادى من cron كل دقيقة/خمس دقايق. بيفتح المسابقات اللي بدأت، ويبعت تذكير
// قبل البداية ونتيجة بعد النهاية، وبيسجّل كل محاولة في contest_notifications.
//
// مهم: في وضع التجربة (EMAIL_PROVIDER=none أو من غير مفتاح) الإرسال بيبقى
// dry_run — بيتسجل ومبيتبعتش لحد. والمستلم الوحيد المسموح دلوقتي هو
// CONTEST_TEST_RECIPIENT (إيميل معتز)، عشان مفيش إيميل حقيقي يطلع لحد تاني.
internalRouter.all('/contest-cron', async (req, res, next) => {
  try {
    contestGuard(req);
    const now = Date.now();
    const windowStart = new Date(now - 24 * 3600 * 1000).toISOString();
    const windowEnd = new Date(now + 48 * 3600 * 1000).toISOString();

    const { data: contests, error: contestsError } = await supabaseAdmin
      .from('contests')
      .select('id, title, start_time, end_time, is_published, reminder_sent_at, result_sent_at')
      .lte('start_time', windowEnd)
      .gte('end_time', windowStart)
      .order('start_time', { ascending: true });
    if (contestsError) throw contestsError;

    const plan = planSync({
      contests: contests ?? [],
      now,
      reminderLeadMinutes: config.CONTEST_REMINDER_MINUTES,
    });

    const mailer = createMailer({
      provider: config.EMAIL_PROVIDER,
      apiKey: config.RESEND_API_KEY ?? '',
      from: config.EMAIL_FROM ?? '',
      log: (entry) => log.info(entry, 'contest email (dry run)'),
    });
    const recipient = config.CONTEST_TEST_RECIPIENT || '';
    const siteUrl = config.PUBLIC_SITE_URL || 'https://icpc-hub.vercel.app';

    const opened = [];
    for (const contest of plan.open) {
      const { error } = await supabaseAdmin
        .from('contests')
        .update({ is_published: true })
        .eq('id', contest.id)
        .eq('is_published', false);
      if (!error) opened.push(contest.id);
    }

    const sent = [];
    const record = async (contest, kind, message) => {
      if (!recipient) return { status: 'skipped', reason: 'مفيش مستلم تجربة متظبط' };
      const out = await mailer.send({ to: recipient, subject: message.subject, text: message.text });
      await supabaseAdmin.from('contest_notifications').insert({
        contest_id: contest.id,
        kind,
        status: out.status,
        recipient,
        error: out.status === 'error' ? String(out.error).slice(0, 300) : null,
        sent_at: out.status === 'sent' ? new Date().toISOString() : null,
      });
      if (out.status === 'sent') {
        const column = kind === 'reminder' ? 'reminder_sent_at' : 'result_sent_at';
        await supabaseAdmin
          .from('contests')
          .update({ [column]: new Date().toISOString() })
          .eq('id', contest.id);
      }
      sent.push({ contest_id: contest.id, kind, status: out.status });
      return out;
    };

    for (const item of plan.reminders) {
      await record(item.contest, 'reminder', reminderMessage(item.contest, { siteUrl }));
    }
    for (const item of plan.results) {
      await record(item.contest, 'result', resultMessage(item.contest, { siteUrl, scoreboardUrl: `${siteUrl}/leaderboard` }));
    }

    log.info(
      { opened: opened.length, reminders: plan.reminders.length, results: plan.results.length, mailer: mailer.provider },
      'contest cron done',
    );
    res.json({
      opened,
      sealed: plan.seal.map((c) => c.id),
      notifications: sent,
      mailer: mailer.provider,
      recipient_configured: Boolean(recipient),
    });
  } catch (err) {
    next(err);
  }
});
