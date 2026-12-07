import { difficultyAr } from '../data/mock';

export default function DifficultyBadge({ level, size }) {
  const cls =
    level === 'Easy' ? 'badge--easy' : level === 'Medium' ? 'badge--medium' : 'badge--hard';
  return (
    <span className={`badge ${cls}`} style={size ? { height: size } : undefined}>
      {difficultyAr[level] || level}
    </span>
  );
}
