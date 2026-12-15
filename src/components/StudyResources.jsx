import { useEffect, useState } from 'react';
import { getStudyResources } from '../lib/endpoints.js';
import { useT } from '../i18n/index.js';
import { IconSpark } from './Icons';

/**
 * كارت «مصادر مذاكرة للموضوع» في صفحة المسألة.
 *
 * البحث بموضوع المسألة (DP، Graphs…) مش بعنوانها — عشان ما يطلّعش حلول أو
 * editorials ويكسر فكرة التلميحات المتدرجة. السيرفر بيستدعي SerpApi وبيخزّن
 * النتيجة في كاش، والواجهة هنا بتختفي بهدوء لو المفتاح مش متظبط أو الكوتة
 * خلصت: طالب بيتدرّب مش محتاج يشوف رسالة خطأ عن بحث خارجي.
 */
export default function StudyResources({ topic }) {
  const t = useT();
  const [items, setItems] = useState(null);

  useEffect(() => {
    if (!topic) return undefined;
    let alive = true;
    getStudyResources(topic)
      .then((data) => {
        if (!alive) return;
        setItems(data?.available && Array.isArray(data.items) ? data.items : []);
      })
      .catch(() => {
        if (alive) setItems([]);
      });
    return () => {
      alive = false;
    };
  }, [topic]);

  if (!items || items.length === 0) return null;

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
        <ul className="resources">
          {items.map((item) => (
            <li key={item.link} className="resources__item">
              <a className="resources__link" href={item.link} target="_blank" rel="noopener noreferrer nofollow">
                {item.title}
              </a>
              <span className="resources__source">{item.source}</span>
              {item.snippet ? <p className="resources__snippet">{item.snippet}</p> : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
