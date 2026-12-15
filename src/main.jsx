import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { initMonitoring } from './lib/monitoring.js';
import { registerServiceWorker } from './lib/pwa.js';
import { prefetchPages } from './lib/prefetch.js';
import './styles/global.css';

// الرصد قبل أول رندر: أي خطأ من أول لحظة بيتسجّل. لو مفيش DSN بيرجع false
// والواجهة بتكمل عادي.
initMonitoring();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);

// الـ service worker بعد ما الصفحة تخلص تحميل، عشان مايزاحمش أول رسم:
// بيكاش هيكل التطبيق والمسائل اللي بتتفتح، فالمنصة تفضل مقروءة لو النت قطع
// في القاعة. في التطوير بيتسجّل صامت (pwa.js بيرجّع null) عشان الكاش مايكسرش
// التحديث السريع.
if (typeof window !== 'undefined') {
  const start = () => {
    registerServiceWorker();
    // تسخين حزم الصفحات في وقت الفراغ: الـ service worker بيكاش أي ملف بيتطلب،
    // فبعد أول زيارة أونلاين الصفحات الأساسية كلها بتشتغل أوفلاين.
    const warm = () => prefetchPages();
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(warm, { timeout: 6000 });
    else setTimeout(warm, 4000);
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}
