import { Link } from 'react-router-dom';
import Logo from '../components/Logo';
import {
  IconArrow,
  IconCode,
  IconTarget,
  IconTrophy,
  IconUsers,
  IconCheck,
} from '../components/Icons';
import { useT } from '../i18n/index.js';
import LanguageSwitch from '../components/LanguageSwitch';
import ThemeSwitch from '../components/ThemeSwitch';

/**
 * الصفحة الرئيسية (landing) — أول حاجة بتفتح.
 * نفس الهوية: خلفية داكنة، تيل أساسي، بنفسجي في التاجات بس، بدون glow قوي.
 * زرار "دخول" بيروح لشاشة تسجيل الدخول، و"ابدأ التدريب" بيروح لبنك المسائل.
 */

const modules = [
  {
    icon: IconCode,
    title: 'تدريب',
    line: 'بنك مسائل مصنّف بالموضوع والمستوى، وتلميحات متدرجة بتحرّك تفكيرك من غير ما تحرق الحل.',
    to: '/problems',
  },
  {
    icon: IconTarget,
    title: 'تحليل',
    line: 'لوحة للمدرب بتوضّح أداء كل عضو وإتقانه لكل موضوع من تسليماته الفعلية.',
    to: '/coach',
  },
  {
    icon: IconTrophy,
    title: 'محاكاة',
    line: 'مسابقة كاملة بتايمر ولوحة نتائج حقيقية بتتحدّث لحظيًا مع كل تسليم.',
    to: '/contest',
  },
  {
    icon: IconUsers,
    title: 'مجتمع',
    line: 'مراجعات بين الزملاء على الحلول ونقاشات على المسائل.',
    to: null,
    soon: true,
  },
];

const stats = [
  { value: '20', label: 'مسألة في البنك' },
  { value: '8', label: 'فرق مسجّلة' },
  { value: '5', label: 'مسابقات محاكاة' },
  { value: '256', label: 'تست كيس' },
];

export default function Landing() {
  const t = useT();
  return (
    <div className="landing">
      <header className="landing__nav">
        <Link to="/" className="landing__brand">
          <Logo size={34} />
          <span>
            <span className="landing__brand-name">ICPC Hub</span>
            <span className="landing__brand-sub">{t('منصة تدريب ومسابقات')}</span>
          </span>
        </Link>

        <div className="landing__nav-actions">
          <ThemeSwitch />
          <LanguageSwitch />
          <Link to="/login" className="btn btn--secondary btn--sm">
            {t('دخول')}
          </Link>
        </div>
      </header>

      <main className="landing__main">
        <section className="landing__hero">
          <span className="badge badge--muted">
            <span className="dot" style={{ background: 'var(--accent)' }} />
            {t('هاكاثون JudgeCraft 2026')}
          </span>

          <h1 className="landing__title">
            {t('من أول تدريب لحد')} <em>{t('المسابقة')}</em>
          </h1>

          <p className="landing__sub">
            {t('منصة واحدة بتمشي مع المتسابق من أول مسألة لحد ما ينافس في مسابقة حقيقية.')}
          </p>

          <div className="landing__cta">
            <Link to="/problems" className="btn btn--primary">
              {t('ابدأ التدريب')}
              <IconArrow width={16} height={16} />
            </Link>
          </div>

          <ul className="landing__points">
            <li>
              <IconCheck width={14} height={14} />
              {t('تصحيح حقيقي على sandbox معزول')}
            </li>
            <li>
              <IconCheck width={14} height={14} />
              {t('تلميحات مؤلفة مع كل مسألة، بدون أي API مدفوع')}
            </li>
          </ul>
        </section>

        <section className="landing__modules" aria-label={t('وحدات المنصة')}>
          {modules.map(({ icon: Icon, title, line, to, soon }) => {
            const content = (
              <>
                <span className="landing__module-head">
                  <span className="landing__module-icon">
                    <Icon width={17} height={17} />
                  </span>
                  <span className="landing__module-title">{t(title)}</span>
                  {soon && <span className="badge badge--muted landing__module-soon">{t('قريبًا')}</span>}
                </span>
                <span className="landing__module-line">{t(line)}</span>
              </>
            );

            return to ? (
              <Link key={title} to={to} className="card landing__module">
                {content}
              </Link>
            ) : (
              <div key={title} className="card landing__module landing__module--soon">
                {content}
              </div>
            );
          })}
        </section>

        <section className="landing__stats" aria-label={t('أرقام المنصة')}>
          {stats.map((item) => (
            <div key={item.label} className="landing__stat">
              <span className="landing__stat-value num">{item.value}</span>
              <span className="landing__stat-label">{t(item.label)}</span>
            </div>
          ))}
        </section>
      </main>

      <footer className="landing__footer">
        <span>{t('ICPC Hub — منصة تدريب وإدارة مسابقات ICPC')}</span>
        <span className="landing__footer-sep">·</span>
        <span>{t('عربي RTL')}</span>
      </footer>
    </div>
  );
}
