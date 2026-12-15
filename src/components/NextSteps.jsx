import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getGraphNext } from '../lib/endpoints.js';
import { useT, useLanguage } from '../i18n/index.js';
import DifficultyBadge from './DifficultyBadge';
import { IconBolt } from './Icons';

/**
 * «اللي حل المسألة دي جرّب بعدها» — من جراف المعرفة في السيرفر.
 *
 * الترتيب مش تخمين: مسائل نفس الموضوع، والأقرب صعوبةً، ومرتّبة بعدد اللي حلوا
 * المسألتين مع بعض. لو الجراف مش جاهز (أو المسألة مش منشورة) الكارت بيختفي
 * بهدوء — صفحة المسألة لازم تشتغل عادي في كل الأحوال.
 */
export default function NextSteps({ slug }) {
  const t = useT();
  const lang = useLanguage();
  const [data, setData] = useState(null);
  // في وضع الإنجليزي بنعرض العنوان الإنجليزي لو موجود — قبل كده كان عربي دايماً.
  const titleOf = (item) => (lang === 'en' ? item.title_en || item.title : item.title);

  useEffect(() => {
    if (!slug) return undefined;
    let alive = true;
    getGraphNext(slug)
      .then((payload) => {
        if (alive) setData(payload);
      })
      .catch(() => {
        if (alive) setData(null);
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  const next = data?.next ?? [];
  const prerequisites = data?.prerequisites ?? [];
  if (next.length === 0 && prerequisites.length === 0) return null;

  return (
    <div className="card">
      <div className="card__head">
        <IconBolt width={16} height={16} style={{ color: 'var(--accent)' }} />
        <div>
          <div className="card__title">{t('اللي بعدها')}</div>
          <div className="card__hint">{t('مبني على مسائل حلها ناس حلوا المسألة دي — من جراف المعرفة')}</div>
        </div>
      </div>
      <div className="card__body">
        {prerequisites.length > 0 && (
          <div className="next-steps__group">
            <div className="next-steps__label">{t('قبلها — أساسيات نفس الموضوع')}</div>
            <ul className="next-steps__list">
              {prerequisites.map((item) => (
                <li key={item.id}>
                  <Link to={`/problem/${item.slug}`} className="next-steps__link">
                    {titleOf(item)}
                  </Link>
                  <DifficultyBadge level={item.difficulty} />
                </li>
              ))}
            </ul>
          </div>
        )}
        {next.length > 0 && (
          <div className="next-steps__group">
            <div className="next-steps__label">{t('جرّب بعدها')}</div>
            <ul className="next-steps__list">
              {next.map((item) => (
                <li key={item.id}>
                  <Link to={`/problem/${item.slug}`} className="next-steps__link">
                    {titleOf(item)}
                  </Link>
                  <DifficultyBadge level={item.difficulty} />
                  {item.together > 0 && (
                    <span className="next-steps__meta">{t('{n} حلّوها معاها', { n: item.together })}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
