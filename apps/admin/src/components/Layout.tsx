import { NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  Users,
  School,
  BookOpen,
  CalendarCheck,
  Megaphone,
  GraduationCap,
  CalendarRange,
  ClipboardList,
  CalendarClock,
  Palette,
  LogOut,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../auth';
import { useBranding } from '../branding';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeSwitcher } from './ThemeSwitcher';

const navIcons: Record<string, LucideIcon> = {
  '/': LayoutDashboard,
  '/users': Users,
  '/classes': School,
  '/courses': BookOpen,
  '/attendance': CalendarCheck,
  '/announcements': Megaphone,
  '/grades': GraduationCap,
  '/semesters': CalendarRange,
  '/homework': ClipboardList,
  '/schedule': CalendarClock,
  '/branding': Palette,
};

export function Layout() {
  const { user, logout } = useAuth();
  const { school } = useBranding();
  const { t } = useTranslation();

  const links = [
    { to: '/', label: t('nav.dashboard'), end: true },
    { to: '/users', label: t('nav.users') },
    { to: '/classes', label: t('nav.classes') },
    { to: '/courses', label: t('nav.courses') },
    { to: '/attendance', label: t('nav.attendance') },
    { to: '/announcements', label: t('nav.announcements') },
    { to: '/grades', label: t('nav.grades') },
    { to: '/semesters', label: t('nav.semesters') },
    { to: '/homework', label: t('nav.homework') },
    { to: '/schedule', label: t('nav.schedule') },
    { to: '/branding', label: t('nav.branding') },
  ];

  return (
    <div className="es-shell">
      <aside className="es-sidebar">
        <div className="es-sidebar-brand">
          <div className="es-sidebar-brand-bar" aria-hidden />
          {school?.logoUrl ? (
            <img
              src={school.logoUrl}
              alt=""
              className="h-9 w-9 rounded-[var(--radius-sm)] object-cover bg-[var(--soft-bg)]"
            />
          ) : null}
          <div className="min-w-0">
            <div className="text-[0.9375rem] font-bold tracking-tight truncate text-[var(--page-fg)]">
              {school?.name || 'eSchool'}
            </div>
            <div className="text-[0.6875rem] es-muted mt-0.5">
              {t('nav.adminPanel')}
            </div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-0.5 overflow-auto">
          {links.map((l) => {
            const Icon = navIcons[l.to] ?? LayoutDashboard;
            return (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  `es-nav-link${isActive ? ' is-active' : ''}`
                }
              >
                <Icon size={16} strokeWidth={2} className="shrink-0" />
                <span className="truncate">{l.label}</span>
              </NavLink>
            );
          })}
        </nav>
        <div className="p-3 border-t border-[var(--line)] text-sm space-y-3">
          <div className="flex flex-wrap gap-2">
            <LanguageSwitcher />
            <ThemeSwitcher />
          </div>
          <div className="text-[0.8125rem] font-medium truncate text-[var(--page-fg)]">
            {user?.firstName} {user?.lastName}
          </div>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 text-xs es-muted hover:text-[var(--page-fg)]"
          >
            <LogOut size={13} />
            {t('nav.signOut')}
          </button>
        </div>
      </aside>
      <main className="es-main">
        <Outlet />
      </main>
    </div>
  );
}
