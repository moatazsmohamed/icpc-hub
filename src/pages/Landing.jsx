import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import Brand from '../components/Brand';
import {
  IconArrow,
  IconCheck,
  IconClock,
  IconCode,
  IconMenu,
  IconClose,
  IconTarget,
  IconTrophy,
  IconUsers,
} from '../components/Icons';
import {
  ProblemBankPreview,
  SolvePreview,
  CoachPreview,
  ContestPreview,
  CommunityPreview,
} from '../components/ProductPreview';
import { useT } from '../i18n/index.js';
import LanguageSwitch from '../components/LanguageSwitch';
import ThemeSwitch from '../components/ThemeSwitch';
import { request } from '../lib/api.js';
import '../styles/landing.css';

/**
 * الصفحة الرئيسية — منتج حقيقي، مش قالب: كل رقم من /api/stats، وكل مسألة
 * في المعاينة من /api/problems، وحالة التصحيح من /api/features. لو الـ API
 * مش متاح، الأرقام بتختفي والمعاينة بتقول إن المسائل لايف من الـ API —
 * مفيش أرقام أو نشاط مخترع في أي حتة.
 */

const NAV_LINKS = [
  { to: '/problems', label: 'بنك المسائل' },
  { to: '/contest', label: 'المسابقات' },
  { to: '/coach', label: 'لوحة المدرب' },
  { to: '/community', label: 'المجتمع' },
];

const FAQ_ITEMS = [
  {
    question: 'هل لازم أكون خبير برمجة عشان أبدأ؟',
    answer: 'لأ. بنك المسائل متقسم حسب الموضوع والمستوى، فاختار مسألة تناسبك وابدأ خطوة خطوة.',
  },
  {
    question: 'إيه لغات البرمجة الموجودة في المحرر؟',
    answer: 'تقدر تكتب وتسلم بـ C++17 أو Python 3 أو Java 17 من محرر المنصة.',
  },
  {
    question: 'التلميحات بتأثر على نقاط المسألة إزاي؟',
    answer: 'التلميحات بتتفتح على 3 مستويات: أول مستوى من غير خصم، وبعده خصم 10% ثم 20%. كل فتح بيتسجل مع التسليم.',
  },
  {
    question: 'المدرب يقدر يتابع إيه من لوحة الفريق؟',
    answer: 'اللوحة بتعرض الحلول ونسبة القبول وآخر نشاط وإتقان كل عضو للموضوعات، من التسليمات الفعلية.',
  },
  {
    question: 'المسابقة بتحسب الترتيب إزاي؟',
    answer: 'الترتيب بعدد المسائل المحلولة، ثم الجزاء الزمني؛ وكل محاولة خاطئة تضيف 20 دقيقة.',
  },
  {
    question: 'أقدر أقرأ وأشارك في المجتمع كزائر؟',
    answer: 'المجتمع للمسجلين: تقدر تتابع إعلانات الفريق وتشارك في نقاشات المسائل بعد تسجيل الدخول.',
  },
];

const studentSteps = [
  { title: 'اعمل حساب طالب', line: 'بإيميلك، وفعّل الحساب من رسالة التأكيد.' },
  { title: 'اختار مسألة', line: 'البنك مرتّب بالموضوع والمستوى، فتبدأ من اللي يناسبك.' },
  { title: 'حل وسلّم', line: 'اكتب الكود، وافتح تلميح لو وقفت، وسلّم على الاختبارات.' },
  { title: 'شوف تقدمك', line: 'النتيجة بتتسجل، وبعدها تدخل مسابقة محاكاة كاملة.' },
];

const coachSteps = [
  { title: 'اعمل حساب مدرب', line: 'اعمل حسابك وأكّد إيميلك، وبعدها اطلب دور المدرب من ملفك الشخصي — الأدمن بيفعّله.' },
  { title: 'جهّز فريقك', line: 'فريق واحد بيضم الأعضاء، وكل تسليم بيتسجل عليه.' },
  { title: 'تابع من اللوحة', line: 'مين حل إيه، وإتقان كل عضو لكل موضوع، من التسليمات نفسها.' },
  { title: 'شغّل محاكاة', line: 'اختار مسائل من البنك واعمل مسابقة بوقت ولوحة نتائج.' },
];

