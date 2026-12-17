"use client";

import React, { useEffect, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Building2,
  Cpu,
  Globe2,
  Landmark,
  Layers,
  LifeBuoy,
  Loader2,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import {
  analyticsApi,
  authApi,
  commerceApi,
  commsApi,
  institutionsApi,
  settingsApi,
  subscriptionsApi,
} from "@/lib/api/super-admin.api";
import { saKeys, useDashboardAnalytics, usePlatformSettings } from "@/hooks/useSuperAdminQueries";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useAuthStore } from "@/store/auth.store";
import { cn } from "@/lib/utils/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { startGlobalNavigation } from "@/components/ui/GlobalLoader";
import { SchoolLogo, UserAvatar } from "@/components/ui/Avatars";
import { useBackgroundJobNotifications } from "@/hooks/useBackgroundJobNotifications";
import { JobCredentialsModal } from "@/components/features/jobs/JobCredentialsModal";
import { BackgroundTasksIndicator } from "./BackgroundTasksIndicator";

function NavPendingIndicator({
  isPending,
  collapsed,
}: {
  isPending: boolean;
  collapsed?: boolean;
}) {
  const { pending } = useLinkStatus();
  if (!pending && !isPending) return null;
  return (
    <Loader2
      className={cn(
        "h-3.5 w-3.5 shrink-0 animate-spin text-indigo-300",
        collapsed && "absolute right-1.5 bottom-1.5",
      )}
    />
  );
}

const NAV_ITEMS = [
  {
    href: "/superadmin/dashboard",
    label: "Overview & Analytics",
    shortLabel: "Overview",
    icon: BarChart3,
  },
  {
    href: "/superadmin/institutions",
    label: "Institutions & Users",
    shortLabel: "Institutions",
    icon: Building2,
  },
  {
    href: "/superadmin/subscriptions",
    label: "Subscriptions & Modules",
    shortLabel: "Subscriptions",
    icon: Layers,
  },
  {
    href: "/superadmin/operations",
    label: "Finance, E-Library & Trust",
    shortLabel: "Operations",
    icon: Landmark,
  },
  {
    href: "/superadmin/research",
    label: "Comms & AI Research",
    shortLabel: "AI & Comms",
    icon: Globe2,
  },
  {
    href: "/superadmin/support",
    label: "Support Tickets",
    shortLabel: "Support",
    icon: LifeBuoy,
  },
  {
    href: "/superadmin/settings",
    label: "Platform Settings",
    shortLabel: "Settings",
    icon: Settings,
  },
] as const;

