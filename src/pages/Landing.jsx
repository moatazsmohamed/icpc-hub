import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Brand from '../components/Brand';
import {
  IconArrow,
  IconBolt,
  IconCheck,
  IconCode,
  IconTarget,
  IconTrophy,
  IconUsers,
} from '../components/Icons';
import { useT } from '../i18n/index.js';
import LanguageSwitch from '../components/LanguageSwitch';
import ThemeSwitch from '../components/ThemeSwitch';
import { request } from '../lib/api.js';
import '../styles/landing.css';

/**
 * الصفحة الرئيسية العامة — صفحة تعريف بالمنتج، عربي RTL أولًا وبعدها إنجليزي.
 *
 * قاعدة الأرقام: كل رقم في الصفحة بيتقرأ من الـ API وقت الفتح (/api/stats).
 * لو الـ API مش متاح القسم كله بيختفي بدل ما نكتب رقم ثابت أو صفر.
 *
 * قاعدة الحالة: كل وحدة مكتوب عليها شغالة دلوقتي ولا لسه خطة، واللي نصّه شغال
 * بيتكتب صريح. الـ flags بتيجي من /api/features عشان الصفحة ما تدّعيش حاجة
 * مش شغالة على النشرة العامة (زي التصحيح لو الـ judge مقفول).
 */

const units = [
  {
    icon: IconCode,
    name: 'تدريب',
    status: 'live',
    line: 'بنك مسائل مصنّف بالموضوع والمستوى، ولكل مسألة تلميحات متدرجة واختبارات بتتحسب عليها.',
  },
  {
    icon: IconTarget,
    name: 'تحليل',
    status: 'live',
    line: 'لوحة للمدرب بتجمع تسليمات الفريق وبتوضّح إتقان كل عضو لكل موضوع بأرقام من الشغل الفعلي.',
  },
  {
    icon: IconTrophy,
    name: 'محاكاة',
    status: 'live',
    line: 'مسابقة كاملة بتايمر ولوحة نتائج بتتحدّث مع كل تسليم، وقاعدة تجميد في آخر وقت المسابقة.',
  },
  {
    icon: IconUsers,
    name: 'مجتمع',
    status: 'live',
    line: 'نقاش على كل مسألة، ولوحة إعلانات للمدرب والأدمن، وتعديل وحذف لصاحب المنشور.',
  },
];

const studentSteps = [
  { title: 'اعمل حساب طالب', line: 'بإيميلك، وفعّل الحساب من رسالة التأكيد.' },
  { title: 'اختار مسألة', line: 'البنك مرتّب بالموضوع والمستوى، فتبدأ من اللي يناسبك.' },
  { title: 'حل وسلّم', line: 'اكتب الكود، وافتح تلميح لو وقفت، وسلّم على الاختبارات.' },
  { title: 'شوف تقدمك', line: 'النتيجة بتتسجل، وبعدها تدخل مسابقة محاكاة كاملة.' },
];

const coachSteps = [
  { title: 'اعمل حساب مدرب', line: 'التسجيل كطالب، والترقية لمدرب بتحصل من الأدمن.' },
  { title: 'جهّز فريقك', line: 'فريق واحد بيضم الأعضاء، وكل تسليم بيتسجل عليه.' },
  { title: 'تابع من اللوحة', line: 'مين حل إيه، وإتقان كل عضو لكل موضوع، من التسليمات نفسها.' },
  { title: 'شغّل محاكاة', line: 'اختار مسائل من البنك واعمل مسابقة بوقت ولوحة نتائج.' },
];

function formatNumber(value) {
  return Number.isFinite(value) ? value.toLocaleString('en-US') : null;
}