function formatNumber(value) {
  return Number.isFinite(value) ? value.toLocaleString('en-US') : null;
}

function SectionLabel({ index, children }) {
  return (
    <span className="lp-label">
      <span className="num" dir="ltr">{index}</span>
      <span aria-hidden="true">—</span>
      {children}
    </span>
  );
}

function StatusChip({ status, t }) {
  const label = status === 'live' ? t('شغال') : status === 'partial' ? t('شغال جزئيًا') : t('قيد التطوير');
  return (
    <span className={`lp-status lp-status--${status}`}>
      <span className="lp-status__dot" aria-hidden="true" />
      {label}
    </span>
  );
}

function RevealSection({ children, ...props }) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.section
      {...props}
      initial={reduceMotion ? false : { opacity: 0, y: 24 }}
      whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.58, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.section>
  );
}

function FeatureCopy({ t, icon: Icon, title, line, bullets, ctaTo, ctaLabel, status }) {
  return (
    <div className="lp-feature__copy">
      <div className="lp-feature__head">
        <span className="lp-feature__icon"><Icon width={18} height={18} /></span>
        <StatusChip status={status} t={t} />
      </div>
      <h3 className="lp-feature__title">{title}</h3>
      <p className="lp-feature__line">{line}</p>
      <ul className="lp-feature__list">
        {bullets.map((b) => (
          <li key={b}><IconCheck width={14} height={14} />{b}</li>
        ))}
      </ul>
      <Link to={ctaTo} className="lp-feature__cta">
        {ctaLabel}
        <IconArrow width={15} height={15} className="lp-icon-arrow" />
      </Link>
    </div>
  );
}

