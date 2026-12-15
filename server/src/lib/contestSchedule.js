/**
 * جدولة المسابقات — قرارات بحتة من غير أي I/O.
 *
 * الفكرة: المسابقة بتفتح وتقفل **بالوقت** مش بضغطة زر. الدالة `planSync`
 * بتاخد المسابقات والوقت الحالي وترجّع اللي لازم يحصل في الدورة دي:
 *   • open    — فاضي دلوقتي: مسابقة خاصة عمرها ما بتتنشر لوحدها (قرار معتز:
 *               الخاصة تفضل خاصة لحد ما حد يفتحها بنفسه من لوحة الإدارة).
 *   • reminder — مسابقة قربت تبدأ ولسه مفيش تذكير → إيميل تذكير.
 *   • results — مسابقة خلصت ولسه مفيش نتيجة → إيميل نتيجة.
 *   • seal    — مسابقة خلصت → تتقفل مسائلها (القفل نفسه في contestSeal).
 *
 * القرار هنا بس؛ التنفيذ (قاعدة بيانات + إيميل) في الراوت. كده الاختبارات
 * بتغطي المنطق كله من غير شبكة ولا قاعدة بيانات.
 */

export const DEFAULT_REMINDER_LEAD_MINUTES = 30;

export function phaseOf(contest, now = Date.now()) {
  const start = contest?.start_time ? new Date(contest.start_time).getTime() : NaN;
  const end = contest?.end_time ? new Date(contest.end_time).getTime() : NaN;
  const t = typeof now === 'number' ? now : new Date(now).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'invalid';
  if (t < start) return 'upcoming';
  if (t < end) return 'running';
  return 'ended';
}

function minutesUntil(contest, now) {
  return (new Date(contest.start_time).getTime() - now) / 60000;
}

/**
 * خطة الدورة الواحدة.
 *
 * @param {object}   opts
 * @param {object[]} opts.contests  صفوف المسابقات (id, title, start_time, end_time,
 *                                  is_published, reminder_sent_at, result_sent_at)
 * @param {number}   opts.now       الوقت الحالي (ms)
 * @param {number}   opts.reminderLeadMinutes
 * @returns {{open:object[], seal:object[], reminders:object[], results:object[], skipped:object[]}}
 */
export function planSync({
  contests = [],
  now = Date.now(),
  reminderLeadMinutes = DEFAULT_REMINDER_LEAD_MINUTES,
} = {}) {
  const plan = { open: [], seal: [], reminders: [], results: [], skipped: [] };
  const t = typeof now === 'number' ? now : new Date(now).getTime();

  for (const contest of contests) {
    const phase = phaseOf(contest, t);
    if (phase === 'invalid') {
      plan.skipped.push({ contest, reason: 'مواعيد المسابقة مش صالحة' });
      continue;
    }

    // قبل كده كانت أي مسابقة بتبدأ بتتنشر تلقائيًا حتى لو is_public=false،
    // فالمسابقة الخاصة اللي اتعملت لتجربة داخلية كانت بتظهر للزوار لحظة
    // بدايتها. القرار: الخاصة تفضل خاصة لحد ما حد يفتحها بنفسه.
    if (phase === 'running' && contest.is_public !== true) {
      plan.skipped.push({ contest, reason: 'مسابقة خاصة — مبتتنشرش تلقائيًا' });
      continue;
    }

    if (phase === 'upcoming') {
      const lead = minutesUntil(contest, t);
      if (lead <= reminderLeadMinutes && !contest.reminder_sent_at) {
        plan.reminders.push({ contest, minutes_until_start: Math.max(0, Math.round(lead)) });
      }
      continue;
    }

    if (phase === 'ended') {
      // المسابقة اللي خلصت ولسه منشورة بتتقفل مسائلها.
      plan.seal.push(contest);
      if (!contest.result_sent_at) plan.results.push({ contest });
    }
  }

  return plan;
}

/** نص التذكير — عربي، من غير أرقام مخترعة. */
export function reminderMessage(contest, { siteUrl = '' } = {}) {
  const start = new Date(contest.start_time);
  const name = contest.name ?? contest.title ?? 'مسابقة';
  const when = start.toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', dateStyle: 'short', timeStyle: 'short' });
  return {
    subject: `فاضل شوية: ${name} بتبدأ ${when}`,
    text: [
      `مسابقة «${name}» بتبدأ ${when} بتوقيت القاهرة.`,
      '',
      'ادخل قبل الميعاد بدقيقتين، واتأكد إنك مسجّل في المسابقة.',
      siteUrl ? `المنصة: ${siteUrl}` : '',
      '',
      '— فريق ICPC Hub',
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

/** نص النتيجة. */
export function resultMessage(contest, { siteUrl = '', scoreboardUrl = '' } = {}) {
  return {
    subject: `خلصت: ${contest.name ?? contest.title ?? 'مسابقة'}`,
    text: [
      `مسابقة «${contest.name ?? contest.title ?? 'مسابقة'}» خلصت.`,
      '',
      'الترتيب النهائي وحلولك متاحة على المنصة.',
      scoreboardUrl || siteUrl ? `الترتيب: ${scoreboardUrl || siteUrl}` : '',
      '',
      '— فريق ICPC Hub',
    ]
      .filter(Boolean)
      .join('\n'),
  };
}
