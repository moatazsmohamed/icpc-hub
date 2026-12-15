import { useEffect, useState } from 'react';
import { getStudyResources } from '../lib/endpoints.js';
import { useT } from '../i18n/index.js';
import { IconSpark } from './Icons';

/**
 * كارت «مصادر مذاكرة للموضوع» في صفحة المسألة.
 *
 * البحث بموضوع المسألة (DP، Graphs…) مش بعنوانها — عشان ما يطلّعش حلول أو
 * editorials ويكسر فكرة التلميحات المتدرجة. السيرفر بيستدعي SerpApi وبيخزّن
 * النتيجة في كاش (وكمان بيتحقق من اللينكات بمتصفح حقيقي لو Browserless متظبط)،
 * والواجهة هنا بتختفي بهدوء لو المفتاح مش متظبط أو الكوتة خلصت: طالب بيتدرّب
 * مش محتاج يشوف رسالة خطأ عن بحث خارجي.
 *
 * بنجيب العربي والإنجليزي مع بعض: الطالب بيدرس عربي والمسابقة إنجليزي.
 */
const LANGS = [
  { lang: 'ar', label: 'مصادر عربية' },
  { lang: 'en', label: 'مصادر إنجليزية' },
];

export default function StudyResources({ topic }) {
  const t = useT();
  const [groups, setGroups] = useState(null);

  useEffect(() => {
    if (!topic) return undefined;
    let alive = true;
    Promise.all(
      LANGS.map((entry) =>
        getStudyResources(topic, entry.lang)
          .then((data) => (data?.available && Array.isArray(data.items) ? { ...entry, items: data.items } : null))
          .catch(() => null),
      ),
    ).then((results) => {
      if (!alive) return;
      setGroups(results.filter((group) => group && group.items.length > 0));
    });
    return () => {
      alive = false;
    };
  }, [topic]);

  if (!groups || groups.length === 0) return null;

  return (
    <div className="card">
      <div className="card__head">
        <IconSpark width={16} height={16} style={{ color: 'var(--accent)' }} />
        <div>
          <div className="card__title">{t('مصادر مذاكرة للموضوع')}</div>
          <div className="card__hint">{t('شروحات ومراجع عن {topic} — مش حلول للمسألة.', { topic })}</div>
        </div>
      </div>
      <div className="card__body">
        {groups.map((group) => (
          <div key={group.lang} className="resources__group">
            <div className="resources__group-title">{t(group.label)}</div>
            <ul className="resources">
              {group.items.map((item) => (
                <li key={item.link} className="resources__item">
                  <a
                    className="resources__link"
                    href={item.link}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    dir={group.lang === 'ar' ? 'rtl' : 'auto'}
                  >
                    {item.title}
                  </a>
                  <span className="resources__source">{item.source}</span>
                  {item.snippet ? <p className="resources__snippet">{item.snippet}</p> : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