export default function Landing() {
  const t = useT();
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 140, damping: 32, restDelta: 0.001 });
  const progressOrigin = document.documentElement.dir === 'rtl' ? 'right' : 'left';
  const [stats, setStats] = useState(null);
  const [flags, setFlags] = useState(null);
  const [problems, setProblems] = useState([]);
  const [problemsLoading, setProblemsLoading] = useState(true);
  const [problemsFailed, setProblemsFailed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const menuPanelRef = useRef(null);

  useEffect(() => {
    let alive = true;
    request('/api/stats', { auth: false })
      .then((data) => {
        if (alive && data && Number.isFinite(data.problems)) setStats(data);
      })
      .catch(() => {});
    request('/api/features', { auth: false })
      .then((data) => {
        if (alive && data) setFlags(data);
      })
      .catch(() => {});
    request('/api/problems?limit=6', { auth: false })
      .then((data) => {
        if (!alive) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setProblems(items);
        setProblemsFailed(items.length === 0);
      })
      .catch(() => {
        if (alive) setProblemsFailed(true);
      })
      .finally(() => {
        if (alive) setProblemsLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  // القائمة تتحرك مع التركيز، وتقفل عند الخروج منها أو عند العودة لسطح المكتب.
  useEffect(() => {
    if (!menuOpen) return undefined;
    menuPanelRef.current?.querySelector('a')?.focus();

    const onKey = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    const onPointerDown = (e) => {
      if (menuPanelRef.current?.contains(e.target) || menuButtonRef.current?.contains(e.target)) return;
      setMenuOpen(false);
    };
    const desktop = window.matchMedia('(min-width: 900px)');
    const onBreakpoint = (e) => {
      if (e.matches) setMenuOpen(false);
    };

    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointerDown);
    desktop.addEventListener('change', onBreakpoint);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointerDown);
      desktop.removeEventListener('change', onBreakpoint);
    };
  }, [menuOpen]);

  const judgingOn = flags ? flags.judging_enabled !== false : null;
  const problemsCount = formatNumber(stats?.problems);
  const testsCount = formatNumber(stats?.tests);
  const contestsCount = formatNumber(stats?.contests);
  const practiceStatus = judgingOn === true ? 'live' : 'partial';

  return (
    <div className="lp">
      <a className="lp__skip" href="#lp-main">{t('تخطي للمحتوى')}</a>

      <header className="lp-nav">
        <motion.span
          className="lp-nav__progress"
          style={{ scaleX: smoothProgress, transformOrigin: progressOrigin }}
          aria-hidden="true"
        />
        <div className="lp__container lp-nav__inner">
          <Link to="/" className="lp-nav__brand" aria-label="ICPC Hub">
            <Brand variant="lockup" />
          </Link>

          <nav className="lp-nav__links" aria-label={t('روابط الصفحة')}>
            {NAV_LINKS.map((link) => (
              <Link key={link.to} to={link.to}>{t(link.label)}</Link>
            ))}
          </nav>

          <div className="lp-nav__actions">
            <ThemeSwitch iconOnly />
            <LanguageSwitch />
            <Link to="/login" className="btn btn--ghost btn--sm lp-nav__signin">{t('دخول')}</Link>
            <Link to="/login?mode=register&role=student" className="btn btn--primary btn--sm lp-nav__cta">{t('ابدأ دلوقتي')}</Link>
            <button
              type="button"
              className="btn btn--ghost btn--sm lp-nav__menu"
              ref={menuButtonRef}
              aria-expanded={menuOpen}
              aria-controls="lp-mobile-menu"
              aria-label={t('القائمة')}
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <IconClose width={17} height={17} /> : <IconMenu width={17} height={17} />}
            </button>
          </div>
        </div>

        <nav
          id="lp-mobile-menu"
          ref={menuPanelRef}
          className="lp-nav__panel"
          aria-label={t('روابط الصفحة')}
          hidden={!menuOpen}
        >
            <div className="lp__container lp-nav__panel-inner">
              {NAV_LINKS.map((link) => (
                <Link key={link.to} to={link.to} onClick={() => setMenuOpen(false)}>{t(link.label)}</Link>
              ))}
              <span className="lp-nav__panel-sep" aria-hidden="true" />
              <Link to="/login" onClick={() => setMenuOpen(false)}>{t('دخول')}</Link>
              <Link to="/login?mode=register&role=student" onClick={() => setMenuOpen(false)}>{t('ابدأ دلوقتي')}</Link>
            </div>
        </nav>
      </header>

      <main id="lp-main">
        {/* ============ الهيرو: نسخ × معاينة حقيقية من البنك ============ */}
        <section className="lp-hero">
          <div className="lp__container lp-hero__inner">
            <motion.div
              className="lp-hero__copy"
              initial={reduceMotion ? false : { opacity: 0, y: 22 }}
              animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.62, ease: [0.22, 1, 0.36, 1] }}
            >
              <span className="lp-hero__eyebrow">
                <span className="lp-hero__eyebrow-dot" aria-hidden="true" />
                <span dir="ltr">ICPC HUB — TRAIN · COMPETE · COACH</span>
              </span>

              <h1 className="lp-title">
                {t('من أول مسألة')}
                <br />
                <em>{t('لحد لوحة النتائج النهائية')}</em>
              </h1>

              <p className="lp-lead">
                {t('بنك مسائل مصنّف بالموضوع والمستوى، تلميحات تدريجية بخصم واضح، ومحرر كود — وبعدها لوحة مدرب ومحاكاة مسابقة. التسليم الواحد بيغذّي التدريب والترتيب وتقرير المدرب.')}
              </p>

              <div className="lp-cta">
                <Link to="/login?mode=register&role=student" className="btn btn--primary">
                  {t('ابدأ التدريب')}
                  <IconArrow width={15} height={15} className="lp-icon-arrow" />
                </Link>
                <Link to="/problems" className="btn btn--secondary">{t('استكشف المنصة')}</Link>
              </div>

              <div className="lp-hero__caps" aria-label={t('قدرات المنصة')}>
                <span dir="ltr">C++17 · Python 3 · Java 17</span>
                <span aria-hidden="true">·</span>
                <span>{t('تلميحات بخصم')} <span dir="ltr">0% / 10% / 20%</span></span>
              </div>

              {stats && (
                <dl className="lp-hero__stats">
                  {problemsCount && (
                    <div>
                      <dt className="num" dir="ltr">{problemsCount}</dt>
                      <dd>{t('مسألة منشورة في البنك')}</dd>
                    </div>
                  )}
                  {testsCount && (
                    <div>
                      <dt className="num" dir="ltr">{testsCount}</dt>
                      <dd>{t('اختبار بيتحسب عليه الحل')}</dd>
                    </div>
                  )}
                  {contestsCount && (
                    <div>
                      <dt className="num" dir="ltr">{contestsCount}</dt>
                      <dd>{t('مسابقة عامة')}</dd>
                    </div>
                  )}
                </dl>
              )}

              {judgingOn === false && (
                <p className="lp-hero__judging">
                  <IconClock width={13} height={13} />
                  {t('التصحيح التلقائي على النسخة العامة متوقف مؤقتًا، والمسائل والتلميحات شغالة')}
                </p>
              )}
            </motion.div>

            <motion.div
              className="lp-hero__visual"
              initial={reduceMotion ? false : { opacity: 0, x: document.documentElement.dir === 'rtl' ? -28 : 28, scale: 0.97 }}
              animate={reduceMotion ? undefined : { opacity: 1, x: 0, scale: 1 }}
              whileHover={reduceMotion ? undefined : { y: -5 }}
              transition={{ duration: 0.72, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            >
              <ProblemBankPreview
                problems={problems}
                loading={problemsLoading}
                failed={problemsFailed}
                judgingOn={judgingOn}
              />
            </motion.div>
          </div>
        </section>

        {/* ============ البداية: اختار مسارك بسرعة ============ */}
        <RevealSection className="lp-section lp-section--soft" aria-labelledby="lp-journey-title">
          <div className="lp__container">
            <div className="lp-section__head">
              <SectionLabel index="01">{t('إزاي تبدأ')}</SectionLabel>
              <h2 className="lp-section__title" id="lp-journey-title">{t('طريقان — طالب ومدرب')}</h2>
              <p className="lp-section__note">{t('نفس المنصة ونفس البيانات. الفرق في اللي بتعمله أول ما تدخل.')}</p>
            </div>

            <div className="lp-paths">
              <div className="lp-path">
                <div className="lp-path__head">
                  <IconCode width={17} height={17} />
                  <h3>{t('لو انت طالب')}</h3>
                </div>
                <ol className="lp-path__steps">
                  {studentSteps.map((step, i) => (
                    <li key={step.title}>
                      <span className="num lp-path__num" dir="ltr">{String(i + 1).padStart(2, '0')}</span>
                      <span>
                        <strong>{t(step.title)}</strong>
                        <span>{t(step.line)}</span>
                      </span>
                    </li>
                  ))}
                </ol>
                <Link to="/login?mode=register&role=student" className="btn btn--primary btn--sm lp-path__cta">
                  {t('سجل كطالب')}
                </Link>
              </div>

              <div className="lp-path">
                <div className="lp-path__head">
                  <IconUsers width={17} height={17} />
                  <h3>{t('لو انت مدرب')}</h3>
                </div>
                <ol className="lp-path__steps">
                  {coachSteps.map((step, i) => (
                    <li key={step.title}>
                      <span className="num lp-path__num" dir="ltr">{String(i + 1).padStart(2, '0')}</span>
                      <span>
                        <strong>{t(step.title)}</strong>
                        <span>{t(step.line)}</span>
                      </span>
                    </li>
                  ))}
                </ol>
                <Link to="/login?mode=register&role=coach" className="btn btn--secondary btn--sm lp-path__cta">
                  {t('سجل كمدرب')}
                </Link>
              </div>
            </div>
          </div>
        </RevealSection>

        {/* ============ 02 التدريب ============ */}
        <RevealSection className="lp-section" aria-labelledby="lp-practice-title">
          <div className="lp__container">
            <div className="lp-section__head">
              <SectionLabel index="02">{t('التدريب')}</SectionLabel>
              <h2 className="lp-section__title" id="lp-practice-title">
                {t('مسائل مصنّفة، وتلميحات تفتح واحدة واحدة')}
              </h2>
            </div>

            <div className="lp-feature lp-feature--wide">
              <FeatureCopy
                t={t}
                icon={IconCode}
                status={practiceStatus}
                title={t('من البنك للمحرر في خطوتين')}
                line={t('كل مسألة ليها موضوع ومستوى ونقاط، ونسبة الحل بتتحسب من التسليمات الفعلية. التلميحات تلات مستويات، وكل فتح بيتسجل على السيرفر وبيخصم من نقاط التسليم.')}
                bullets={[
                  t('فلترة وبحث بالموضوع والمستوى — والفلتر ظاهر في الرابط'),
                  t('بيان بالعربي، وبالإنجليزي للمسائل المترجمة'),
                  t('محرر C++17 وPython 3 وJava 17 من غير ما تثبّت حاجة'),
                  t('نقاط التسليم بتتخصم حسب التلميحات اللي فتحتها'),
                ]}
                ctaTo="/problems"
                ctaLabel={t('افتح بنك المسائل')}
              />
              <SolvePreview judgingOn={judgingOn} />
            </div>
          </div>
        </RevealSection>

        {/* ============ 03 تحليل الفرق ============ */}
        <RevealSection className="lp-section lp-section--soft" aria-labelledby="lp-coach-title">
          <div className="lp__container">
            <div className="lp-section__head">
              <SectionLabel index="03">{t('تحليل الفرق')}</SectionLabel>
              <h2 className="lp-section__title" id="lp-coach-title">
                {t('المدرب بيشوف الفريق من نفس التسليمات')}
              </h2>
            </div>

            <div className="lp-feature lp-feature--flip">
              <FeatureCopy
                t={t}
                icon={IconTarget}
                status="live"
                title={t('من غير ما تسأل حد وصل لفين')}
                line={t('لوحة المدرب بتتجمع من تسليمات الأعضاء الفعلية: مين حل إيه، ونسبة القبول، وآخر نشاط، وخريطة إتقان لكل عضو في كل موضوع.')}
                bullets={[
                  t('أعضاء نشطين ومتوسط نسبة قبول الفريق'),
                  t('إتقان بالموضوع لكل عضو، وأضعف موضوع ظاهر على طول'),
                  t('تنبيهات بتتولّد من بيانات التدريب نفسها'),
                  t('نشاط الأسبوع وخط زمني للتسليمات'),
                ]}
                ctaTo="/coach"
                ctaLabel={t('افتح لوحة المدرب')}
              />
              <CoachPreview />
            </div>
          </div>
        </RevealSection>

        {/* ============ 04 محاكاة المسابقة ============ */}
        <RevealSection className="lp-section" aria-labelledby="lp-sim-title">
          <div className="lp__container">
            <div className="lp-section__head">
              <SectionLabel index="04">{t('محاكاة المسابقة')}</SectionLabel>
              <h2 className="lp-section__title" id="lp-sim-title">
                {t('مسابقة بتايمر حقيقي ونتائج ICPC')}
              </h2>
            </div>

            <div className="lp-feature">
              <FeatureCopy
                t={t}
                icon={IconTrophy}
                status="live"
                title={t('نفس قواعد الترتيب — من غير جدول يدوي')}
                line={t('محاكاة كاملة من وقت البداية للنهاية الحقيقيين: ترتيب بعدد الحلول ثم الجزاء (+20 لكل محاولة غلط)، وتجميد للوحة قبل النهاية، وتغذية بآخر التسليمات.')}
                bullets={[
                  t('التايمر بيتحسب من وقت البداية والنهاية الفعليين'),
                  t('خلايا المسائل: وقت الحل، أول حل، والمحاولات الغلط'),
                  t('حالة كل مسألة: اتحلت عند كام فريق ومين أول حل'),
                ]}
                ctaTo="/contest"
                ctaLabel={t('افتح المحاكاة الحية')}
              />
              <ContestPreview />
            </div>
          </div>
        </RevealSection>

        {/* ============ 05 المجتمع — شريط أصغر ============ */}
        <RevealSection className="lp-section lp-section--community" aria-labelledby="lp-community-title">
          <div className="lp__container">
            <div className="lp-community">
              <div className="lp-community__copy">
                <SectionLabel index="05">{t('المجتمع')}</SectionLabel>
                <div className="lp-feature__head">
                  <h2 className="lp-feature__title lp-feature__title--inline" id="lp-community-title">
                    {t('إعلانات ونقاش — جوه المنصة')}
                  </h2>
                  <StatusChip status="live" t={t} />
                </div>
                <p className="lp-feature__line">
                  {t('لوحة إعلانات للمدربين والأدمن، ونقاش على كل مسألة للمسجّلين — بدل ما الكلام يتوزع بين الشات والملفات.')}
                </p>
                <Link to="/community" className="lp-feature__cta">
                  {t('افتح المجتمع')}
                  <IconArrow width={15} height={15} className="lp-icon-arrow" />
                </Link>
              </div>
              <CommunityPreview />
            </div>
          </div>
        </RevealSection>

        {/* ============ أسئلة بتتكرر ============ */}
        <RevealSection className="lp-section lp-section--soft" aria-labelledby="lp-faq-title">
          <div className="lp__container">
            <div className="lp-section__head">
              <SectionLabel index="06">{t('أسئلة بتتكرر')}</SectionLabel>
              <h2 className="lp-section__title" id="lp-faq-title">{t('ابدأ وأنت عارف الخطوة الجاية')}</h2>
              <p className="lp-section__note">{t('إجابات سريعة عن المسائل والتلميحات والفرق والمسابقات.')}</p>
            </div>
            <div className="lp-faq">
              {FAQ_ITEMS.map(({ question, answer }) => (
                <details className="lp-faq__item" key={question}>
                  <summary>{t(question)}</summary>
                  <p>{t(answer)}</p>
                </details>
              ))}
            </div>
          </div>
        </RevealSection>

        {/* ============ الهاكاثون ============ */}
        <RevealSection className="lp-section lp-section--hack" aria-labelledby="lp-hack-title">
          <div className="lp__container">
            <div className="lp-hack">
              <div className="lp-hack__intro">
                <SectionLabel index="07">{t('الهاكاثون')}</SectionLabel>
                <h2 className="lp-hack__title" id="lp-hack-title">
                  {t('Judge Hackathon 2026 — منصة ICPC Hub كمشروع تقديم')}
                </h2>
                <p className="lp-hack__line">
                  {t('المنصة دي هي مشروع التقديم لهاكاثون Judge Hackathon 2026 (المعروف في إعلان المنظمين باسم JudgeCraft) اللي بينظّمه مجتمع BATU ICPC من 16 لـ 20 ديسمبر 2026.')}
                </p>
              </div>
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
        </RevealSection>
      </main>

      <footer className="lp-footer">
        <div className="lp__container">
          <div className="lp-footer__top">
            <div className="lp-footer__brand">
              <Brand variant="lockup" />
              <p>{t('منصة تدريب ومسابقات ICPC — من أول مسألة لحد لوحة النتائج.')}</p>
              <div className="lp-footer__ctas">
                <Link to="/login?mode=register&role=student" className="btn btn--primary btn--sm">{t('ابدأ التدريب')}</Link>
                <Link to="/login" className="btn btn--ghost btn--sm">{t('دخول')}</Link>
              </div>
            </div>

            <nav className="lp-footer__col" aria-label={t('المنصة')}>
              <h3>{t('المنصة')}</h3>
              <Link to="/problems">{t('بنك المسائل')}</Link>
              <Link to="/contest">{t('المسابقات')}</Link>
              <Link to="/coach">{t('لوحة المدرب')}</Link>
              <Link to="/community">{t('المجتمع')}</Link>
            </nav>

            <nav className="lp-footer__col" aria-label={t('الحساب')}>
              <h3>{t('الحساب')}</h3>
              <Link to="/login">{t('تسجيل الدخول')}</Link>
              <Link to="/login?mode=register&role=student">{t('سجل كطالب')}</Link>
              <Link to="/login?mode=register&role=coach">{t('سجل كمدرب')}</Link>
              <Link to="/submissions">{t('سجل التسليمات')}</Link>
            </nav>

            <nav className="lp-footer__col" aria-label={t('قانوني')}>
              <h3>{t('قانوني')}</h3>
              <Link to="/terms">{t('الشروط')}</Link>
              <Link to="/privacy">{t('الخصوصية')}</Link>
              <Link to="/security">{t('الأمان')}</Link>
            </nav>
          </div>

          <div className="lp-footer__meta">
            <span>{t('ICPC Hub · مشروع تقديم هاكاثون Judge Hackathon 2026 · مجتمع BATU ICPC')}</span>
            <span className="lp-footer__controls">
              <ThemeSwitch iconOnly />
              <LanguageSwitch />
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
