import { difficultyAr } from '../lib/uiMaps.js';
import { useT } from '../i18n/index.js';

export default function DifficultyBadge({ level, size }) {
  const t = useT();
  const cls =
    level === 'Easy' ? 'badge--easy' : level === 'Medium' ? 'badge--medium' : 'badge--hard';
  return (
    <span className={`badge ${cls}`} style={size ? { height: size } : undefined}>
      {t(difficultyAr[level] || level)}
    </span>
  );
}
