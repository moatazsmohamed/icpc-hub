import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import DifficultyBadge from './DifficultyBadge';
import { IconCheck, IconLock, IconPlay, IconSearch, IconSend } from './Icons';
import { useLanguage, useT } from '../i18n/index.js';
import { starterCode } from '../lib/uiMaps.js';

/**
 * معاينات منتج حقيقية للصفحة الرئيسية — نفس مكوّنات وترتيب الصفحات الفعلية:
 * شريط عنوان بالمسار، صفوف مسائل من الـ API، محرر بلغة البداية الفعلية،
 * وجداول لوحة المدرب والمسابقة بنفس الأعمدة. مفيش أرقام مخترعة: نسبة الحل
 * بتظهر بس لو الـ API رجّعها، وجداول المدرب/المسابقة فاضية لحد ما تتسجل
 * بيانات حقيقية — زي ما الصفحات نفسها بتعمل في الحالة الفاضية.
 */

const COACH_TOPICS = ['DP', 'Graphs', 'Greedy', 'Strings', 'Math', 'DS'];
const CONTEST_COLUMNS = ['A', 'B', 'C', 'D', 'E'];

function WindowBar({ route, title, end }) {
  return (
    <div className="pv-bar">
      <span className="pv-bar__dots" aria-hidden="true">
        <span /> <span /> <span />
      </span>
      <span className="pv-bar__route" dir="ltr">{route}</span>
      <span className="pv-bar__title">{title}</span>
      <span className="pv-bar__end">{end}</span>
    </div>
  );
}

/* ============ معاينة الهيرو: بنك المسائل + سلم التلميحات ============ */

