import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { IconBolt, IconClock, IconCode, IconTrophy, IconUser } from '../components/Icons';
import { cancelDuel, forfeitDuel, getDuel, joinDuel } from '../lib/endpoints.js';
import { verdictKey } from '../lib/adapters.js';
import { getSession } from '../lib/session.js';
import { useResource } from '../lib/hooks.js';
import { duelVerdict, formatClock, orderedPlayers, playerStateKey, progressPct } from '../lib/duel.js';
import { useT } from '../i18n/index.js';
import '../styles/duel.css';

/**
 * غرفة التحدي: اللوحة اللحظية.
 *
 * التحديث كل ثانيتين وبيوقف لوحده أول ما التحدي يخلص (status يبقى finished)،
 * فمفيش polling مستمر على صفحات ميتة. التايمر نفسه بيتحسب محليًا من آخر
 * `remaining_ms` جاي من السيرفر — يعني مفيش انزياح بين ساعة المتصفح والسيرفر.
 *
 * كل الأزرار بتروح للسيرفر؛ الصفحة بتعرض بس. الفايز جاي جاهز من الرد.
 */

const STATUS_LABEL = {
  waiting: 'مستني خصم',
  active: 'شغال دلوقتي',
  finished: 'خلص',
  cancelled: 'اتلغى',
  expired: 'انتهت مدة الدعوة',
};

const STATUS_TONE = {
  waiting: 'badge--warn',
  active: 'badge--live',
  finished: 'badge--muted',
  cancelled: 'badge--muted',
  expired: 'badge--muted',
};

function PlayerCard({ player, duel, t }) {
  if (!player) {
    return (
      <div className="duel-player duel-player--empty">
        <span className="duel-player__name muted">{t('مستني خصم')}</span>
        <span className="duel-player__state muted">{t('التحدي هيفتح أول ما حد يدخل')}</span>
      </div>
    );
  }

  const key = playerStateKey(player, duel);
  const state = key.includes('{time}')
    ? t(key, { time: formatClock(player.solved_ms) })
    : key.includes('{n}')
      ? t(key, { n: player.attempts })
      : t(key);

  return (
    <div className={`duel-player${player.is_winner ? ' duel-player--winner' : ''}`}>
      <div className="duel-player__head">
        <span className="avatar avatar--sm" aria-hidden="true">
          {(player.name || player.handle || '?').slice(0, 1)}
        </span>
        <div>
          <Link className="duel-player__name" to={player.handle ? `/u/${player.handle}` : '#'}>
            {player.name || player.handle}
          </Link>
          <span className="duel-player__handle muted">@{player.handle}</span>
        </div>
        {player.is_winner && (
          <span className="duel-player__crown" title={t('الفايز')}>
            <IconTrophy width={16} height={16} />
          </span>
        )}
      </div>

      <div className="duel-player__state">{state}</div>

      <div className="duel-player__meta">
        <span>
          {t('محاولات')}: <strong>{player.attempts}</strong>
        </span>
        {player.last_verdict && (
          <span className="muted">
            {t('آخر نتيجة')}: {t(verdictKey(player.last_verdict))}
          </span>
        )}
      </div>
    </div>
  );
}

