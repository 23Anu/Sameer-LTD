'use client';

import {
  BarChart3,
  Bus,
  CalendarClock,
  CheckSquare,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  School,
  Search,
  Settings,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { apiFetch, getStoredAuth, SessionUser, setStoredAuth } from '@/lib/api';
import { AdminContextProvider, BranchItem } from './AdminContext';
import { LanguageSwitcher } from './LanguageSwitcher';
import { PreviewBadge } from './StatusChip';

interface NavDef {
  href: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  preview?: boolean;
  hideForSupervisor?: boolean;
}

const OPERATIONS_NAV: NavDef[] = [
  { href: '/', labelKey: 'dashboard', icon: LayoutDashboard, hideForSupervisor: true },
  { href: '/schools', labelKey: 'schools', icon: School, hideForSupervisor: true },
  { href: '/employees', labelKey: 'staff', icon: Users },
  { href: '/attendance', labelKey: 'attendance', icon: CheckSquare },
  { href: '/leaves', labelKey: 'leaves', icon: CalendarClock },
  { href: '/payroll', labelKey: 'payroll', icon: Wallet, hideForSupervisor: true },
];

const FLEET_NAV: NavDef[] = [
  { href: '/buses', labelKey: 'buses', icon: Bus, preview: true },
  { href: '/students-fees', labelKey: 'studentsFees', icon: GraduationCap, preview: true },
  { href: '/reports', labelKey: 'reports', icon: BarChart3, preview: true },
  { href: '/settings', labelKey: 'settings', icon: Settings, hideForSupervisor: true },
];

const SUPERVISOR_BLOCKED_PREFIXES = ['/schools', '/payroll', '/settings'];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const tNav = useTranslations('nav');
  const tBrand = useTranslations('brand');
  const tCommon = useTranslations('common');
  const tRoles = useTranslations('roles');

  const pathname = usePathname();
  const router = useRouter();

  const [user, setUser] = useState<SessionUser | null>(null);
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const auth = getStoredAuth();
    if (!auth) {
      router.replace('/login');
      return;
    }
    setUser(auth.user);

    if (auth.user.role === 'SUPERVISOR') {
      const blocked =
        pathname === '/' || SUPERVISOR_BLOCKED_PREFIXES.some((p) => pathname.startsWith(p));
      if (blocked) {
        router.replace('/attendance');
        return;
      }
      setSelectedBranchId(auth.user.branchId);
    } else if (auth.user.role === 'BRANCH_ADMIN') {
      setSelectedBranchId(auth.user.branchId);
    }

    apiFetch<BranchItem[]>('/branches')
      .then((list) => setBranches(list))
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, [pathname, router]);

  async function handleLogout() {
    const auth = getStoredAuth();
    if (auth?.refreshToken) {
      await apiFetch('/auth/logout', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ refreshToken: auth.refreshToken }),
      }).catch(() => undefined);
    }
    setStoredAuth(null);
    router.replace('/login');
  }

  if (!ready || !user) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center text-[14px] text-muted">
        {tCommon('loading')}
      </div>
    );
  }

  const isSupervisor = user.role === 'SUPERVISOR';
  const currentBranchName =
    branches.find((b) => b.id === (selectedBranchId || user.branchId))?.name ?? '';

  function renderNavGroup(items: NavDef[]) {
    return items
      .filter((item) => !(isSupervisor && item.hideForSupervisor))
      .map((item) => {
        const Icon = item.icon;
        const isActive =
          item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileMenuOpen(false)}
            className={`min-h-[40px] px-3 py-2 rounded-tile flex items-center justify-between gap-2 text-[13px] transition-colors ${
              isActive
                ? 'bg-primary-soft text-primary font-semibold'
                : 'text-text hover:bg-bg font-medium'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon className="w-4 h-4 shrink-0" />
              <span className="leading-snug">{tNav(item.labelKey)}</span>
            </span>
            {item.preview ? <PreviewBadge /> : null}
          </Link>
        );
      });
  }

  return (
    <AdminContextProvider
      value={{
        user,
        branches,
        selectedBranchId,
        setSelectedBranchId,
        searchQuery,
        setSearchQuery,
      }}
    >
      <div className="min-h-screen bg-bg flex">
        {/* Sidebar Desktop (240px) */}
        <aside className="hidden lg:flex w-[240px] shrink-0 bg-surface border-r border-border flex-col justify-between p-4">
          <div className="space-y-5">
            <div className="px-2 pt-1">
              <div className="text-[16px] font-semibold text-text">{tBrand('name')}</div>
              <div className="text-[12px] text-muted">{tBrand('subtitle')}</div>
            </div>

            <div className="space-y-1.5">
              <div className="px-3 text-[11px] font-bold uppercase tracking-[1px] text-muted">
                {tNav('groupOperations')}
              </div>
              <nav className="space-y-1">{renderNavGroup(OPERATIONS_NAV)}</nav>
            </div>

            <div className="space-y-1.5">
              <div className="px-3 text-[11px] font-bold uppercase tracking-[1px] text-muted">
                {tNav('groupFleetSettings')}
              </div>
              <nav className="space-y-1">{renderNavGroup(FLEET_NAV)}</nav>
            </div>
          </div>

          <div className="rounded-control border border-border bg-bg p-3 space-y-0.5">
            <div className="text-[13px] font-semibold text-text truncate">{user.name}</div>
            <div className="text-[12px] text-muted">
              {tRoles(user.role)}
              {currentBranchName ? ` · ${currentBranchName}` : ''}
            </div>
          </div>
        </aside>

        {/* Mobile Sidebar Drawer */}
        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-text/30"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 w-[260px] bg-surface border-r border-border p-4 flex flex-col justify-between overflow-y-auto">
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[16px] font-semibold">{tBrand('name')}</div>
                    <div className="text-[12px] text-muted">{tBrand('subtitle')}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-2 rounded-control border border-border"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <nav className="space-y-1">{renderNavGroup(OPERATIONS_NAV)}</nav>
                <nav className="space-y-1">{renderNavGroup(FLEET_NAV)}</nav>
              </div>
            </aside>
          </div>
        ) : null}

        {/* Main Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Bar (72px) */}
          <header className="min-h-[72px] bg-surface border-b border-border px-4 md:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-control border border-border bg-surface"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="relative w-full max-w-[340px]">
                <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tCommon('searchPlaceholder')}
                  className="w-full pl-9 pr-3 py-2 rounded-control border border-border bg-bg text-[13px] text-text placeholder:text-muted focus:outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              {user.role === 'MAIN_ADMIN' ? (
                <select
                  value={selectedBranchId}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                  className="rounded-control border border-border bg-surface px-3 py-1.5 text-[13px] font-medium text-text focus:outline-none focus:border-primary"
                >
                  <option value="">{tCommon('allBranches')}</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="px-3 py-1.5 rounded-control border border-border bg-bg text-[13px] font-medium text-text">
                  {currentBranchName || tRoles(user.role)}
                </span>
              )}

              <LanguageSwitcher />

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control border border-border bg-surface text-[13px] font-medium text-text hover:bg-bg cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-muted" />
                <span>{tCommon('logout')}</span>
              </button>
            </div>
          </header>

          {/* Content (32px desktop padding) */}
          <main className="flex-1 p-4 md:p-8">{children}</main>
        </div>
      </div>
    </AdminContextProvider>
  );
}
