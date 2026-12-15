import { useEffect, useState } from 'react';
import { isOnline, watchConnectivity } from '../lib/pwa.js';
import { useT } from '../i18n/index.js';

/**
 * شريط بيظهر أول ما النت يقطع: بيقول للمستخدم إيه اللي لسه شغال (الصفحات
 * والمسائل اللي فتحها قبل كده) وإيه اللي محتاج شبكة (التسليم).
 *
 * بيتسجل على `online`/`offline` بتوع المتصفح، وبيبدأ من الحالة الحقيقية
 * مش من افتراض إنه أونلاين.
 */
export default function OfflineBanner() {
  const t = useT();
  const [online, setOnline] = useState(() => isOnline());

  useEffect(() => watchConnectivity({ onChange: setOnline }), []);

  if (online) return null;

  return (
    <div className="offline-bar" role="status" aria-live="polite">
      <span className="offline-bar__dot" aria-hidden="true" />
      <span>
        {t(
          'أنت أوفلاين دلوقتي — الصفحات والمسائل اللي فتحتها قبل كده بتشتغل من الكاش، والتسليم محتاج نت.',
        )}
      </span>
    </div>
  );
}
