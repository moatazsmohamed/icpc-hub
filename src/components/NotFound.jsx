import { Link } from 'react-router-dom';
import { IconArrow } from './Icons';

/**
 * حالة «مش موجودة» واضحة بدل ما الصفحة تعرض محتوى غلط أو تفضل فاضية.
 */
export default function NotFound({
  code = '404',
  title = 'الصفحة مش موجودة',
  message,
  backTo = '/problems',
  backLabel = 'رجوع لبنك المسائل',
}) {
  return (
    <div className="card notfound" role="status">
      <div className="notfound__code num">{code}</div>
      <h2 className="notfound__title">{title}</h2>
      {message && <p className="notfound__text">{message}</p>}
      <Link to={backTo} className="btn btn--primary btn--sm">
        <IconArrow width={14} height={14} />
        {backLabel}
      </Link>
    </div>
  );
}
