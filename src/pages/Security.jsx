import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { useLanguage } from '../i18n/index.js';
import { SECURITY_CONTENT } from '../lib/securityContent.js';
import '../styles/security.css';

/**
 * صفحة الأمان — بتوصف الحماية المتطبقة فعلًا، ومكان كل بند في الكود.
 *
 * المحتوى كله في lib/securityContent.js (عربي وإنجليزي بنفس الشكل)، مش في قاموس
 * الترجمة، لأن الصفحة بنية أقسام وبنود مش جمل متفرقة. القاعدة اللي بنكتب
 * بيها: البند ما يدخلش هنا غير لو اتأكدنا منه من الكود أو من الـAPI الحي؛
 * اللي ناقص مكانه قسم «قيود معروفة».
 */
export default function Security() {
  const lang = useLanguage();
  const c = SECURITY_CONTENT[lang] ?? SECURITY_CONTENT.ar;

  return (
    <AppShell title={c.title} crumb={c.title}>
      <header className="sec-hero">
        <span className="sec-hero__badge">{c.badge}</span>
        <h1 className="sec-hero__title">{c.title}</h1>
        <p className="sec-hero__lead">{c.lead}</p>
        <p className="sec-hero__meta">{c.meta}</p>
      </header>

      <div className="sec-stats">
        {c.stats.map((stat) => (
          <div className="sec-stat" key={stat.label}>
            <span className="sec-stat__value num">{stat.value}</span>
            <span className="sec-stat__label">{stat.label}</span>
          </div>
        ))}
      </div>

      {c.sections.map((section) => (
        <section className="sec-section" key={section.num} aria-labelledby={`sec-${section.num}`}>
          <div className="sec-section__head">
            <span className="sec-num num" aria-hidden="true">
              {section.num}
            </span>
            <h2 className="sec-section__title" id={`sec-${section.num}`}>
              {section.title}
            </h2>
          </div>
          <p className="sec-section__intro">{section.intro}</p>

          {section.rows && (
            <ul className="sec-rows">
              {section.rows.map((row) => (
                <li className="sec-row" key={row.k}>
                  <div className="sec-row__body">
                    <h3 className="sec-row__k">{row.k}</h3>
                    <p className="sec-row__v">{row.v}</p>
                  </div>
                  <code className="sec-row__where" dir="ltr">
                    {row.where}
                  </code>
                </li>
              ))}
            </ul>
          )}

          {section.table && (
            <div className="sec-table-wrap">
              <table className="sec-table">
                <thead>
                  <tr>
                    {section.table.head.map((head) => (
                      <th key={head} scope="col">
                        {head}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {section.table.rows.map(([what, limit]) => (
                    <tr key={what}>
                      <th scope="row">{what}</th>
                      <td>{limit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {section.note && <p className="sec-section__note">{section.note}</p>}
        </section>
      ))}

      <section className="sec-block" aria-labelledby="sec-verify">
        <h2 className="sec-block__title" id="sec-verify">
          {c.verify.title}
        </h2>
        <p className="sec-block__intro">{c.verify.intro}</p>
        <div className="sec-code" dir="ltr">
          {c.verify.lines.map((line, index) => (
            <div className="sec-code__line" dir="auto" key={index}>
              {line || '\u00a0'}
            </div>
          ))}
        </div>
        <p className="sec-block__note">{c.verify.tests}</p>
      </section>

      <section className="sec-block sec-block--known" aria-labelledby="sec-known">
        <h2 className="sec-block__title" id="sec-known">
          {c.known.title}
        </h2>
        <p className="sec-block__intro">{c.known.intro}</p>
        <ul className="sec-known__list">
          {c.known.rows.map((row) => (
            <li className="sec-known__item" key={row.k}>
              <h3 className="sec-known__k">{row.k}</h3>
              <p className="sec-known__v">{row.v}</p>
            </li>
          ))}
        </ul>
      </section>

      <p className="sec-foot">
        {c.foot}{' '}
        <Link to="/terms">{lang === 'en' ? 'Terms' : 'شروط الاستخدام'}</Link>
        {' · '}
        <Link to="/privacy">{lang === 'en' ? 'Privacy' : 'سياسة الخصوصية'}</Link>
      </p>
    </AppShell>
  );
}
