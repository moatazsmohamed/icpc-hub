import { useState } from 'react';
import { Link } from 'react-router-dom';
import Brand from '../components/Brand';
import { IconCheck } from '../components/Icons';
import { requestPasswordReset } from '../lib/endpoints.js';
import { useT } from '../i18n/index.js';

/**
 * نسيت كلمة المرور: بنبعت الإيميل للسيرفر، والسيرفر بيطلب من Supabase يبعت
 * رابط الاستعادة. الرد واحد سواء الإيميل عنده حساب أو لأ — الصفحة بتوري نفس
 * الرسالة المحايدة في الحالتين، ومفيش أي كشف.
 */
export default function ForgotPassword() {
  const t = useT();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch (err) {
      setError(err?.message || t('مش قادرين نبعت الطلب دلوقتي. جرّب تاني بعد شوية.'));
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
          {t('نسيت كلمة المرور؟')} <em>{t('هنرجّعك')}</em>{' '}
          {t('لحسابك في خطوتين: الإيميل، وبعدها كلمة مرور جديدة.')}
        </h1>
      </section>

      <section className="auth__panel">
        <div className="auth-mobile-brand">
          <Brand variant="lockup" />
        </div>
        <form className="auth-card" onSubmit={submit}>
          <div>
            <h2 className="auth-card__title">{t('استعادة كلمة المرور')}</h2>
            <p className="auth-card__sub">
              {t('اكتب بريدك اللي سجلت بيه، وهنبعتلك رابط لإعادة تعيين كلمة المرور.')}
            </p>
          </div>

          <label className="field">
            <span className="field__label">{t('البريد الإلكتروني')}</span>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@university.edu.eg"
              autoComplete="email"
              required
            />
          </label>

          {sent && (
            <div className="auth-note" role="status">
              <span style={{ color: 'var(--accent)' }}>●</span>
              <span>
                {t('لو الإيميل ده عليه حساب، هيوصلك رابط لإعادة تعيين كلمة المرور. افتح الرابط وحدد كلمة مرور جديدة.')}
              </span>
            </div>
          )}

          {error && (
            <div className="auth-note" role="alert">
              <span style={{ color: 'var(--hard)' }}>●</span>
              <span>{t(error)}</span>
            </div>
          )}

          <button className="btn btn--primary btn--block" type="submit" disabled={busy}>
            {busy ? t('لحظة…') : t('ابعت رابط الاستعادة')}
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