export default function Landing() {
  const t = useT();
  const [stats, setStats] = useState(null);
  const [flags, setFlags] = useState(null);

  useEffect(() => {
    let alive = true;
    request('/api/stats', { auth: false })
      .then((data) => {
        if (alive && data && Number.isFinite(data.problems)) setStats(data);
      })
      .catch(() => {
        /* الأرقام بتختفي لو الـ API مش متاح */
      });
    request('/api/features', { auth: false })
      .then((data) => {
        if (alive && data) setFlags(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const judgingOn = flags ? flags.judging_enabled !== false : null;
  const problems = formatNumber(stats?.problems);
  const tests = formatNumber(stats?.tests);
  const contests = formatNumber(stats?.contests);

  return (
    <div className="lp">
      <a className="lp__skip" href="#lp-main">
        {t('تخطي للمحتوى')}
      </a>

      <header className="lp-nav">
        <div className="lp__container lp-nav__inner">
          <Link to="/" className="lp-nav__brand">
            <Brand variant="lockup" />
            <span className="lp-nav__brand-sub">{t('منصة تدريب ومسابقات ICPC')}</span>
          </Link>

          <nav className="lp-nav__links" aria-label={t('روابط الصفحة')}>
            <Link to="/problems">{t('بنك المسائل')}</Link>
            <Link to="/contest">{t('المسابقات')}</Link>
            <Link to="/coach">{t('لوحة المدرب')}</Link>
          </nav>

          <div className="lp-nav__actions">
            <ThemeSwitch />
            <LanguageSwitch />
            <Link to="/login" className="btn btn--secondary btn--sm">
              {t('دخول')}
            </Link>
          </div>
        </div>
      </header>

      <main id="lp-main">
        <section className="lp-hero">
          <div className="lp__container lp-hero__inner">
            <div className="lp-hero__copy">
              <span className="lp-eyebrow">
                <IconBolt width={14} height={14} />
                {t('هاكاثون JudgeCraft 2026 · مجتمع BATU ICPC')}
              </span>

              <h1 className="lp-title" style={{ marginTop: 16 }}>
                {t('تدريب ومسابقات ICPC')} <em>{t('للطالب وللمدرب')}</em>
              </h1>

              <p className="lp-lead" style={{ marginTop: 14 }}>
                {t(
                  'منصة واحدة للطالب اللي بيستعد للمسابقات: بنك مسائل بالعربي بتلميحات متدرجة وتصحيح على اختبارات، وللمدرب اللي بيدير فريق: لوحة بتوريه أداء كل عضو في كل موضوع من تسليماته الفعلية.',
                )}
              </p>

              <div className="lp-cta" style={{ marginTop: 22 }}>
                <Link to="/login?mode=register&role=student" className="btn btn--primary">
                  {t('سجل كطالب')}
                  <IconArrow width={16} height={16} className="icon-arrow" />
                </Link>
                <Link to="/login?mode=register&role=coach" className="btn btn--secondary">
                  {t('سجل كمدرب')}
                </Link>
                <Link to="/start" className="btn btn--secondary btn--sm">
                  {t('أول مرة هنا؟ ابدأ في 3 خطوات')}
                </Link>
              </div>

              <ul className="lp-facts" style={{ marginTop: 24 }}>
                <li>
                  <IconCheck width={14} height={14} />
                  {t('مسائل مؤلفة بالعربي، لكل واحدة تلميحات متدرجة')}
                </li>
                <li>
                  <IconCheck width={14} height={14} />
                  {t('لوحة نتائج لحظية أثناء المسابقة')}
                </li>
                {judgingOn === false && (
                  <li>
                    <IconCheck width={14} height={14} />
                    {t('التصحيح التلقائي على النسخة العامة متوقف مؤقتًا، والمسائل والتلميحات شغالة')}
                  </li>
                )}
              </ul>
            </div>

            {stats && (
              <section aria-label={t('أرقام المنصة')}>
                <ul className="lp-stats">
                  <li className="lp-stat">
                    <span className="lp-stat__value">{problems}</span>
                    <span className="lp-stat__label">{t('مسألة منشورة في البنك')}</span>
                  </li>
                  <li className="lp-stat">
                    <span className="lp-stat__value">{tests}</span>
                    <span className="lp-stat__label">{t('اختبار بيتحسب عليه الحل')}</span>
                  </li>
                  <li className="lp-stat">
                    <span className="lp-stat__value">{contests}</span>
                    <span className="lp-stat__label">{t('مسابقة عامة')}</span>
                  </li>
                </ul>
                <p className="lp-stats__note">
                  {t('الأرقام بتتقرأ من الـ API وقت فتح الصفحة، مش مكتوبة في الكود.')}
                </p>
              </section>
            )}
          </div>
        </section>

        <section className="lp-section" aria-labelledby="lp-units-title">
          <div className="lp__container">
            <div className="lp-section__head">
              <h2 className="lp-section__title" id="lp-units-title">
                {t('الوحدات الأربع — إيه اللي شغال النهارده وإيه اللي لسه خطة')}
              </h2>
              <p className="lp-section__note">
                {t('كل وحدة مكتوب عليها حالتها الحقيقية. اللي لسه مش جاهز بنقوله صريح بدل ما نعد بيه.')}
              </p>
            </div>

            <div className="lp-units">
              {units.map(({ icon: Icon, name, status, line }) => (
                <article className="lp-unit" key={name}>
                  <div className="lp-unit__head">
                    <span className="lp-unit__icon">
                      <Icon width={18} height={18} />
                    </span>
                    <h3 className="lp-unit__name">{t(name)}</h3>
                    <span className={`lp-chip ${status === 'live' ? 'lp-chip--live' : 'lp-chip--partial'}`}>
                      {status === 'live' ? t('شغال') : t('خطة')}
                    </span>
                  </div>
                  <p className="lp-unit__line">{t(line)}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section" aria-labelledby="lp-flow-title">
          <div className="lp__container">
            <div className="lp-section__head">
              <h2 className="lp-section__title" id="lp-flow-title">
                {t('كيف بيشتغل — للطالب وللمدرب')}
              </h2>
            </div>

            <div className="lp-flow">
              <div className="lp-steps">
                <div className="lp-steps__head">
                  <span className="lp-unit__icon">
                    <IconCode width={18} height={18} />
                  </span>
                  <h3 className="lp-steps__title">{t('لو انت طالب')}</h3>
                </div>
                <ol>
                  {studentSteps.map((step, i) => (
                    <li className="lp-step" key={step.title}>
                      <span className="lp-step__num">{i + 1}</span>
                      <span>
                        <span className="lp-step__title">{t(step.title)}</span>
                        <span className="lp-step__line">{t(step.line)}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="lp-steps">
                <div className="lp-steps__head">
                  <span className="lp-unit__icon">
                    <IconTarget width={18} height={18} />
                  </span>
                  <h3 className="lp-steps__title">{t('لو انت مدرب')}</h3>
                </div>
                <ol>
                  {coachSteps.map((step, i) => (
                    <li className="lp-step" key={step.title}>
                      <span className="lp-step__num">{i + 1}</span>
                      <span>
                        <span className="lp-step__title">{t(step.title)}</span>
                        <span className="lp-step__line">{t(step.line)}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section" aria-labelledby="lp-hack-title">
          <div className="lp__container">
            <div className="lp-hack">
              <span className="lp-eyebrow" style={{ width: 'fit-content' }}>
                <IconTrophy width={14} height={14} />
                {t('الهاكاثون')}
              </span>
              <h2 className="lp-hack__title" id="lp-hack-title">
                {t('JudgeCraft 2026 — منصة ICPC Hub كمشروع تقديم')}
              </h2>
              <p className="lp-hack__line">
                {t(
                  'المنصة دي هي مشروع التقديم لهاكاثون JudgeCraft 2026 اللي بينظّمه مجتمع BATU ICPC من 16 لـ 20 ديسمبر 2026.',
                )}
              </p>
              <dl className="lp-hack__rows">
                <div className="lp-hack__row">
                  <dt>{t('الفترة')}</dt>
                  <dd>{t('16–20 ديسمبر 2026')}</dd>
                </div>
                <div className="lp-hack__row">
                  <dt>{t('اللي بنقدّمه')}</dt>
                  <dd>{t('منصة شغالة: بنك مسائل، تلميحات، لوحة مدرب، ومسابقات — مع كود وتوثيق.')}</dd>
                </div>
                <div className="lp-hack__row">
                  <dt>{t('الحالة')}</dt>
                  <dd>{t('تطوير مستمر — البنك بيكبر على دفعات متحققة، والتصحيح بيتفعّل على سيرفر المسابقة.')}</dd>
                </div>
              </dl>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp__container lp-footer__inner">
          <div className="lp-footer__brand">
            <Brand variant="lockup" />
            <span>{t('منصة تدريب وإدارة مسابقات ICPC')}</span>
          </div>

          <ul className="lp-footer__links">
            <li>
              <Link to="/problems">{t('بنك المسائل')}</Link>
            </li>
            <li>
              <Link to="/contest">{t('المسابقات')}</Link>
            </li>
            <li>
              <Link to="/coach">{t('لوحة المدرب')}</Link>
            </li>
            <li>
              <Link to="/login">{t('تسجيل الدخول')}</Link>
            </li>
            <li>
              <Link to="/login?mode=register">{t('إنشاء حساب')}</Link>
            </li>
            <li>
              <Link to="/terms">{t('شروط الاستخدام')}</Link>
            </li>
            <li>
              <Link to="/privacy">{t('سياسة الخصوصية')}</Link>
            </li>
          </ul>

          <p className="lp-footer__meta">
            {t('ICPC Hub · مشروع تقديم هاكاثون JudgeCraft 2026 · مجتمع BATU ICPC')}
          </p>
        </div>
      </footer>
    </div>
  );
}
