import Sidebar from './Sidebar';
import Topbar from './Topbar';

export default function AppShell({ title, crumb, children }) {
  return (
    <div className="shell">
      <Sidebar />
      <div className="main">
        <Topbar title={title} crumb={crumb} />
        <main className="page">{children}</main>
      </div>
    </div>
  );
}
