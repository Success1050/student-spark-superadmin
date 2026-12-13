"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  KeyRound,
  ArrowRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Briefcase,
  Building2,
  Calendar,
  CalendarDays,
  Compass,
  CreditCard,
  Crown,
  FileSpreadsheet,
  FileText,
  Gamepad2,
  GraduationCap,
  Layers,
  Lock,
  Megaphone,
  MessageCircle,
  Search,
  Settings,
  Shield,
  SlidersHorizontal,
  Trophy,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useModuleGate } from "@/hooks/useEntitlements";
import { SeatUsageBanner } from "@/components/school-admin/SeatUsageBanner";
import { NO_ADMIN_ACCESS_MESSAGE, useAdminAccess } from "@/lib/auth/admin-access";

type ModuleCategory = "ALL" | "PEOPLE" | "ACADEMICS" | "ANALYTICS" | "SETTINGS";

export default function SchoolAdminOverviewPage() {
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";
  const { entitlements, billingEnforced, launchFreeMode, isModuleLocked, guardModule } =
    useModuleGate();
  const adminAccess = useAdminAccess();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<ModuleCategory>("ALL");

  const { data: dash, isLoading } = useQuery({
    queryKey: ["web", "school-admin", "dashboard", schoolId],
    queryFn: () => schoolAdminPortalApi.dashboard(schoolId),
    enabled: Boolean(schoolId),
  });

  const { data: broadcastsRes } = useQuery({
    queryKey: ["web", "school-admin", "broadcasts"],
    queryFn: () => schoolAdminPortalApi.adminBroadcasts(),
    enabled: Boolean(schoolId),
  });

  const isTertiary = isTertiaryInstitution(
    dash?.institutionType || user?.institutionType,
  );
  const terminology = dash?.terminology || {
    unitLabel: isTertiary ? "Faculty / College" : "Section",
    departmentLabel: "Department",
    levelLabel: isTertiary ? "Level" : "Class & Arm",
    courseLabel: isTertiary ? "Course" : "Subject",
    educatorLabel: isTertiary ? "Lecturer" : "Teacher",
    studentIdLabel: isTertiary ? "Matric No" : "Admission No",
  };

  const modules = useMemo(
    () => [
      {
        key: "students",
        href: "/school-admin/students",
        category: "PEOPLE" as const,
        icon: Users,
        accent: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
        title: "Students & Bulk Import",
        desc: `Enroll scholars, upload CSV/Excel rosters, issue ${terminology.studentIdLabel} slips & edit dossiers.`,
      },
      {
        key: "staff",
        href: "/school-admin/staff",
        category: "PEOPLE" as const,
        icon: UserCheck,
        accent: "bg-cyan-50 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-300",
        title: `${terminology.educatorLabel}s & Staff`,
        desc: "Onboard teaching & bursar staff, assign courses, set form teachers & reset logins.",
      },
      {
        key: "parents",
        href: "/school-admin/parent-circulars",
        moduleKey: "PARENT_TERMINAL_REPORTS",
        category: "PEOPLE" as const,
        icon: Megaphone,
        accent: "bg-pink-50 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300",
        title: "Parents & Circulars",
        desc: "Auto-provision guardian portals from student rosters & broadcast official circulars.",
      },
      {
        key: "hierarchy",
        href: "/school-admin/hierarchy",
        category: "ACADEMICS" as const,
        icon: Building2,
        accent: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
        title: `${terminology.unitLabel}s, Depts & ${terminology.courseLabel}s`,
        desc: "Configure institutional tree, create departments, classes/levels, and curriculum subjects.",
      },
      {
        key: "classes",
        href: "/school-admin/classes",
        category: "ACADEMICS" as const,
        icon: Layers,
        accent: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
        title: isTertiary ? "Academic Levels & Advisors" : "Classes, Form Teachers & Arms",
        desc: "Inspect every class roster, top students, invite codes & subject allocations.",
      },
      {
        key: "sessions",
        href: "/school-admin/sessions",
        category: "ACADEMICS" as const,
        icon: Calendar,
        accent: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
        title: "Academic Sessions & Terms",
        desc: "Create sessions/semesters, activate current term & lock closed result periods.",
      },
      {
        key: "broadsheet",
        href: "/school-admin/broadsheet",
        moduleKey: "AUTO_GRADING_REPORT_CARDS",
        category: "ACADEMICS" as const,
        icon: FileSpreadsheet,
        accent: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
        title: "Terminal Class Broadsheet",
        desc: "Full spreadsheet scores, positions, AI report remarks, PDF cards & one-click publish.",
      },
      {
        key: "exam-papers",
        href: "/school-admin/exam-papers",
        moduleKey: "EXAM_PAPER_GENERATOR",
        category: "ACADEMICS" as const,
        icon: FileText,
        accent: "bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300",
        title: "Exam Papers",
        desc: "Check exam and test papers your teachers send, approve them or ask for changes, then print.",
      },
      {
        key: "grading",
        href: "/school-admin/grading-settings",
        moduleKey: "AUTO_GRADING_REPORT_CARDS",
        category: "SETTINGS" as const,
        icon: SlidersHorizontal,
        accent: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
        title: isTertiary ? "Grading & GPA Config" : "Grading & Behavioral Traits",
        desc: isTertiary
          ? "Configure CA/Exam weights, credit GPA scale, grade bands & result card setup."
          : "Configure CA/Exam weights, grade bands, report card watermark & affective traits.",
      },
      {
        key: "calendar",
        href: "/school-admin/academic-calendar",
        category: "ACADEMICS" as const,
        icon: CalendarDays,
        accent: "bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-300",
        title: "Academic Calendar & Breaks",
        desc: "Set resumption & vacation dates, holidays, mid-term breaks & school-day counters.",
      },
      {
        key: "session-stats",
        href: "/school-admin/session-stats",
        category: "ANALYTICS" as const,
        icon: BarChart3,
        accent: "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300",
        title: "Session & Term Analytics",
        desc: "Cross-term pass rates, subject averages, attendance compliance & cohort trends.",
      },
      {
        key: "elibrary",
        href: "/school-admin/elibrary",
        moduleKey: "ELIBRARY_MARKETPLACE",
        category: "ACADEMICS" as const,
        icon: Layers,
        accent: "bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-300",
        title: "E-Library & Bookstore",
        desc: "Publish school textbooks & manuals, manage course shelves & browse nationwide materials.",
      },
      {
        key: "arcade",
        href: "/school-admin/arcade",
        category: "ACADEMICS" as const,
        icon: Gamepad2,
        accent: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
        title: "Games Arcade",
        desc: "Preview student brain games, 1v1 duels, group battles & school leaderboards.",
      },
      {
        key: "rankings",
        href: "/school-admin/live-rankings",
        category: "ANALYTICS" as const,
        icon: Trophy,
        accent: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
        title: "Live Academic Rankings",
        desc: "Real-time class, department, faculty & overall school academic standings.",
      },
      {
        key: "promotions",
        href: "/school-admin/promotions",
        moduleKey: "PROMOTIONS_ENGINE",
        category: "ACADEMICS" as const,
        icon: ArrowUpRight,
        accent: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
        title: "Class Promotions & Rollover",
        desc: "Preview pass/repeat eligibility, promote classes & execute undoable session rollover.",
      },
      {
        key: "communities",
        href: "/school-admin/communities",
        moduleKey: "STUDY_COMMUNITIES",
        category: "PEOPLE" as const,
        icon: MessageCircle,
        accent: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
        title: "Study Communities & Chats",
        desc: "Broadcast campus announcements, moderate faculty/class channels & direct messages.",
      },
      {
        key: "tournaments",
        href: "/school-admin/tournaments",
        moduleKey: "INTER_SCHOOL_OLYMPIADS",
        category: "ACADEMICS" as const,
        icon: Trophy,
        accent: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
        title: "Inter-School Olympiads",
        desc: "Launch tournaments, monitor anti-cheat rooms, nominate squads & track school standings.",
      },
      {
        key: "opportunities",
        href: "/school-admin/opportunities",
        category: "ACADEMICS" as const,
        icon: Award,
        accent: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
        title: "Opportunities, Grants & News",
        desc: "Browse AI-verified scholarships, education news, grants, hackathons & vacancies.",
      },
      {
        key: "broadcasts",
        href: "/school-admin/broadcasts",
        category: "SETTINGS" as const,
        icon: Compass,
        accent: "bg-purple-50 text-purple-600 dark:bg-purple-500/15 dark:text-purple-300",
        title: "Admissions, Ads & Broadcasts",
        desc: "Review applicant forms, edit public school directory profile & run recruitment campaigns.",
      },
      {
        key: "vacancies",
        href: "/school-admin/vacancies",
        moduleKey: "INSTITUTION_VACANCIES",
        category: "PEOPLE" as const,
        icon: Briefcase,
        accent: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
        title: "School Job Vacancies",
        desc: "Publish open teaching & non-academic roles visible to scholars across StudentSpark.",
      },
      {
        key: "school-finance",
        href: "/school-finance",
        moduleKey: "FEE_COLLECTION",
        category: "SETTINGS" as const,
        icon: CreditCard,
        accent: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
        title: "School Finance & Bursary",
        desc: "Fee structures, Paystack NUBAN collection accounts, transfer proofs & CSV reconciliation.",
      },
      {
        key: "referrals",
        href: "/school-admin/referrals",
        category: "SETTINGS" as const,
        icon: Wallet,
        accent: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
        title: "Refer & Earn Commission",
        desc: "Share school/affiliate referral codes, track payouts & withdraw to NUBAN bank.",
      },
      ...(isTertiary
        ? [
            {
              key: "sug-hub",
              href: "/school-admin/sug-hub",
              moduleKey: "SUG_GOVERNANCE",
              category: "PEOPLE" as const,
              icon: Shield,
              accent: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
              title: "SUG Roles, Execs & Elections",
              desc: "Configure SUG offices, appoint campus executives, launch elections & welfare desk.",
            },
            {
              key: "sug",
              href: "/school-admin/sug-continuity",
              moduleKey: "SUG_GOVERNANCE",
              category: "SETTINGS" as const,
              icon: Shield,
              accent: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
              title: "SUG Onboarding & Continuity",
              desc: "Generate union invite codes & toggle Strike-Proof Virtual Campus Continuity mode.",
            },
          ]
        : []),
      {
        key: "settings",
        href: "/school-admin/settings",
        category: "SETTINGS" as const,
        icon: Settings,
        accent: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
        title: "Institution Settings & Secret",
        desc: "School identity, institutional configuration & encrypted Master Secret verification.",
      },
      ...(adminAccess.canManageAdmins
        ? [
            {
              key: "admins",
              href: "/school-admin/admins",
              category: "SETTINGS" as const,
              icon: KeyRound,
              accent: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
              title: "Admins & Access",
              desc: "Add other admins to help you and choose what each one can use.",
            },
          ]
        : []),
    ],
    [isTertiary, terminology, adminAccess.canManageAdmins],
  );

  const filtered = modules.filter((m) => {
    const matchesCat = category === "ALL" || m.category === category;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      m.title.toLowerCase().includes(q) ||
      m.desc.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const broadcasts = broadcastsRes?.broadcasts || [];

  return (
    <div className="space-y-6">
      <PortalPageHeader
        eyebrow="School Administration Command Center"
        title={dash?.schoolName || user?.schoolName || "Institution Portal"}
        subtitle={`Full web parity with mobile School Admin (${dash?.institutionType || user?.institutionType || "INSTITUTION"})`}
        schoolLogoUrl={dash?.schoolLogoUrl || dash?.logoUrl}
        schoolName={dash?.schoolName || user?.schoolName}
        actions={
          <>
            <Link
              href="/school-admin/students"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-indigo-700"
            >
              <Users className="h-3.5 w-3.5" />
              Enroll / Import Students
            </Link>
            <Link
              href="/school-admin/broadsheet"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-indigo-500" />
              Open Broadsheet
            </Link>
          </>
        }
      />

      {/* Executive KPIs */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard
          title="Enrolled Students"
          value={isLoading ? "—" : (dash?.stats?.studentsCount ?? 0)}
          subtitle={`Active ${terminology.studentIdLabel} roster`}
          icon={Users}
          accent="indigo"
        />
        <KpiCard
          title={`${terminology.educatorLabel}s & Staff`}
          value={isLoading ? "—" : (dash?.stats?.teachersCount ?? 0)}
          subtitle="Teaching & bursar personnel"
          icon={GraduationCap}
          accent="cyan"
        />
        <KpiCard
          title={isTertiary ? "Academic Levels" : "Classes & Arms"}
          value={isLoading ? "—" : (dash?.stats?.classesCount ?? 0)}
          subtitle="Structured learning groups"
          icon={Layers}
          accent="emerald"
        />
        <KpiCard
          title={`${terminology.departmentLabel}s`}
          value={isLoading ? "—" : (dash?.stats?.departmentsCount ?? 0)}
          subtitle={`${dash?.stats?.unitsCount ?? 0} ${terminology.unitLabel}s configured`}
          icon={Building2}
          accent="amber"
        />
      </div>

      {/* Plan Seat Usage Meters (shown when school has an assigned plan limit) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <SeatUsageBanner schoolId={schoolId} kind="students" />
        <SeatUsageBanner schoolId={schoolId} kind="staff" />
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/80 p-4 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search admin tools (broadsheet, grading, promotions, bulk import...)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "PEOPLE", "ACADEMICS", "ANALYTICS", "SETTINGS"] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                category === cat
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              {cat === "ALL"
                ? "All Modules"
                : cat.charAt(0) + cat.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Subscription Tier / Launch Status Banner */}
      {entitlements && (
        <div
          className={`rounded-2xl border p-3.5 text-xs flex flex-wrap items-center justify-between gap-3 ${
            entitlements.isPlanExpired
              ? "border-rose-300 bg-rose-50/70 dark:border-rose-700 dark:bg-rose-950/30"
              : "border-indigo-200 bg-indigo-50/60 dark:border-indigo-800 dark:bg-indigo-950/20"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Crown className="h-4 w-4 text-indigo-600 shrink-0" />
            <div>
              <p className="font-extrabold text-slate-900 dark:text-white">
                {launchFreeMode
                  ? "Platform Free Launch Mode — All Institutional Modules Unlocked"
                  : `School Plan: ${entitlements.tierName || "Starter Tier"}${entitlements.isPlanExpired ? " (Expired)" : ""}`}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {billingEnforced && entitlements.lockedModules?.length
                  ? `${entitlements.lockedModules.length} module(s) gated by your current school subscription tier.`
                  : "Active modules across your campus workspace are governed centrally by subscription policy."}
              </p>
            </div>
          </div>
          <Link
            href="/school-admin/settings"
            className="rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-bold text-indigo-600 dark:text-indigo-300"
          >
            School Subscription &amp; Settings
          </Link>
        </div>
      )}

      {/* Command Launcher Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filtered.map((mod: any) => {
          const Icon = mod.icon;
          const locked = isModuleLocked(mod.moduleKey);
          const adminLocked = !adminAccess.canPath(mod.href);
          if (adminLocked) {
            return (
              <div
                key={mod.key}
                className="flex flex-col justify-between rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/40 p-5 opacity-80"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-200/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 dark:bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                      <Lock className="h-3 w-3" /> NO ACCESS
                    </span>
                  </div>
                  <h2 className="mt-4 text-sm font-bold text-slate-700 dark:text-slate-300">{mod.title}</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{NO_ADMIN_ACCESS_MESSAGE}</p>
                </div>
              </div>
            );
          }
          return (
            <Link
              key={mod.key}
              href={mod.href}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/80 hover:-translate-y-0.5 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:shadow-md p-5 shadow-xs transition-all duration-200"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${mod.accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  {locked ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-800 dark:text-amber-300">
                      <Lock className="h-3 w-3" /> UPGRADE
                    </span>
                  ) : (
                    <StatusBadge
                      status={mod.category}
                      variant={
                        mod.category === "PEOPLE"
                          ? "indigo"
                          : mod.category === "ACADEMICS"
                            ? "emerald"
                            : mod.category === "ANALYTICS"
                              ? "amber"
                              : "neutral"
                      }
                    />
                  )}
                </div>
                <h2 className="mt-4 text-sm font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                  {mod.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {mod.desc}
                </p>
              </div>
              <div className="mt-4 flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                <span>{locked ? "Unlock Module" : "Open Module"}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Recent Platform Advisories */}
      {broadcasts.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/80 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Award className="h-4 w-4 text-amber-500" />
              Platform Advisories & Announcements
            </h3>
            <Link
              href="/school-admin/broadcasts"
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              Manage Broadcasts
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {broadcasts.slice(0, 4).map((b: any) => (
              <div
                key={b.id}
                className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5"
              >
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  {b.title}
                </p>
                <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                  {b.body || b.message}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
