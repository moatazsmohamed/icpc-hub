import { Link, useParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import DifficultyBadge from '../components/DifficultyBadge';
import { IconTrophy, IconStar, IconCheck, IconTarget } from '../components/Icons';
import { publicUser } from '../lib/endpoints.js';
import { useResource } from '../lib/hooks.js';
import { profileNumbers } from '../lib/profileNumbers.js';
import { useT } from '../i18n/index.js';
import '../styles/leaderboard.css';

/**
 * البروفايل العام — /u/<handle>. بيشوفه أي حد بالرابط.
 *
 * مفيش فيه أي حاجة خاصة: الاسم، الجامعة، النقاط، المركز، عدد المسائل
 * المحلولة وتوزيعها على الصعوبات، وآخر المسائل اللي حلها.
 */

const initialsOf = (name) =>
  String(name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || '؟';

export default function PublicProfile() {
  const t = useT();
  const { handle } = useParams();
  const { data, loading, error } = useResource(() => publicUser(handle), { deps: [handle] });

  // رد 200 من غير `user` (جسم فاضي، نسخة API مختلفة، كاش قديم) كان بيوقّع
  // الصفحة كلها على شاشة «الصفحة وقعت» — لازم يتقال «مفيش طالب بالرابط ده».
  const user = data?.user ?? null;
  if (!user) {
    return (
      <AppShell title={t('ملف الطالب')} crumb="ملف الطالب">
        <div className="card empty">
          {loading ? t('جاري تحميل الملف…') : error ? t(error?.message) || t('مفيش طالب بالرابط ده') : t('مفيش طالب بالرابط ده')}
        </div>
      </AppShell>
    );
  }

  const { rank, total_ranked: totalRanked, solved, score, recent } = data;
  const numbers = profileNumbers(data);
  const { easy, medium, hard } = numbers;
  const bars = [
    { key: 'Easy', value: easy },
    { key: 'Medium', value: medium },
    { key: 'Hard', value: hard },
  ];
  const maxBar = numbers.max;

  return (
    <AppShell title={t('ملف الطالب')} crumb={user.name}>
      <div className="profile-head">
        <span className="avatar avatar--lg">{initialsOf(user.name)}</span>
        <div>
          <h1 className="profile-head__name">{user.name}</h1>
          <div className="profile-head__meta">
            {user.handle && (
              <span className="board-handle" dir="ltr">
                @{user.handle}
              </span>
            )}
            {user.university && (
              <>
                <span>·</span>
                <span>{t(user.university)}</span>
              </>
            )}
          </div>
        </div>
        <Link to="/leaderboard" className="board-link board-back">
          {t('الترتيب العام')}
        </Link>
      </div>

      <div className="board-stats">
        <div className="card board-stat">
          <IconTrophy width={18} height={18} />
          <span className="board-stat__value">{rank ? `#${rank}` : '—'}</span>
          <span className="board-stat__label">
            {t('المركز')}
            {totalRanked ? ` ${t('من')} ${totalRanked}` : ''}
          </span>
        </div>
        <div className="card board-stat">
          <IconStar width={18} height={18} />
          <span className="board-stat__value">{score}</span>
          <span className="board-stat__label">{t('نقطة')}</span>
        </div>
        <div className="card board-stat">
          <IconCheck width={18} height={18} />
          <span className="board-stat__value">{solved}</span>
          <span className="board-stat__label">{t('مسألة محلولة')}</span>
        </div>
        <div className="card board-stat">
          <IconTarget width={18} height={18} />
          <span className="board-stat__value">{hard}</span>
          <span className="board-stat__label">{t('مسائل صعبة')}</span>
        </div>
      </div>

      <div className="card board-card">
        <h2 className="board-section">{t('توزيع المسائل المحلولة')}</h2>
        <div className="board-bars">
          {bars.map((item) => (
            <div className="board-bar-row" key={item.key}>
              <DifficultyBadge level={item.key} />
              <div className="board-bar">
                <span style={{ width: `${Math.round((item.value / maxBar) * 100)}%` }} />
              </div>
              <span className="board-bar__value">{item.value}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card board-card">
        <h2 className="board-section">{t('آخر المسائل المحلولة')}</h2>
        {recent.length === 0 ? (
          <div className="board-empty">{t('لسه مفيش مسائل محلولة.')}</div>
        ) : (
          <ul className="board-recent">
            {recent.map((item) => (
              <li key={item.problem_id}>
                <Link to={`/problem/${encodeURIComponent(item.problem_id)}`} className="board-link">
                  {item.title}
                </Link>
                <DifficultyBadge level={item.difficulty} />
                <span className="board-recent__points">+{item.points ?? 0}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
