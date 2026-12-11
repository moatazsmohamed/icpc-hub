import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatClock, readPracticeSession, remainingSeconds } from '../lib/practice.js';
import { IconClock } from './Icons';
import { useT } from '../i18n/index.js';
import '../styles/practice.css';

/**
 * شريط صغير فوق صفحة المسألة بيقول للطالب إن فيه محاكاة شغالة والوقت المتبقي
 * فيها، عشان ما ينساش إنه جوه جولة وهو بيحل. بيقرا من التخزين المحلي بس.
 */
export default function PracticeTicker() {
  const t = useT();
  const [session, setSession] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setSession(readPracticeSession(typeof window === 'undefined' ? null : window.localStorage));
  }, []);

  useEffect(() => {
    if (!session || session.finishedAt) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [session]);

  if (!session || session.finishedAt) return null;
  const left = remainingSeconds(session, now);
  if (left <= 0) return null;

  return (
    <div className={'pr-ticker' + (left < 300 ? ' is-low' : '')} role="status">
      <IconClock width={15} height={15} />
      <span>{t('{time} متبقي في المحاكاة', { time: formatClock(left) })}</span>
      <Link to="/practice">{t('ارجع للمحاكاة')}</Link>
    </div>
  );
}
