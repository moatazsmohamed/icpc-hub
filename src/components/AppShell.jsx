import Sidebar from './Sidebar';
import Topbar from './Topbar';
import { useT } from '../i18n/index.js';

export default function AppShell({ title, crumb, children }) {
  const t = useT();

  return (
    <div className="shell">
      {/* أول حاجة في التاب أوردر: كيبورد المستخدم بيوصل للمحتوى من غير ما
          يعدّي على السايدبار والتاب بار كلهم. */}
      <a className="skip-link" href="#main-content">
        {t('تخطي للمحتوى')}
      </a>
      <Sidebar />
      <div className="main">
        <Topbar title={title} crumb={crumb} />
        <main className="page" id="main-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
