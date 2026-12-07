import { Link } from 'react-router-dom';
import DifficultyBadge from './DifficultyBadge';
import { IconCheck } from './Icons';

export default function ProblemCard({ problem }) {
  const rate = problem.solveRate;
  const fillClass = rate < 40 ? 'bar__fill bar__fill--hard' : rate < 70 ? 'bar__fill bar__fill--medium' : 'bar__fill';

  return (
    <Link to={`/problem/${problem.slug || problem.id}`} className="problem-card">
      <div className="problem-card__top">
        <span className="problem-card__code">{problem.code}</span>
        <DifficultyBadge level={problem.difficulty} />
        {problem.solved && (
          <span className="problem-card__solved">
            <IconCheck width={13} height={13} />
            اتحلت
          </span>
        )}
      </div>

      <div className="problem-card__title">{problem.title}</div>

      <div className="problem-card__tags">
        {problem.tags.map((t) => (
          <span key={t} className="tag">
            {t}
          </span>
        ))}
      </div>

      <div className="problem-card__foot">
        <div className="problem-card__foot-row">
          <span>نسبة الحل</span>
          <span className="problem-card__rate">{rate}%</span>
        </div>
        <div className="bar">
          <div className={fillClass} style={{ width: `${rate}%` }} />
        </div>
        <div className="problem-card__foot-row">
          <span>{problem.source}</span>
          <span className="num">{problem.attempts.toLocaleString('en-US')} محاولة</span>
        </div>
      </div>
    </Link>
  );
}
