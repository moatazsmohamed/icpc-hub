/**
 * لينك «بلغ عن مسألة» — بيفتح فورم issue جديد على GitHub بمحتوى جاهز.
 *
 * الهدف: المتسابق اللي يلاقي بيان مش واضح أو تست غلط يبلّغ من غير ما يكتب
 * رقم المسألة واللينك بنفسه. العنوان فيه كود المسألة واسمها، والجسم فيه
 * اللينك وقالب قصير (نوع المشكلة / إيه اللي حصل / إيه المتوقع).
 *
 * الدالة نقية عشان تتختبر: كل المدخلات اختيارية، والقيم الناقصة بتتشال من
 * الجسم بدل ما تطلع كلمة "undefined" في الـissue.
 */

export const REPO = 'moatazsmohamed/icpc-hub';
export const SITE_URL = 'https://icpc-hub.vercel.app';

const clean = (value) => (typeof value === 'string' ? value.trim() : '');

export function reportIssueTitle({ code, title } = {}) {
  const c = clean(code);
  const t = clean(title);
  if (c && t) return `[مسألة ${c}] ${t}`;
  if (c) return `[مسألة ${c}] مشكلة في المسألة`;
  if (t) return `[مسألة] ${t}`;
  return '[مسألة] مشكلة في مسألة';
}

export function reportIssueBody({ slug, code, title, siteUrl = SITE_URL } = {}) {
  const c = clean(code);
  const t = clean(title);
  const s = clean(slug);
  const base = clean(siteUrl).replace(/\/+$/, '');

  const lines = [];
  lines.push('### المسألة');
  if (c || t) lines.push(`${c ? `**${c}** — ` : ''}${t}`.trim());
  if (s) lines.push(`- الـ slug: \`${s}\``);
  if (s) lines.push(`- اللينك: ${base}/problem/${s}`);
  lines.push('');
  lines.push('### نوع المشكلة');
  lines.push('- [ ] البيان مش واضح أو فيه غلط');
  lines.push('- [ ] مثال أو تست غلط');
  lines.push('- [ ] الترجمة الإنجليزية مش مطابقة');
  lines.push('- [ ] مشكلة في التصحيح (Verdict)');
  lines.push('');
  lines.push('### إيه اللي حصل');
  lines.push('_(اكتب هنا)_');
  lines.push('');
  lines.push('### إيه المتوقع');
  lines.push('_(اكتب هنا)_');
  return lines.join('\n');
}

export function reportIssueUrl({ repo = REPO, ...problem } = {}) {
  const params = new URLSearchParams();
  params.set('title', reportIssueTitle(problem));
  params.set('body', reportIssueBody(problem));
  params.set('labels', 'problem-report');
  return `https://github.com/${clean(repo) || REPO}/issues/new?${params.toString()}`;
}
