import { Link } from 'react-router-dom';
import { IconArrow } from './Icons';
import { useT } from '../i18n/index.js';

/**
 * حالة «مش موجودة» واضحة بدل ما الصفحة تعرض محتوى غلط أو تفضل فاضية.
 */
export default function NotFound({
  code = '404',
  title,
  message,
  backTo = '/problems',
  backLabel,
}) {
  const t = useT();
  return (
    <div className="card notfound" role="status">
      <div className="notfound__code num">{code}</div>
      <h2 className="notfound__title">{title ? t(title) : t('الصفحة مش موجودة')}</h2>
      {message && <p className="notfound__text" dir="auto">{t(message)}</p>}
      <Link to={backTo} className="btn btn--primary btn--sm">
        <IconArrow width={14} height={14} />
        {backLabel ? t(backLabel) : t('رجوع لبنك المسائل')}
      </Link>
    </div>
  );
}
