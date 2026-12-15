import { Link } from 'react-router-dom';
import DifficultyBadge from './DifficultyBadge';
import { IconCheck } from './Icons';
import { useT } from '../i18n/index.js';

export default function ProblemCard({ problem }) {
  const t = useT();
  const rate = problem.solveRate;
  const fillClass = rate < 40 ? 'bar__fill bar__fill--hard' : rate < 70 ? 'bar__fill bar__fill--medium' : 'bar__fill';

  return (
    <Link to={`/problem/${problem.slug || problem.id}`} className="problem-card">
      <div className="problem-card__top">
        <span className="problem-card__code">{problem.code}</span>
        <DifficultyBadge level={problem.difficulty} />
        {problem.sealed && (
          <span className="problem-card__sealed" title={t('مقفولة لحد بداية المسابقة')}>
            {t('مقفولة')}
          </span>
        )}
        {problem.solved && (
          <span className="problem-card__solved">
            <IconCheck width={13} height={13} />
            {t('اتحلت')}
          </span>
        )}
      </div>

      <div className="problem-card__title">{problem.title}</div>

      <div className="problem-card__tags">
        {problem.tags.map((tag) => (
          <span key={tag} className="tag">
            {tag}
          </span>
        ))}
      </div>

      <div className="problem-card__foot">
        <div className="problem-card__foot-row">
          <span>{t('نسبة الحل')}</span>
          <span className="problem-card__rate">{rate}%</span>
        </div>
        <div className="bar">
          <div className={fillClass} style={{ width: `${rate}%` }} />
        </div>
        <div className="problem-card__foot-row">
          <span>{t(problem.source)}</span>
          <span className="num">{t('{n} محاولة', { n: problem.attempts.toLocaleString('en-US') })}</span>
        </div>
      </div>
    </Link>
  );
}
