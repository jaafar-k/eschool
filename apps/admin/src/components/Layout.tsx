import { NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth';
import { useBranding } from '../branding';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeSwitcher } from './ThemeSwitcher';

export function Layout() {
  const { user, logout } = useAuth();
  const { school, primary } = useBranding();
  const { t } = useTranslation();

  const links = [
    { to: '/', label: t('nav.dashboard'), end: true },
    { to: '/users', label: t('nav.users') },
    { to: '/classes', label: t('nav.classes') },
    { to: '/attendance', label: t('nav.attendance') },
    { to: '/announcements', label: t('nav.announcements') },
    { to: '/grades', label: t('nav.grades') },
    { to: '/semesters', label: t('nav.semesters') },
    { to: '/homework', label: t('nav.homework') },
    { to: '/branding', label: t('nav.branding') },
  ];

  return (
    <div className="min-h-screen flex bg-[var(--page-bg)] text-[var(--page-fg)]">
      <aside
        className="w-56 text-slate-100 flex flex-col shrink-0"
        style={{ backgroundColor: primary }}
      >
        <div className="px-5 py-6 border-b border-white/15">
          <div className="flex items-center gap-2">
            {school?.logoUrl ? (
              <img
                src={school.logoUrl}
                alt=""
                className="h-8 w-8 rounded object-cover bg-white/20"
              />
            ) : null}
            <div className="text-lg font-semibold tracking-tight truncate">
              {school?.name || 'eSchool'}
            </div>
          </div>
          <div className="text-xs text-white/70 mt-1">{t('nav.adminPanel')}</div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) =>
                `block rounded-md px-3 py-2 text-sm ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'text-white/80 hover:bg-white/10'
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-white/15 text-sm space-y-3">
          <div className="flex flex-wrap gap-2">
            <LanguageSwitcher className="text-white [&_select]:bg-white/10 [&_select]:border-white/30 [&_select]:text-white [&_select]:dark:bg-white/10 [&_select]:dark:border-white/30 [&_select]:dark:text-white" />
            <ThemeSwitcher className="text-white [&_select]:bg-white/10 [&_select]:border-white/30 [&_select]:text-white [&_select]:dark:bg-white/10 [&_select]:dark:border-white/30 [&_select]:dark:text-white" />
          </div>
          <div className="text-white/90 truncate">
            {user?.firstName} {user?.lastName}
          </div>
          <button
            type="button"
            onClick={logout}
            className="text-xs text-white/70 hover:text-white"
          >
            {t('nav.signOut')}
          </button>
        </div>
      </aside>
      <main className="flex-1 p-8 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
