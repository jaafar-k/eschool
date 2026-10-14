import { useCallback, useEffect, useId, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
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
  MessageSquareWarning,
  ScrollText,
  MessagesSquare,
  Building2,
  LogOut,
  Menu,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../auth';
import { useBranding } from '../branding';
import { api, type School as SchoolType } from '../lib/api';
import { BranchSwitcher } from './BranchSwitcher';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeSwitcher } from './ThemeSwitcher';
import { ToastHost } from './ToastHost';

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
  '/comments': MessageSquareWarning,
  '/audit': ScrollText,
  '/messages': MessagesSquare,
  '/branches': Building2,
  '/branding': Palette,
};

/** Matches CSS: persistent sidebar from this width up */
const DESKTOP_NAV_MQ = '(min-width: 1024px)';

type NavItem = { to: string; label: string; end?: boolean };

export function Layout() {
  const { user, logout, setUserFromSwitch } = useAuth();
  const { school, refresh } = useBranding();
  const { t } = useTranslation();
  const location = useLocation();
  const isOrgAdmin = user?.role === 'ORG_ADMIN';
  const [branches, setBranches] = useState<SchoolType[]>([]);
  const [switching, setSwitching] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [desktopNav, setDesktopNav] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia(DESKTOP_NAV_MQ).matches,
  );
  const navId = useId();
  const drawerMode = !desktopNav;

  const closeNav = useCallback(() => setNavOpen(false), []);

  const loadBranches = useCallback(async () => {
    if (!user) return;
    try {
      const res = await api.schools.branches();
      setBranches(res.branches);
    } catch {
      setBranches([]);
    }
  }, [user]);

  useEffect(() => {
    void loadBranches();
  }, [loadBranches, user?.schoolId]);

  // Close drawer on navigation
  useEffect(() => {
    setNavOpen(false);
  }, [location.pathname]);

  // Track desktop breakpoint; close drawer when crossing up
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_NAV_MQ);
    const onMq = () => {
      setDesktopNav(mq.matches);
      if (mq.matches) setNavOpen(false);
    };
    onMq();
    mq.addEventListener('change', onMq);
    return () => mq.removeEventListener('change', onMq);
  }, []);

  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeNav();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [navOpen, closeNav]);

  async function onBranchChange(schoolId: string) {
    if (!isOrgAdmin || !schoolId || schoolId === user?.schoolId) return;
    setSwitching(true);
    try {
      const res = await api.schools.switchBranch(schoolId);
      setUserFromSwitch(res.user);
      await refresh();
      await loadBranches();
    } catch {
      /* keep current branch */
    } finally {
      setSwitching(false);
    }
  }

  const groups: { label: string; items: NavItem[] }[] = [
    {
      label: t('nav.groupOverview'),
      items: [{ to: '/', label: t('nav.dashboard'), end: true }],
    },
    {
      label: t('nav.groupPeople'),
      items: [
        { to: '/users', label: t('nav.users') },
        { to: '/classes', label: t('nav.classes') },
      ],
    },
    {
      label: t('nav.groupTeaching'),
      items: [
        { to: '/courses', label: t('nav.courses') },
        { to: '/homework', label: t('nav.homework') },
        { to: '/grades', label: t('nav.grades') },
        { to: '/attendance', label: t('nav.attendance') },
        { to: '/schedule', label: t('nav.schedule') },
      ],
    },
    {
      label: t('nav.groupSchool'),
      items: [
        { to: '/announcements', label: t('nav.announcements') },
        { to: '/semesters', label: t('nav.semesters') },
        { to: '/comments', label: t('nav.comments') },
        { to: '/messages', label: t('nav.messages') },
        { to: '/audit', label: t('nav.audit') },
        { to: '/branches', label: t('nav.branches') },
        { to: '/branding', label: t('nav.branding') },
      ],
    },
  ];

  const branchLabel =
    school?.area ||
    school?.code ||
    (school?.organization?.name ? t('nav.branch') : null);

  return (
    <div
      className={`eschool-app es-shell${navOpen ? ' is-nav-open' : ''}`}
    >
      <header className="es-mobile-bar">
        <button
          type="button"
          className="es-nav-toggle"
          aria-expanded={navOpen}
          aria-controls={navId}
          aria-label={navOpen ? t('nav.closeMenu') : t('nav.openMenu')}
          onClick={() => setNavOpen((o) => !o)}
        >
          {navOpen ? <X size={20} strokeWidth={2} /> : <Menu size={20} strokeWidth={2} />}
        </button>
        <div className="es-mobile-bar-brand min-w-0">
          {school?.logoUrl ? (
            <img
              src={school.logoUrl}
              alt=""
              className="h-7 w-7 shrink-0 rounded-[var(--radius-sm)] object-cover bg-[var(--soft-bg)]"
            />
          ) : null}
          <div className="min-w-0">
            <div className="text-[0.875rem] font-semibold tracking-tight truncate text-[var(--page-fg)]">
              {school?.name || 'eSchool'}
            </div>
            {branchLabel ? (
              <div className="text-[0.6875rem] es-muted truncate">{branchLabel}</div>
            ) : null}
          </div>
        </div>
        <div className="es-mobile-bar-tools">
          <LanguageSwitcher variant="icon" />
          <ThemeSwitcher variant="icon" />
        </div>
      </header>

      <div
        className="es-nav-backdrop"
        aria-hidden={!navOpen}
        onClick={closeNav}
      />

      <aside
        id={navId}
        className="eschool-sidebar es-sidebar"
        aria-label={t('nav.adminPanel')}
        aria-hidden={drawerMode && !navOpen ? true : undefined}
        inert={drawerMode && !navOpen ? true : undefined}
      >
        <div className="eschool-topbar es-sidebar-brand">
          <div className="es-sidebar-brand-bar" aria-hidden />
          {school?.logoUrl ? (
            <img
              src={school.logoUrl}
              alt=""
              className="h-9 w-9 rounded-[var(--radius-sm)] object-cover bg-[var(--soft-bg)]"
            />
          ) : null}
          <div className="min-w-0">
            <div className="text-[0.9375rem] font-semibold tracking-tight truncate text-[var(--page-fg)]">
              {school?.name || 'eSchool'}
            </div>
            <div className="text-[0.75rem] es-muted mt-0.5 truncate">
              {branchLabel
                ? `${t('nav.adminPanel')} · ${branchLabel}`
                : t('nav.adminPanel')}
            </div>
          </div>
          <button
            type="button"
            className="es-nav-toggle es-nav-toggle--sidebar ms-auto"
            aria-label={t('nav.closeMenu')}
            onClick={closeNav}
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        {isOrgAdmin && branches.length > 0 ? (
          <div className="px-3 pt-3 pb-1">
            <BranchSwitcher
              branches={branches}
              value={user?.schoolId ?? ''}
              disabled={switching}
              onChange={(id) => void onBranchChange(id)}
            />
          </div>
        ) : null}

        <nav className="flex-1 px-2.5 py-3 overflow-auto">
          {groups.map((group) => (
            <div key={group.label} className="es-nav-group">
              <span className="es-nav-group-label">{group.label}</span>
              <div className="space-y-0.5">
                {group.items.map((l) => {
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
              </div>
            </div>
          ))}
        </nav>

        <div className="es-sidebar-footer p-3 border-t border-[var(--line)] space-y-3">
          <div className="text-[0.8125rem] font-medium truncate text-[var(--page-fg)]">
            {user?.firstName} {user?.lastName}
            {user?.role === 'ORG_ADMIN' ? (
              <span className="block text-[0.75rem] es-muted font-normal mt-0.5">
                {t('nav.orgAdmin')}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-1">
            <div className="es-sidebar-chrome-tools flex items-center gap-1">
              <LanguageSwitcher variant="icon" />
              <ThemeSwitcher variant="icon" />
            </div>
            <button
              type="button"
              onClick={logout}
              className="es-sign-out ms-auto"
            >
              <LogOut size={13} />
              {t('nav.signOut')}
            </button>
          </div>
        </div>
      </aside>
      <main className="es-main">
        <Outlet />
      </main>
      <ToastHost />
    </div>
  );
}
