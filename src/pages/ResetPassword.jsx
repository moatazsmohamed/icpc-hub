import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Brand from '../components/Brand';
import { IconCheck } from '../components/Icons';
import { login, resetPassword } from '../lib/endpoints.js';
import { landingPathFor } from '../lib/roles.js';
import { useT } from '../i18n/index.js';

/** توكنات الاستعادة بتيجي في هاش الرابط من Supabase Auth (مفيش توكن خاص بينا). */
function readRecoveryTokens() {
  if (typeof window === 'undefined') return { accessToken: '', refreshToken: '' };
  const hash = String(window.location.hash || '').replace(/^#/, '');
  const params = new URLSearchParams(hash);
  return {
    accessToken: params.get('access_token') ?? '',
    refreshToken: params.get('refresh_token') ?? '',
  };
}

export default function ResetPassword() {
  const t = useT();
  const navigate = useNavigate();
  const tokens = useMemo(readRecoveryTokens, []);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);

  const hasTokens = Boolean(tokens.accessToken && tokens.refreshToken);

  // نفس قواعد الباسورد في التسجيل: 10 حروف على الأقل ومن غير مسافات.
  const passwordError = useMemo(() => {
    if (!password) return null;
    if (password.length < 10) return 'الباسورد 10 حروف على الأقل';
    if (/\s/.test(password)) return 'الباسورد مينفعش فيه مسافات';
    return null;
  }, [password]);

  useEffect(() => {
    if (done) {
      // بعد التغيير بنشيل التوكنات من الرابط عشان ما تفضلش في الهيستوري.
      window.history.replaceState(null, '', '/reset-password');
    }
  }, [done]);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (passwordError) {
      setError(passwordError);
      return;
    }
    if (password !== confirm) {
      setError('كلمتين المرور مش زي بعض');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await resetPassword({
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
        password,
      });
      setDone(true);
      // بنسجل دخول بنفس كلمة المرور الجديدة عشان يكمل من غير خطوة زيادة.
      try {
        const session = await login({ email: result.email, password });
        navigate(landingPathFor(session.user?.role), { replace: true });
      } catch {
        // لو الدخول التلقائي فشل، الصفحة بتوري رسالة نجاح ورابط لتسجيل الدخول.
      }
    } catch (err) {
      setError(err?.message || t('مش قادرين نغيّر كلمة المرور دلوقتي. جرّب تاني.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <section className="auth__brand">
        <div className="auth__wordmark">
          <Brand variant="stacked" />
          <div className="auth__tagline">{t('منصة تدريب وإدارة مسابقات ICPC')}</div>
        </div>
        <h1 className="auth__headline">
          {t('كلمة مرور جديدة')} <em>{t('واحدة')}</em>{' '}
          {t('وبترجع تكمل من المكان اللي وقفت عنده.')}
        </h1>
      </section>

      <section className="auth__panel">
        <div className="auth-mobile-brand">
          <Brand variant="lockup" />
        </div>
        <form className="auth-card" onSubmit={submit}>
          <div>
            <h2 className="auth-card__title">{t('حدد كلمة مرور جديدة')}</h2>
            <p className="auth-card__sub">{t('10 حروف على الأقل، ومن غير مسافات.')}</p>
          </div>

          {!hasTokens && (
            <div className="auth-note" role="alert">
              <span style={{ color: 'var(--hard)' }}>●</span>
              <span>
                {t('الرابط ده مش صالح أو انتهت صلاحيته. اطلب رابط جديد من صفحة نسيت كلمة المرور.')}
              </span>
            </div>
          )}

          <label className="field">
            <span className="field__label">{t('كلمة المرور الجديدة')}</span>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="new-password"
              minLength={10}
              required
              disabled={!hasTokens || done}
            />
          </label>

          <label className="field">
            <span className="field__label">{t('تأكيد كلمة المرور')}</span>
            <input
              className="input"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="••••••••"
              autoComplete="new-password"
              minLength={10}
              required
              disabled={!hasTokens || done}
            />
          </label>

          {done && (
            <div className="auth-note" role="status">
              <span style={{ color: 'var(--accent)' }}>●</span>
              <span>{t('تم تغيير كلمة المرور. تقدر تدخل بيها من دلوقتي.')}</span>
            </div>
          )}

          {error && (
            <div className="auth-note" role="alert">
              <span style={{ color: 'var(--hard)' }}>●</span>
              <span>{t(error)}</span>
            </div>
          )}

          <button className="btn btn--primary btn--block" type="submit" disabled={busy || !hasTokens || done}>
            {busy ? t('لحظة…') : t('غيّر كلمة المرور')}
            <IconCheck width={16} height={16} />
          </button>

          <div className="auth-row">
            <Link to="/login" className="auth-row__link">
              {t('رجوع لتسجيل الدخول')}
            </Link>
          </div>
        </form>
      </section>
    </div>
  );
}