export function ProblemBankPreview({ problems = [], loading = false, failed = false, judgingOn = null }) {
  const t = useT();
  const lang = useLanguage();
  const rows = problems.slice(0, 3);
  const topics = [...new Set(problems.map((p) => p.topic).filter(Boolean))].slice(0, 4);

  return (
    <div className="pv-window">
      <WindowBar
        route="/problems"
        title={t('بنك المسائل')}
        end={
          <span className="pv-bar__meta">
            <IconSearch width={12} height={12} />
            {t('ابحث بالعنوان أو التاج…')}
          </span>
        }
      />

      <div className="pv-filters" aria-hidden="true">
        <span className="pv-chip pv-chip--on">{t('الكل')}</span>
        {topics.map((topic) => (
          <span className="pv-chip" key={topic} dir="auto">{topic}</span>
        ))}
      </div>

      <div className="pv-rows" aria-busy={loading || undefined}>
        {loading && (
          <>
            <div className="pv-skel" aria-hidden="true"><span /><span /><span /></div>
            <div className="pv-skel" aria-hidden="true"><span /><span /><span /></div>
            <div className="pv-skel" aria-hidden="true"><span /><span /><span /></div>
            <span className="pv-sr">{t('جاري تحميل المسائل من الـ API…')}</span>
          </>
        )}

        {!loading && failed && (
          <div className="pv-empty">
            <p>{t('المسائل الحقيقية بتتحمّل من الـ API. افتح البنك عشان تشوفها لايف.')}</p>
            <Link to="/problems" className="btn btn--secondary btn--sm">{t('بنك المسائل')}</Link>
          </div>
        )}

        {!loading && !failed && rows.length === 0 && (
          <div className="pv-empty">
            <p>{t('مفيش مسائل في البنك لسه.')}</p>
          </div>
        )}

        {!loading && rows.map((p) => {
          const rate = p.acceptance_rate;
          const fillClass = rate == null || rate < 40 ? 'bar__fill bar__fill--hard' : rate < 70 ? 'bar__fill bar__fill--medium' : 'bar__fill';
          return (
            <Link key={p.id ?? p.slug} to={`/problem/${p.slug || p.id}`} className="pv-row">
              <span className="pv-row__code num" dir="ltr">{p.code}</span>
              <span className="pv-row__main">
                <span className="pv-row__title" dir="auto">
                  {lang === 'en' && p.title_en ? p.title_en : p.title}
                </span>
                <span className="pv-row__tags">
                  {(p.tags?.length ? p.tags : [p.topic]).slice(0, 2).map((tag) => (
                    <span key={tag} className="tag">{tag}</span>
                  ))}
                </span>
              </span>
              <span className="pv-row__side">
                <DifficultyBadge level={p.difficulty} />
                {Number.isFinite(p.points) && (
                  <span className="pv-row__points num" dir="ltr">{p.points} pts</span>
                )}
                {rate != null ? (
                  <span className="pv-row__rate">
                    <span className="bar"><span className={fillClass} style={{ width: `${rate}%` }} /></span>
                    <span className="num" dir="ltr">{rate}%</span>
                  </span>
                ) : (
                  <span className="pv-row__none">{t('لسه مفيش محاولات')}</span>
                )}
              </span>
            </Link>
          );
        })}
      </div>

      <div className="pv-hints">
        <div className="pv-hints__head">
          <span>{t('تلميحات تدريجية')}</span>
          <span className="pv-hints__note">{t('الخصم بيتسجل على السيرفر مع كل فتح')}</span>
        </div>
        <div className="pv-hints__steps">
          {[
            { level: 1, pct: '0%', locked: false },
            { level: 2, pct: '−10%', locked: true },
            { level: 3, pct: '−20%', locked: true },
          ].map((h) => (
            <span className="pv-hint-step" key={h.level}>
              <span className="pv-hint-step__num num" dir="ltr">L{h.level}</span>
              <span className="num" dir="ltr">{h.pct}</span>
              <span className="pv-hint-step__state">
                {h.locked ? <IconLock width={11} height={11} /> : <IconCheck width={11} height={11} />}
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ============ معاينة الحل: المحرر + وحدة النتيجة ============ */

export function SolvePreview({ judgingOn = null }) {
  const t = useT();
  const lines = starterCode.cpp.split('\n').slice(0, 11);
  return (
    <div className="pv-window">
      <WindowBar route="/problem/:slug" title={t('حل مسألة')} />
      {/* شريط المحرر بنفس تركيب editor-bar الحقيقي: لغة، حفظ تلقائي، تشغيل، تسليم.
          عناصر غير تفاعلية (spans) جوه aria-hidden — المعاينة مش بتتفاعل. */}
      <div className="editor-bar" aria-hidden="true">
        <span className="editor-bar__lang editor-bar__lang--preview" dir="ltr">C++17</span>
        <span className="badge badge--muted">
          <span className="dot" style={{ background: 'var(--accent)' }} />
          {t('حفظ تلقائي')}
        </span>
        <span className="editor-bar__spacer" />
        <span className="btn btn--ghost btn--sm">
          <IconPlay width={14} height={14} />
          {t('تشغيل')}
        </span>
        <span className="btn btn--primary btn--sm">
          <IconSend width={14} height={14} />
          {t('تسليم')}
        </span>
      </div>
      <div className="pv-editor" dir="ltr" aria-hidden="true">
        <div className="pv-editor__gutter">
          {lines.map((_, i) => (
            <span key={i}>{i + 1}</span>
          ))}
        </div>
        <pre className="pv-editor__code">
          {lines.map((line, i) => (
            <span key={i} className={line.includes('// TODO') ? 'pv-code--todo' : undefined}>
              {line || ' '}
              {'\n'}
            </span>
          ))}
        </pre>
      </div>
      <div className="pv-console">
        <div className="pv-console__head">
          <span>{t('النتيجة')}</span>
          <span className="badge badge--muted num" dir="ltr">C++17</span>
        </div>
        <div className="pv-console__rows">
          <div className="console__row"><span>{t('زمن التنفيذ')}</span><span className="num">—</span></div>
          <div className="console__row"><span>{t('الذاكرة')}</span><span className="num">—</span></div>
          <div className="console__row"><span>{t('النقاط')}</span><span className="num">—</span></div>
        </div>
        <p className="pv-caption">
          {judgingOn === false
            ? t('النتيجة الحقيقية بتظهر هنا بعد ما التصحيح يشتغل على النسخة دي — والتسليم بيتحفظ في سجلك.')
            : t('الحكم وزمن التنفيذ والنقاط بتظهر هنا بعد تصحيح التسليم على اختبارات المسألة.')}
        </p>
      </div>
    </div>
  );
}

/* ============ معاينة المدرب: KPIs + جدول الأعضاء + خريطة الإتقان ============ */

export function CoachPreview() {
  const t = useT();
  const kpis = [
    t('أعضاء نشطين'),
    t('مسائل الفريق'),
    t('متوسط نسبة القبول'),
    t('ترتيب الفريق'),
  ];
  return (
    <div className="pv-window">
      <WindowBar route="/coach" title={t('لوحة المدرب')} end={<span className="pv-bar__live"><span className="dot" />{t('شغال')}</span>} />
      <div className="pv-kpis">
        {kpis.map((label) => (
          <div className="pv-kpi" key={label}>
            <span className="pv-kpi__label">{label}</span>
            <span className="pv-kpi__value num">—</span>
          </div>
        ))}
      </div>
      <div className="pv-table-wrap">
        <table className="table pv-table">
          <thead>
            <tr>
              <th>{t('العضو')}</th>
              <th>{t('مسائل محلولة')}</th>
              <th>{t('نسبة القبول')}</th>
              <th>{t('آخر نشاط')}</th>
              <th>{t('الحالة')}</th>
              <th>{t('آخر 7 أيام')}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={6} className="pv-table__empty">
                {t('سجّل دخول بحساب مدرب — وهتشوف الفريق الحقيقي بتاعك هنا، عضو عضو.')}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="pv-heat-head">
        <span>{t('خريطة إتقان المواضيع')}</span>
        <span className="pv-heat-head__note">{t('لكل عضو × كل موضوع (0–100) — من تسليماته الفعلية')}</span>
      </div>
      <div className="pv-table-wrap">
      <div className="pv-heat" aria-hidden="true">
        <span className="pv-heat__corner" />
        {COACH_TOPICS.map((topic) => (
          <span key={topic} className="pv-heat__col" dir="ltr">{topic}</span>
        ))}
        {[0, 1].map((row) => (
          <Fragment key={row}>
            <span className="pv-heat__row-label">{t('عضو الفريق')}</span>
            {COACH_TOPICS.map((topic) => (
              <span key={`${row}-${topic}`} className="pv-heat__cell">·</span>
            ))}
          </Fragment>
        ))}
      </div>
      </div>
    </div>
  );
}

/* ============ معاينة المسابقة: تايمر + لوحة نتائج ICPC ============ */

export function ContestPreview() {
  const t = useT();
  return (
    <div className="pv-window">
      <WindowBar
        route="/contest"
        title={t('المحاكاة الحية')}
        end={<span className="pv-bar__live"><span className="dot dot--live" />{t('شغال')}</span>}
      />
      <div className="pv-contest-head">
        <div className="pv-contest-meta">
          <span className="badge badge--muted">{t('جزاء')} · +20</span>
          <span className="badge badge--muted">{t('يتجمّد قبل النهاية')}</span>
        </div>
        <div className="pv-timer">
          <span className="pv-timer__label">{t('الوقت المتبقي')}</span>
          <span className="pv-timer__value num" dir="ltr">--:--:--</span>
        </div>
      </div>
      <div className="pv-table-wrap">
        <table className="table scoreboard pv-table">
          <thead>
            <tr>
              <th>#</th>
              <th>{t('الفريق')}</th>
              <th>{t('محلولة')}</th>
              <th>{t('جزاء')}</th>
              {CONTEST_COLUMNS.map((c) => (
                <th key={c} dir="ltr">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={9} className="pv-table__empty">
                {t('مفيش فرق مسجّلة في المحاكاة دي لسه — أول تسليم هيظهر هنا.')}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="pv-caption">{t('الترتيب بيتحدّث من التسليمات كل 10 ثواني، وبيتجمّد في آخر وقت المسابقة.')}</p>
    </div>
  );
}

/* ============ معاينة المجتمع: إعلانات + نقاش المسائل ============ */

export function CommunityPreview() {
  const t = useT();
  return (
    <div className="pv-window pv-window--community">
      <WindowBar route="/community" title={t('المجتمع')} end={<span className="pv-bar__live"><span className="dot" />{t('شغال')}</span>} />
      <ul className="pv-community">
        <li>
          <span className="pv-community__title">{t('إعلانات المدربين والأدمن')}</span>
          <span className="pv-community__line">{t('مواعيد المحاكاة وأي تنبيه مهم للفريق — بتظهر لكل المسجّلين.')}</span>
        </li>
        <li>
          <span className="pv-community__title">{t('نقاش على كل مسألة')}</span>
          <span className="pv-community__line">{t('اسأل ورد على سؤالك جوه صفحة المسألة، من غير ما تحط الحل كامل.')}</span>
        </li>
        <li>
          <span className="pv-community__title">{t('تعديل وحذف لصاحب المنشور')}</span>
          <span className="pv-community__line">{t('الأدمن يقدر يدير أي منشور، وصاحبه يقدر يعدّل ويمسح بتاعه.')}</span>
        </li>
      </ul>
      <p className="pv-caption">
        <IconLock width={12} height={12} /> {t('المجتمع للمسجّلين — سجّل دخولك عشان تقرأ وتشارك.')}
      </p>
    </div>
  );
}

export default ProblemBankPreview;