export default function DuelRoom() {
  const { id } = useParams();
  const t = useT();
  const me = getSession()?.user ?? null;

  const [status, setStatus] = useState('loading');
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const data = await getDuel(id);
    setStatus(data?.duel?.status ?? 'unknown');
    return data;
  }, [id]);

  // poll بس والتحدي مستني أو شغال — مفيش نداءات على تحدٍّ خلص.
  // «مستني خصم» ممكن يفضل مفتوح ساعات من غير حد: كل ثانيتين = ٣٠ نداء في
  // الدقيقة لصفحة محدش بيبصّلها. ٥ ثواني كفاية عشان تشوف الخصم بيدخل.
  // «شغال» بيفضل ثانيتين لأن اللاعبين قاعدين بيتابعوا اللحظة.
  const pollMs = status === 'waiting' ? 5000 : status === 'active' ? 2000 : 0;
  const { data, loading, error, reload } = useResource(load, { deps: [id], pollMs });

  const duel = data?.duel ?? null;

  // تايمر محلي مربوط بآخر قياس من السيرفر
  const [anchor, setAnchor] = useState(null);
  useEffect(() => {
    if (duel?.status === 'active' && Number.isFinite(duel.remaining_ms)) {
      setAnchor(Date.now() + duel.remaining_ms);
    } else {
      setAnchor(null);
    }
  }, [duel?.status, duel?.remaining_ms, duel?.id]);

  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const remaining = anchor !== null ? Math.max(0, anchor - Date.now()) : (duel?.remaining_ms ?? 0);

  // التايمر خلص والرد لسه شغال: نسأل السيرفر مرة واحدة عشان يثبّت النتيجة
  const settled = useRef(false);
  useEffect(() => {
    settled.current = false;
  }, [id]);
  useEffect(() => {
    if (duel?.status !== 'active' || remaining > 0 || settled.current) return;
    settled.current = true;
    reload();
  }, [duel?.status, remaining, reload]);

  async function run(action) {
    setActionError(null);
    setBusy(true);
    try {
      await action();
      await reload();
    } catch (err) {
      setActionError(err?.message || t('الطلب ما نجحش. جرّب تاني.'));
    } finally {
      setBusy(false);
    }
  }

  if (!duel) {
    return (
      <AppShell title={t('التحدي المباشر')} crumb="التحدي المباشر">
        <div className="card empty">
          {loading ? (
            t('جاري تحميل التحدي…')
          ) : (
            <>
              <p style={{ margin: '0 0 12px', lineHeight: 1.8 }}>
                {t('التحدي ده مش موجود أو الرابط قديم.')}
              </p>
              <Link className="btn btn--primary btn--sm" to="/duel">
                {t('كل التحديات')}
              </Link>
            </>
          )}
        </div>
      </AppShell>
    );
  }

  const players = orderedPlayers(duel);
  const verdict = duelVerdict(duel, me?.id);
  const isPlayer = Boolean(duel.me?.side);
  const pct = progressPct(duel);
  const lowTime = duel.status === 'active' && remaining <= 60000;

  return (
    <AppShell title={t('التحدي المباشر')} crumb="التحدي المباشر">
      <div className="duel-head">
        <div>
          <div className="row" style={{ gap: 8, marginBottom: 6 }}>
            <span className={`badge ${STATUS_TONE[duel.status] ?? 'badge--muted'}`}>
              {t(STATUS_LABEL[duel.status] ?? 'غير معروف')}
            </span>
            <span className="muted">{t('{n} دقيقة', { n: Math.round((duel.duration_seconds ?? 0) / 60) })}</span>
          </div>
          <h1 className="duel-title">
            <IconBolt width={22} height={22} /> {duel.problem?.title || t('مسألة')}
          </h1>
          <p className="duel-sub">
            {duel.status === 'waiting'
              ? t('التحدي مستني خصم. اول ما حد يدخل، التايمر بيبدأ للاتنين في نفس اللحظة.')
              : duel.status === 'active'
                ? t('أول حل صحيح قبل ما الوقت يخلص بيكسب.')
                : duel.status === 'finished'
                  ? t('التحدي خلص. النتيجة محسوبة من التسليمات على السيرفر.')
                  : t('التحدي مش شغال.')}
          </p>
        </div>

        {(duel.status === 'waiting' || duel.status === 'active') && (
          <div className="duel-timer" aria-live="off">
            <span className="duel-timer__label">
              {duel.status === 'waiting' ? t('المدة') : t('الوقت المتبقي')}
            </span>
            <strong className={`duel-timer__value${lowTime ? ' duel-timer__value--low' : ''}`}>
              <IconClock width={16} height={16} />{' '}
              {duel.status === 'waiting' ? formatClock((duel.duration_seconds ?? 0) * 1000) : formatClock(remaining)}
            </strong>
          </div>
        )}
      </div>

      <div className="duel-progress" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>

      {actionError && (
        <div className="alert alert--danger" role="alert">
          <span className="alert__text">{actionError}</span>
        </div>
      )}

      {verdict && (
        <div className={`duel-result duel-result--${verdict.kind}`} role="status">
          <strong>
            {verdict.kind === 'win'
              ? t('كسبت التحدي')
              : verdict.kind === 'loss'
                ? t('خسرت التحدي')
                : t('التحدي انتهى بالتعادل')}
          </strong>
          {verdict.kind !== 'draw' && verdict.winner && (
            <span className="muted">
              {t('الفايز')}: {verdict.winner.name || verdict.winner.handle}
            </span>
          )}
          {duel.finished_reason === 'forfeit' && <span className="muted">{t('النتيجة بالانسحاب')}</span>}
        </div>
      )}

      <div className="duel-players">
        {players.length > 0 ? (
          players.map((player) => <PlayerCard key={player.id} player={player} duel={duel} t={t} />)
        ) : (
          <PlayerCard player={null} duel={duel} t={t} />
        )}
        {players.length === 1 && <PlayerCard player={null} duel={duel} t={t} />}
      </div>

      <div className="duel-actions">
        {duel.can_join && (
          <button className="btn btn--primary" type="button" disabled={busy} onClick={() => run(() => joinDuel(duel.id))}>
            {t('ادخل التحدي')}
          </button>
        )}

        {isPlayer && duel.status === 'active' && duel.problem?.slug && (
          <Link className="btn btn--primary" to={`/problem/${duel.problem.slug}`}>
            <IconCode width={16} height={16} /> {t('افتح المسألة')}
          </Link>
        )}

        {duel.can_forfeit && (
          <button className="btn btn--ghost" type="button" disabled={busy} onClick={() => run(() => forfeitDuel(duel.id))}>
            {t('انسحب')}
          </button>
        )}

        {duel.can_cancel && (
          <button className="btn btn--ghost" type="button" disabled={busy} onClick={() => run(() => cancelDuel(duel.id))}>
            {t('الغي التحدي')}
          </button>
        )}

        <button className="btn btn--ghost btn--sm" type="button" onClick={() => reload()}>
          {t('حدّث')}
        </button>

        <Link className="btn btn--ghost btn--sm" to="/duel">
          {t('كل التحديات')}
        </Link>
      </div>

      {!isPlayer && duel.status === 'active' && (
        <p className="duel-foot muted">
          <IconUser width={14} height={14} /> {t('انت بتتفرج على التحدي. اللوحة بتتحدث لحظيًا.')}
        </p>
      )}

      {isPlayer && duel.status === 'active' && (
        <p className="duel-foot muted">
          {t('سلّم حلك من صفحة المسألة عادي — أول قبول جوه وقت التحدي بيكسب، ومفيش حاجة تتحسب من المتصفح.')}
        </p>
      )}

      {error && (
        <p className="duel-foot muted" role="status">
          {t('آخر تحديث ما نجحش، بنعيد المحاولة.')}
        </p>
      )}
    </AppShell>
  );
}
