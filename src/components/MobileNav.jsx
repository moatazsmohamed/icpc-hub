import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { isNavActive, navLinksFor } from '../lib/nav.js';
import { useCoachPending } from '../lib/coachPending.js';
import { currentUser, clearSession, initialsOf } from '../lib/session.js';
import { roleLabel } from '../lib/roles.js';
import { logout } from '../lib/endpoints.js';
import { NAV_ICONS } from './navIcons.js';
import { IconClose, IconUser, IconLogout } from './Icons';
import { useT } from '../i18n/index.js';
import ThemeSwitch from './ThemeSwitch';
import LanguageSwitch from './LanguageSwitch';

/**
 * قائمة التنقّل على الموبايل (تحت 900px): نفس روابط السايدبار في درج.
 *
 * بتقفل بالضغط برّه، وبـ Escape، وباختيار أي رابط، ولو الشاشة كبرت لسطح مكتب.
 * التركيز بيتنقل جوه الدرج (مع حبس Tab جواه) ويرجع لزر القائمة لما يتقفل،
 * والـ aria-expanded على الزر بيقول حالته.
 */
export default function MobileNav({ open, onClose, triggerRef }) {
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const t = useT();
  const coachPending = useCoachPending(Boolean(currentUser()?.role));
  // الجلسة الحقيقية: لو فيه مستخدم، الدرج بيوري البروفايل والخروج بس،
  // ومن غير مفاتيح العرض (اللغة والثيم موجودين في الهيدر أصلًا).
  const session = currentUser();

  const signOut = async () => {
    try {
      await logout();
    } catch {
      // حتى لو الخروج من السيرفر فشل، بنقفل الجلسة المحلية
    }
    clearSession();
    onCloseRef.current();
    navigate('/login');
  };

  // أي تنقّل بيقفل القائمة (لو التنقّل جاي من رابط جوه الدرج أو من مكان تاني)
  useEffect(() => {
    if (open) onCloseRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const panel = panelRef.current;
    if (!panel) return undefined;

    const focusables = () => [...panel.querySelectorAll('a[href], button:not([disabled])')];
    focusables()[0]?.focus();

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const list = focusables();
      if (list.length === 0) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = previousOverflow;
      triggerRef?.current?.focus();
    };
  }, [open, triggerRef]);

  // لو الشاشة كبرت لسطح مكتب والقائمة لسه مفتوحة
  useEffect(() => {
    if (!open) return undefined;
    const mq = window.matchMedia('(min-width: 901px)');
    const onChange = () => {
      if (mq.matches) onCloseRef.current();
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="mnav"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current();
      }}
    >
      <div
        className="mnav__panel"
        id="mobile-nav"
        role="dialog"
        aria-modal="true"
        aria-label={t('قائمة التنقل')}
        ref={panelRef}
      >
        <div className="mnav__head">
          <span className="mnav__title">{t('التنقّل')}</span>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => onCloseRef.current()}
            aria-label={t('إغلاق القائمة')}
          >
            <IconClose width={18} height={18} />
          </button>
        </div>

        <nav className="mnav__links" aria-label={t('روابط المنصة')}>
          {navLinksFor(currentUser()?.role, { coachPending }).map(({ to, label, icon, badge, live }) => {
            const Icon = NAV_ICONS[icon];
            return (
              <NavLink
                key={to}
                to={to}
                className={`nav-item ${isNavActive(to, pathname) ? 'nav-item--active' : ''}`}
                onClick={() => onCloseRef.current()}
              >
                <span className="nav-item__icon">
                  <Icon />
                </span>
                <span>{t(label)}</span>
                {badge && <span className="nav-item__badge num">{badge}</span>}
                {live && (
                  <span className="nav-item__badge" style={{ color: 'var(--accent)' }}>
                    <span className="dot dot--live" />
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="mnav__bottom">
          {!session && (
            <div className="mnav__prefs">
              <span className="mnav__title">{t('العرض')}</span>
              <div className="mnav__prefs-row">
                <ThemeSwitch />
                <LanguageSwitch />
              </div>
            </div>
          )}

          <div className="mnav__foot">
            {session ? (
              <>
                <div className="user-chip">
                  <span className="avatar">{initialsOf(session.name || session.handle)}</span>
                  <div>
                    <div className="user-chip__name">{session.name || session.handle}</div>
                    <div className="user-chip__role">{t(roleLabel(session.role))}</div>
                  </div>
                </div>
                <button type="button" className="nav-item" onClick={signOut}>
                  <span className="nav-item__icon">
                    <IconLogout />
                  </span>
                  <span>{t('تسجيل الخروج')}</span>
                </button>
              </>
            ) : (
              <NavLink to="/login" className="nav-item" onClick={() => onCloseRef.current()}>
                <span className="nav-item__icon">
                  <IconUser />
                </span>
                <span>{t('تسجيل الدخول')}</span>
              </NavLink>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
