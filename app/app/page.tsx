"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Award,
  BookOpen,
  Building2,
  Calendar,
  Compass,
  CreditCard,
  FileSearch,
  Flame,
  Gamepad2,
  GraduationCap,
  Lock,
  Megaphone,
  Search,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { webApiClient } from "@/lib/api/web-client";
import { learningApi } from "@/lib/api/student-social-campus.api";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { useModuleGate } from "@/hooks/useEntitlements";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";

export default function StudentPortalHomePage() {
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const { isInstitutional, isModuleLocked, guardModule } = useModuleGate();

  const isTertiary =
    isTertiaryInstitution(user?.institutionType) || Boolean(entitlements?.isTertiary);
  const isCourseRep = Boolean(user?.isCourseRep);
  const [moduleSearch, setModuleSearch] = useState("");

  const { data: stats } = useQuery({
    queryKey: ["web", "tracker", "stats"],
    queryFn: () => webApiClient.get<any>("/tracker/stats"),
  });

  const { data: readiness } = useQuery({
    queryKey: ["web", "learning", "readiness"],
    queryFn: () => learningApi.readiness(),
    enabled: Boolean(user?.id),
  });

  const { data: opportunities } = useQuery({
    queryKey: ["web", "portals", "feed"],
    queryFn: () => webApiClient.get<any>("/portals/feed?limit=4"),
  });

  const modules = [
    {
      id: "ai-tutor",
      href: "/app/ai-tutor",
      instKey: "AI_STUDY_TOOLS",
      indKey: "AI_STUDY_TOOLS",
      title: "Personal AI Tutor",
      desc: "5 study modes (Simple, Deep Dive, Quiz Me, Exam Tips) with note context & TTS",
      icon: Sparkles,
      color: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300",
      show: true,
    },
    {
      id: "academics",
      href: "/app/academics",
      instKey: "CLASS_NOTES",
      indKey: "AI_STUDY_TOOLS",
      title: "Notes, Studio & Quizzes",
      desc: "Upload PDFs/slides, generate summaries, flashcards, TTS audio & Ask Note AI",
      icon: BookOpen,
      color: "bg-violet-500/15 text-violet-600 dark:text-violet-300",
      show: true,
    },
    {
      id: "exam-tracks",
      href: "/app/exam-tracks",
      indKey: "STUDY_PLANNER",
      title: "Exam Tracks & Mocks",
      desc: isTertiary
        ? "JAMB, WAEC, NECO, Post-UTME & University syllabus drills & timed mocks"
        : "JAMB, WAEC, NECO & Post-UTME syllabus drills & timed mocks",
      icon: GraduationCap,
      color: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300",
      show: true,
    },
    {
      id: "planner",
      href: "/app/planner",
      instKey: "AI_STUDY_TOOLS",
      indKey: "STUDY_PLANNER",
      title: "Planner & Drills",
      desc: "Exam-date timetable, Pomodoro timer, daily drills & weekly report PNG",
      icon: Calendar,
      color: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-300",
      show: true,
    },
    {
      id: "past-questions",
      href: "/app/past-questions",
      indKey: "PQ_PREDICTOR",
      title: "Past Questions & AI",
      desc: !isInstitutional
        ? "Scan past papers, topic frequency & solve national exam past questions with AI"
        : isTertiary
          ? "Scan past papers, topic frequency & solve 10-year departmental PQs with AI"
          : "Scan past papers, topic frequency & solve school exam past questions with AI",
      icon: FileSearch,
      color: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
      show: true,
    },
    {
      id: "arcade",
      href: "/app/arcade",
      instKey: "GAMES_ARCADE",
      indKey: "GAMES_ARCADE",
      title: "Games Arcade",
      desc: "Speed Math, Memory Match, Scramble, Order It, 1v1 & Group Battles",
      icon: Gamepad2,
      color: "bg-pink-500/15 text-pink-600 dark:text-pink-300",
      show: true,
    },
    {
      id: "communities",
      href: "/app/communities",
      instKey: "STUDY_COMMUNITIES",
      indKey: "STUDY_COMMUNITIES",
      title: "Communities & DMs",
      desc: !isInstitutional
        ? "Public study hubs, peer DMs, voice notes & shared study packs"
        : isTertiary
          ? "Campus channels, peer DMs, voice notes & shared study packs"
          : "School channels, peer DMs, voice notes & shared study packs",
      icon: Users,
      color: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
      show: true,
    },
    {
      id: "tournaments",
      href: "/app/tournaments",
      instKey: "INTER_SCHOOL_OLYMPIADS",
      indKey: "INTER_SCHOOL_OLYMPIADS",
      title: !isInstitutional ? "National Olympiads" : "School Olympiads",
      desc: !isInstitutional
        ? "Compete in live open tournaments & earn Scholar Ladder XP"
        : "Compete in live school tournaments & earn Scholar Ladder XP",
      icon: Trophy,
      color: "bg-amber-500/15 text-amber-600 dark:text-amber-300",
      show: true,
    },
    {
      id: "elibrary",
      href: "/app/elibrary",
      instKey: "ELIBRARY_MARKETPLACE",
      indKey: "ELIBRARY_MARKETPLACE",
      title: "E-Library & Bookstore",
      desc: isTertiary
        ? "Browse textbooks & handouts, Paystack checkout & DRM reader"
        : "Browse textbooks & study guides, Paystack checkout & DRM reader",
      icon: BookOpen,
      color: "bg-sky-500/15 text-sky-600 dark:text-sky-300",
      show: true,
    },
    {
      id: "opportunities",
      href: "/app/opportunities",
      title: "Opportunities, Jobs & News",
      desc: "Curated scholarships, online jobs, grants, hackathons & education news",
      icon: Award,
      color: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
      show: true,
    },
    {
      id: "schools",
      href: "/schools",
      title: "Schools Directory",
      desc: "Explore partner institutions, review curricula & submit online admission applications",
      icon: Building2,
      color: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300",
      show: true,
    },
    {
      id: "campus-academic",
      href: "/app/campus?tab=RESULTS",
      title: "Results, Attendance & Fees",
      desc: isTertiary
        ? "Check term CGPA/grades, lecture PIN check-in & Paystack fee clearance"
        : "Check term report cards, class PIN attendance check-in & school fees",
      icon: CreditCard,
      color: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
      show: isInstitutional,
    },
    {
      id: "course-rep",
      href: "/app/campus?tab=COURSE_REP",
      instKey: "COURSE_REP_PORTAL",
      title: isCourseRep ? "Course Rep Command" : "Class Broadcasts & Slips",
      desc: "Venue broadcasts, lecture slides & digital attendance slip check-in",
      icon: Megaphone,
      color: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300",
      show: isInstitutional && isTertiary,
    },
    {
      id: "sug-hub",
      href: "/app/campus?tab=SUG",
      instKey: "SUG_GOVERNANCE",
      title: "SUG & Student Union Hub",
      desc: "Elections, live voting, welfare tickets & campus executive directory",
      icon: Compass,
      color: "bg-amber-500/15 text-amber-600 dark:text-amber-300",
      show: isInstitutional && isTertiary,
    },
  ].filter((m) => {
    if (!m.show) return false;
    const q = moduleSearch.trim().toLowerCase();
    if (!q) return true;
    return m.title.toLowerCase().includes(q) || m.desc.toLowerCase().includes(q);
  });

  const oppRows = Array.isArray(opportunities)
    ? opportunities
    : opportunities?.items || opportunities?.data || [];

  const readinessSubjects: any[] = Array.isArray(readiness?.subjects)
    ? readiness.subjects
    : [];
  // Lowest-scoring weak topic across every subject (same as the app), with its subject.
  const weakestSubject = readinessSubjects
    .flatMap((s: any) =>
      (Array.isArray(s?.weakest) ? s.weakest : []).map((w: any) => ({
        ...w,
        subjectKey: w?.subjectKey || s?.subjectKey || s?.key || "",
      })),
    )
    .sort((a: any, b: any) => (a?.score ?? 0) - (b?.score ?? 0))[0];

  return (
    <div className="space-y-6">
      {/* Strike / Academic Continuity Alert */}
      {user?.academicContinuityMode === "STRIKE_BREAK" && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <div>
            <p className="font-bold">
              {user.strikeNoticeTitle || "Academic Continuity Mode Active"}
            </p>
            <p className="mt-0.5 opacity-90">
              {user.strikeNoticeBody ||
                "Your campus has enabled Strike-Proof Continuity Mode so you can keep learning with AI Study Tools & Past Questions."}
            </p>
          </div>
        </div>
      )}

      <PortalPageHeader
        eyebrow={
          isInstitutional
            ? isTertiary
              ? "Campus Student Workspace"
              : "School Student Workspace"
            : "Independent Scholar Workspace"
        }
        title={`Welcome back, ${user?.fullName || "Scholar"}`}
        subtitle="Your StudentSpark Web & iPhone PWA is synced live with your mobile account."
        schoolName={user?.schoolName || "StudentSpark"}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/app/ai-tutor"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
            >
              <Sparkles className="h-3.5 w-3.5" /> Ask AI Tutor
            </Link>
            <Link
              href="/app/planner?tab=DRILLS"
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
            >
              <Zap className="h-3.5 w-3.5" /> 5-Min Spark Drill
            </Link>
            <Link
              href="/app/weekly-report"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold"
            >
              Weekly Report
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard
          title="Study Streak"
          value={`${stats?.currentStreak ?? stats?.streak ?? 0}d`}
          icon={Flame}
          accent="amber"
        />
        <KpiCard
          title="Total XP"
          value={Number(stats?.xp ?? stats?.totalXp ?? 0).toLocaleString()}
          icon={Award}
          accent="emerald"
        />
        <KpiCard
          title="Notes & Quizzes"
          value={`${stats?.notesCount ?? 0} / ${stats?.quizzesTaken ?? 0}`}
          subtitle={stats?.avgQuizScore ? `Avg Score: ${stats.avgQuizScore}%` : "Study analytics"}
          icon={BookOpen}
          accent="indigo"
        />
        <KpiCard
          title="Opportunities"
          value={oppRows.length}
          icon={Compass}
          accent="cyan"
        />
      </div>

      {/* Exam Readiness Card matching Mobile ReadinessHomeCard */}
      {readinessSubjects.length > 0 && (
        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold flex items-center gap-1.5">
                <GraduationCap className="h-4 w-4 text-indigo-500" />
                Exam Readiness Tracker
              </h2>
              <p className="text-[11px] text-slate-500">
                {readiness?.dueReviewCount
                  ? `${readiness.dueReviewCount} spaced-repetition items due for review`
                  : "Live mastery across your top subjects"}
              </p>
            </div>
            <Link href="/app/weekly-report" className="font-bold text-indigo-600 hover:underline">
              My progress →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {readinessSubjects.slice(0, 3).map((sub: any) => (
              <div
                key={sub.subjectKey}
                className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 p-3 space-y-1.5"
              >
                <div className="flex justify-between font-bold">
                  <span className="truncate">{sub.subject}</span>
                  <span className="text-indigo-600">{Math.round(sub.readiness ?? 0)}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full"
                    style={{ width: `${Math.min(100, sub.readiness ?? 0)}%` }}
                  />
                </div>
                <p className="text-[10px] text-slate-400">
                  {sub.topicsPractised}/{sub.syllabusTopics} syllabus topics
                </p>
              </div>
            ))}
          </div>

          {weakestSubject && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3.5 py-2">
              <span className="text-amber-900 dark:text-amber-200 font-semibold">
                Weakest spot: <strong>{weakestSubject.topic}</strong> ({Math.round(weakestSubject.score ?? 0)}%)
              </span>
              <Link
                href={`/app/planner?tab=DRILLS&topic=${encodeURIComponent(weakestSubject.topic || "")}${weakestSubject.subjectKey ? `&subject=${encodeURIComponent(weakestSubject.subjectKey)}` : ""}`}
                className="rounded-lg bg-amber-600 px-3 py-1 font-bold text-white"
              >
                Fix it →
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Role-Scoped Modules Grid */}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {isInstitutional ? "Your Study & Campus Modules" : "Your Study & Growth Modules"}
          </h2>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={moduleSearch}
                onChange={(e) => setModuleSearch(e.target.value)}
                placeholder="Search modules..."
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
            <Link
              href="/app/referrals"
              className="rounded-full bg-indigo-500/10 px-3 py-1.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/20"
            >
              Wallet &amp; Credits →
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((mod) => {
            const Icon = mod.icon;
            const gateKey = isInstitutional ? mod.instKey : mod.indKey;
            const locked = isModuleLocked(gateKey);
            const isCreditEligible = Boolean(
              !isInstitutional &&
              gateKey &&
              ["AI_STUDY_TOOLS", "STUDY_PLANNER", "PQ_PREDICTOR", "GAMES_ARCADE"].includes(gateKey),
            );
            return (
              <Link
                key={mod.id}
                id={mod.id}
                href={mod.href}
                className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 hover:border-indigo-400/70 p-5 shadow-xs transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${mod.color}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      {mod.title}
                    </h3>
                  </div>
                  {locked && (
                    isCreditEligible ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-extrabold text-indigo-700 dark:text-indigo-300">
                        CREDITS / PRO
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:text-amber-300">
                        <Lock className="h-3 w-3" /> UPGRADE
                      </span>
                    )
                  )}
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {mod.desc}
                </p>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Live Curated Opportunities Preview (Clickable links!) */}
      {oppRows.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Latest Opportunities &amp; Scholarships
            </h2>
            <Link href="/app/opportunities" className="text-xs font-bold text-indigo-600 hover:underline">
              Explore all →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {oppRows.slice(0, 4).map((opp: any) => (
              <Link
                key={opp.id}
                href="/app/opportunities"
                className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 text-xs hover:border-indigo-400 transition"
              >
                <span className="inline-block rounded-md bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                  {opp.category || "OPPORTUNITY"}
                </span>
                <p className="mt-1.5 font-bold text-slate-900 dark:text-white line-clamp-1">
                  {opp.title}
                </p>
                {opp.organization && (
                  <p className="mt-0.5 text-slate-500">{opp.organization}</p>
                )}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
