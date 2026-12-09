import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { deleteAccount } from '../lib/endpoints.js';
import { IconAlert } from './Icons';
import { useT } from '../i18n/index.js';

/**
 * حذف الحساب — من جوه الملف الشخصي.
 *
 * الحذف نهائي: بيتشال البروفايل وكل التسليمات وعضوية الفرق. عشان كده بيطلب
 * كلمة المرور وكتابة DELETE، ومش بيبعت الطلب غير لما الاتنين يبقوا مظبوطين.
 */
export default function DeleteAccount() {
  const t = useT();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const canSubmit = password.length > 0 && confirm.trim() === 'DELETE' && !busy;

  async function onSubmit(event) {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError('');
    try {
      await deleteAccount({ password, confirm: 'DELETE' });
      setDone(true);
      setTimeout(() => navigate('/', { replace: true }), 1200);
    } catch (err) {
      setError(err?.message || t('مش عارفين نحذف الحساب دلوقتي. جرّب تاني.'));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="card">
        <div className="card__head">
          <div className="card__title">{t('الحساب اتحذف')}</div>
        </div>
        <div className="card__body">
          <p style={{ margin: 0, color: 'var(--muted)' }}>
            {t('كل بياناتك اتشالت. هنرجعك للصفحة الرئيسية.')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card__head">
        <div>
          <div className="card__title">{t('حذف الحساب')}</div>
          <div className="card__hint">
            {t('بيشيل حسابك وكل تسليماتك وعضويتك في الفرق. الخطوة دي نهائية ومش ممكن ترجع.')}
          </div>
        </div>
      </div>
      <div className="card__body">
        <form onSubmit={onSubmit} className="delete-account">
          <div className="delete-account__warn">
            <IconAlert width={16} height={16} />
            <span>{t('لو عندك فريق كمدرب، لازم تحذفه أو تنقل ملكيته الأول قبل حذف الحساب.')}</span>
          </div>
          <label className="delete-account__field">
            <span>{t('كلمة المرور')}</span>
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'delete-account-error' : undefined}
            />
          </label>
          <label className="delete-account__field">
            <span>{t('اكتب DELETE للتأكيد')}</span>
            <input
              className="input"
              type="text"
              dir="ltr"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'delete-account-error' : undefined}
            />
          </label>
          {error ? (
            <p className="delete-account__error" role="alert" id="delete-account-error">
              {t(error)}
            </p>
          ) : null}
          <button className="btn btn--danger btn--sm" type="submit" disabled={!canSubmit}>
            {busy ? t('بيتحذف…') : t('احذف الحساب نهائيًا')}
          </button>
        </form>
      </div>
    </div>
  );
}
