import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { IconLock } from '../components/Icons';
import { useT } from '../i18n/index.js';

/**
 * صفحة 403 — بتظهر لأي حد مش أدمن بيحاول يفتح /admin.
 * مفيش أي بيانات بتتحمّل قبل الفحص، فالصفحة دي مش بتكشف حاجة.
 */
export default function Forbidden({ signedIn = true }) {
  const t = useT();
  return (
    <AppShell title={t('مش مسموح')} crumb="403">
      <div className="card forbidden">
        <div className="forbidden__icon">
          <IconLock width={22} height={22} />
        </div>
        <h1 className="forbidden__title">{t('الصفحة دي للأدمن بس')}</h1>
        <p className="forbidden__text">
          {signedIn
            ? t('حسابك مش عنده صلاحية لوحة الإدارة. لو محتاج الصلاحية، كلّم مسؤول المنصة.')
            : t('محتاج تسجيل دخول بحساب أدمن عشان تفتح الصفحة دي.')}
        </p>
        <div className="forbidden__actions">
          <Link className="btn btn--secondary" to="/problems">
            {t('رجوع لبنك المسائل')}
          </Link>
          {!signedIn && (
            <Link className="btn btn--primary" to="/login">
              {t('تسجيل الدخول')}
            </Link>
          )}
        </div>
      </div>
    </AppShell>
  );
}