export function ConsoleShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();

  const {
    hydrated,
    accessToken,
    user,
    sidebarCollapsed,
    darkMode,
    updateUser,
    logout,
    toggleSidebar,
    toggleDarkMode,
  } = useAuthStore();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [credentialsJobId, setCredentialsJobId] = useState<string | null>(null);
  const debouncedCmd = useDebouncedValue(cmdQuery, 250);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  useEffect(() => {
    if (!pendingHref) return;
    const timer = setTimeout(() => setPendingHref(null), 12_000);
    return () => clearTimeout(timer);
  }, [pendingHref]);

  // Guard & verify live SuperAdmin status
  useEffect(() => {
    if (!hydrated) return;
    if (!accessToken || user?.role !== "SUPER_ADMIN") {
      router.replace("/superadmin/login");
      return;
    }

    authApi
      .me()
      .then((res) => {
        if (res?.user) updateUser(res.user);
      })
      .catch(() => {
        logout();
        router.replace("/superadmin/login");
      });
  }, [hydrated, accessToken, user?.role, router, updateUser, logout]);

  // Global Cmd/Ctrl + K shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const isAuthed = Boolean(hydrated && accessToken && user?.role === "SUPER_ADMIN");
  // Only feeds the nav badge counts, so don't refetch on every console navigation.
  const { data: dashData } = useDashboardAnalytics("30d", {
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
  const { data: settingsData } = usePlatformSettings(isAuthed);
  useBackgroundJobNotifications({
    enabled: isAuthed,
    onViewCredentials: setCredentialsJobId,
  });

  const { data: cmdSearchResults, isFetching: cmdLoading } = useQuery({
    queryKey: ["sa", "cmd-search", debouncedCmd],
    queryFn: async () => {
      const [instRes, userRes] = await Promise.all([
        institutionsApi.list({ search: debouncedCmd, limit: 5 }),
        institutionsApi.listUsers({ search: debouncedCmd, limit: 5 }),
      ]);
      return {
        institutions: instRes?.data || [],
        users: userRes?.data || [],
      };
    },
    enabled: Boolean(isAuthed && cmdOpen && debouncedCmd.trim().length >= 2),
  });

  const badges = dashData?.kpis?.badges;
  const opsBadgeCount =
    (badges?.pendingBooks || 0) +
    (badges?.pendingWithdrawals || 0) +
    (badges?.openWelfareTickets || 0);
  const researchBadgeCount = badges?.pendingOpportunities || 0;

  // Prefetch next menu queries on hover for near-instant route transitions
  const handlePrefetch = (href: string) => {
    router.prefetch(href);
    if (href === "/superadmin/dashboard") {
      void queryClient.prefetchQuery({
        queryKey: saKeys.dashboard("30d"),
        queryFn: () => analyticsApi.getDashboard("30d"),
      });
    } else if (href === "/superadmin/institutions") {
      void queryClient.prefetchQuery({
        queryKey: saKeys.institutions({
          category: "TERTIARY",
          page: 1,
          limit: 20,
        }),
        queryFn: () =>
          institutionsApi.list({ category: "TERTIARY", page: 1, limit: 20 }),
      });
    } else if (href === "/superadmin/subscriptions") {
      void queryClient.prefetchQuery({
        queryKey: saKeys.tiers("ALL_FILTER"),
        queryFn: () => subscriptionsApi.listTiers(),
      });
    } else if (href === "/superadmin/operations") {
      void queryClient.prefetchQuery({
        queryKey: saKeys.revenue("12m"),
        queryFn: () => commerceApi.getRevenue("12m"),
      });
    } else if (href === "/superadmin/research") {
      void queryClient.prefetchQuery({
        queryKey: saKeys.opportunities({ status: "PENDING_REVIEW", page: 1, limit: 20 }),
        queryFn: () => commsApi.listOpportunities({ status: "PENDING_REVIEW", page: 1, limit: 20 }),
      });
    } else if (href === "/superadmin/settings") {
      void queryClient.prefetchQuery({
        queryKey: saKeys.settings(),
        queryFn: () => settingsApi.getPlatform(),
      });
    }
  };

  if (!hydrated || !accessToken || user?.role !== "SUPER_ADMIN") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060B16] text-slate-300">
        <div className="flex items-center gap-3 text-sm font-medium">
          <ShieldCheck className="h-5 w-5 animate-pulse text-indigo-400" />
          Verifying SuperAdmin authorization...
        </div>
      </div>
    );
  }

  const activeNav = NAV_ITEMS.find((n) => pathname.startsWith(n.href));
  const pendingNavLabel =
    NAV_ITEMS.find((n) => pendingHref?.startsWith(n.href))?.label || "Section";
  const activeAiProvider = settingsData?.config?.aiProvider || "OPENAI";

  const handleLogout = () => {
    logout();
    queryClient.clear();
    window.location.replace("/superadmin/login");
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-[#060B16]">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Persistent Executive Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-800/80 bg-[#0B1120] text-slate-200 transition-all duration-200 lg:static",
          sidebarCollapsed ? "lg:w-20" : "lg:w-68",
          mobileNavOpen ? "translate-x-0 w-72" : "-translate-x-full lg:translate-x-0",
        )}
      >
        {/* Brand Logo Header */}
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-4">
          <Link
            href="/superadmin/dashboard"
            data-nav-label="Overview & Analytics"
            onClick={() => {
              setMobileNavOpen(false);
              if (!pathname.startsWith("/superadmin/dashboard")) {
                setPendingHref("/superadmin/dashboard");
                startGlobalNavigation("Overview & Analytics");
              }
            }}
            className="flex items-center gap-3 min-w-0"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/25">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">
                  StudentSpark
                </p>
                <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
                  SuperAdmin HQ
                </p>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 6 Primary Menus */}
        <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const active = pathname.startsWith(item.href);
            const isItemPending = pendingHref === item.href;
            const Icon = item.icon;
            const badgeCount =
              item.href === "/superadmin/operations"
                ? opsBadgeCount
                : item.href === "/superadmin/research"
                  ? researchBadgeCount
                  : 0;

            return (
              <Link
                key={item.href}
                href={item.href}
                data-nav-label={item.label}
                onMouseEnter={() => handlePrefetch(item.href)}
                onClick={() => {
                  setMobileNavOpen(false);
                  if (!active) {
                    setPendingHref(item.href);
                    startGlobalNavigation(item.label);
                  }
                }}
                className={cn(
                  "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                  active
                    ? "bg-gradient-to-r from-indigo-600/90 to-violet-600/80 text-white shadow-md shadow-indigo-950/40"
                    : isItemPending
                      ? "bg-slate-800/80 text-white"
                      : "text-slate-400 hover:bg-slate-800/70 hover:text-white",
                )}
              >
                <Icon
                  className={cn(
                    "h-5 w-5 shrink-0",
                    active || isItemPending
                      ? "text-white"
                      : "text-slate-400 group-hover:text-indigo-300",
                  )}
                />
                {!sidebarCollapsed && (
                  <>
                    <span className="flex-1 truncate">{item.label}</span>
                    <NavPendingIndicator isPending={isItemPending} />
                    {badgeCount > 0 && !isItemPending && (
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-slate-950 tabular-nums">
                        {badgeCount}
                      </span>
                    )}
                  </>
                )}
                {sidebarCollapsed && (
                  <NavPendingIndicator isPending={isItemPending} collapsed />
                )}
                {sidebarCollapsed && badgeCount > 0 && !isItemPending && (
                  <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-amber-400" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Operator Footer */}
        <div className="border-t border-slate-800/80 p-3 space-y-2">
          <div
            className={cn(
              "flex items-center gap-2.5 rounded-xl bg-slate-900/90 px-3 py-2.5 border border-slate-800/80",
              sidebarCollapsed && "justify-center px-2",
            )}
          >
            <UserAvatar
              avatarUrl={user.avatarUrl}
              name={user.fullName}
              email={user.email}
              size="sm"
            />
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">
                  {user.fullName}
                </p>
                <p className="truncate text-[10px] font-medium text-emerald-400">
                  {user.superAdminPermissionTier} OPERATOR
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleSidebar}
              className="hidden lg:flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 py-2 text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
              title="Collapse Sidebar"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <>
                  <PanelLeftClose className="h-4 w-4" />
                  <span>Collapse</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="h-4 w-4" />
              {!sidebarCollapsed && <span>Sign Out</span>}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#0B1120]/85 px-4 sm:px-6 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {activeNav?.label || "Command Center"}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400 hover:border-indigo-400 transition-colors cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Quick Jump (Schools / Users)</span>
              <kbd className="hidden md:inline rounded bg-white dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 border border-slate-200 dark:border-slate-700">
                Ctrl K
              </kbd>
            </button>

            {/* Active AI Engine Indicator */}
            <Link
              href="/superadmin/settings"
              data-nav-label="Platform Settings"
              onClick={() => {
                if (!pathname.startsWith("/superadmin/settings")) {
                  setPendingHref("/superadmin/settings");
                  startGlobalNavigation("Platform Settings");
                }
              }}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 transition-colors"
              title="Configure AI Provider & Models"
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>AI: {activeAiProvider}</span>
            </Link>

            {/* Background Tasks (onboarding, AI research) */}
            <BackgroundTasksIndicator onViewCredentials={setCredentialsJobId} />

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleDarkMode}
              className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Toggle color theme"
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        {/* Page Body */}
        <div className="relative flex-1 flex flex-col">
          {pendingHref && (
            <div
              role="status"
              aria-live="polite"
              className="absolute inset-0 z-20 flex items-start justify-center pt-28 bg-slate-50/65 dark:bg-[#060B16]/65 backdrop-blur-[2px]"
            >
              <div className="inline-flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3 text-sm font-semibold text-slate-900 dark:text-white shadow-xl">
                <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />
                <span>Loading {pendingNavLabel}...</span>
              </div>
            </div>
          )}
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
            {children}
          </main>
        </div>
      </div>

      {/* One-time credentials from a finished onboarding task */}
      <JobCredentialsModal
        jobId={credentialsJobId}
        onClose={() => setCredentialsJobId(null)}
      />

      {/* Cmd/Ctrl + K Quick Search Modal */}
      {cmdOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setCmdOpen(false)}
          />
          <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
            <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
              <Search className="h-4 w-4 text-indigo-500" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Search any school name, school code, student matric, or user email..."
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCmdOpen(false)}
                className="rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                ESC
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto p-3 space-y-4">
              {debouncedCmd.trim().length < 2 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  Type at least 2 characters to jump directly to any institution or user dossier.
                </p>
              ) : cmdLoading ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  Searching across StudentSpark tenants...
                </p>
              ) : (
                <>
                  {cmdSearchResults?.institutions?.length > 0 && (
                    <div>
                      <p className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Institutions
                      </p>
                      <div className="space-y-1">
                        {(cmdSearchResults?.institutions || []).map((inst: any) => (
                          <button
                            key={inst.id}
                            type="button"
                            onClick={() => {
                              setCmdOpen(false);
                              startGlobalNavigation(inst.name);
                              if (!pathname.startsWith("/superadmin/institutions")) {
                                setPendingHref("/superadmin/institutions");
                              }
                              router.push(`/superadmin/institutions?schoolId=${inst.id}`);
                            }}
                            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <SchoolLogo logoUrl={inst.logoUrl} name={inst.name} size="sm" />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                  {inst.name}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {inst.schoolCode} · {inst.institutionType}
                                </p>
                              </div>
                            </div>
                            <StatusBadge
                              label={inst.isActive ? "ACTIVE" : "SUSPENDED"}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {cmdSearchResults?.users?.length > 0 && (
                    <div>
                      <p className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Users & Staff
                      </p>
                      <div className="space-y-1">
                        {(cmdSearchResults?.users || []).map((u: any) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => {
                              setCmdOpen(false);
                              startGlobalNavigation(u.fullName || "User Dossier");
                              if (!pathname.startsWith("/superadmin/institutions")) {
                                setPendingHref("/superadmin/institutions");
                              }
                              router.push(`/superadmin/institutions?tab=users&userId=${u.id}`);
                            }}
                            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <UserAvatar
                                avatarUrl={u.avatarUrl}
                                name={u.fullName}
                                email={u.email}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                  {u.fullName || u.email}
                                </p>
                                <p className="truncate text-[11px] text-slate-500">
                                  {u.email} · {u.school?.name || "Independent"}
                                </p>
                              </div>
                            </div>
                            <StatusBadge label={u.role} />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {!cmdSearchResults?.institutions?.length &&
                    !cmdSearchResults?.users?.length && (
                      <p className="py-8 text-center text-xs text-slate-500">
                        No matching institutions or users found for "{debouncedCmd}".
                      </p>
                    )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
