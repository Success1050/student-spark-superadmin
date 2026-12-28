"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  CalendarDays,
  Compass,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  KeyRound,
  Layers,
  Lock,
  Megaphone,
  MessageCircle,
  Pencil,
  Shield,
  ShieldCheck,
  Trophy,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { teacherPortalApi } from "@/lib/api/teacher-portal.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useModuleGate } from "@/hooks/useEntitlements";
import { StaffSignInCard } from "@/components/staff-attendance/StaffSignInCard";

export default function TeacherOverviewPage() {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const { isModuleLocked, guardModule } = useModuleGate();

  const { data: dash, isLoading } = useQuery({
    queryKey: ["web", "teacher", "dashboard"],
    queryFn: () => teacherPortalApi.dashboard(),
  });
  const { data: profile, refetch: refetchProfile } = useQuery({
    queryKey: ["web", "teacher", "profile"],
    queryFn: () => teacherPortalApi.profile(),
  });
  const { data: courses = [] } = useQuery({
    queryKey: ["web", "teacher", "courses"],
    queryFn: () => teacherPortalApi.courses(),
  });
  const { data: classes = [] } = useQuery({
    queryKey: ["web", "teacher", "classes"],
    queryFn: () => teacherPortalApi.classes(),
  });

  const isTertiary = Boolean(
    entitlements?.isTertiary ??
      isTertiaryInstitution(
        profile?.school?.institutionType || user?.institutionType,
      ),
  );
  const educatorLabel = isTertiary ? "Lecturer" : "Teacher";

  const [selectedClassFilterId, setSelectedClassFilterId] =
    useState<string>("ALL");
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editSpec, setEditSpec] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (profile && editOpen) {
      setEditTitle(profile.title || "");
      setEditSpec(profile.specialization || "");
    }
  }, [profile, editOpen]);

  const formClassIds = useMemo(
    () =>
      new Set<string>(
        (classes as any[])
          .filter((c) => c.isFormTeacher || c.canMarkClassAttendance)
          .map((c) => c.id),
      ),
    [classes],
  );

  const filteredCourses = useMemo(() => {
    if (selectedClassFilterId === "ALL") return courses;
    return courses.filter((c: any) => c.classId === selectedClassFilterId);
  }, [courses, selectedClassFilterId]);

  const displayName = useMemo(() => {
    const rawTitle = String(profile?.title || "").trim();
    const rawName = String(
      profile?.user?.fullName || user?.fullName || educatorLabel,
    ).trim();
    if (rawTitle && !rawName.toLowerCase().startsWith(rawTitle.toLowerCase())) {
      return `${rawTitle} ${rawName}`;
    }
    return rawName;
  }, [profile, user?.fullName, educatorLabel]);

  const workspaces = [
    {
      href: "/teacher/roster",
      title: isTertiary
        ? "Course Roster & Student Records"
        : "Class Roster & Student Records",
      desc: "Inspect enrolled students, guardians, grades, attendance & fee status.",
      icon: Users,
      color: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
    },
    {
      href: "/teacher/attendance",
      moduleKey: "ATTENDANCE",
      // PIN check-in is tertiary-only (non-tertiary students don't bring phones to school)
      title: isTertiary ? "Smart Attendance & PINs" : "Class Attendance",
      desc: isTertiary
        ? "Generate 4-digit lecture check-in PINs, run roll call & export Excel registers."
        : "Record daily class roll call, calendar views & export attendance sheets.",
      icon: KeyRound,
      color: "bg-cyan-50 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-300",
    },
    {
      href: "/teacher/gradebook",
      moduleKey: "AUTO_GRADING_REPORT_CARDS",
      title: isTertiary ? "Course Gradebook" : "Subject Gradebook",
      desc: "Enter validated CA/Exam scores, import CBT results & compute class ranks.",
      icon: FileSpreadsheet,
      color: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
    },
    {
      href: "/teacher/live-rankings",
      title: "Live Academic Standings",
      desc: "Real-time class, combined cohort & subject leaderboard via WebSockets.",
      icon: Trophy,
      color: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
    },
    {
      href: "/teacher/cbt",
      moduleKey: "CBT_ASSESSMENTS",
      title: "CBT Assessments & AI Quiz",
      desc: "Author timed CBT tests, AI-generate MCQs from notes & view submissions.",
      icon: GraduationCap,
      color: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
    },
    {
      href: "/teacher/exam-papers",
      moduleKey: "EXAM_PAPER_GENERATOR",
      title: "Exam Papers",
      desc: "Let AI write exam or test questions from your notes, then send to your school admin for approval.",
      icon: FileText,
      color: "bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300",
    },
    {
      href: "/teacher/notes",
      moduleKey: "CLASS_NOTES",
      title: isTertiary
        ? "Notes, Schemes & Royalties"
        : "Lesson Notes & Scheme Studio",
      desc: isTertiary
        ? "Publish lecture handouts, AI-draft notes, weekly schemes & NUBAN royalties."
        : "Manage weekly Schemes of Work, generate AI notes & share class handouts.",
      icon: BookOpen,
      color: "bg-pink-50 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300",
    },
    ...(!isTertiary
      ? [
          {
            href: "/teacher/traits",
            moduleKey: "PARENT_TERMINAL_REPORTS",
            title: "Behavioral Traits & Remarks",
            desc: "Tick affective & psychomotor trait ratings and sync attendance counts.",
            icon: UserCheck,
            color:
              "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
          },
        ]
      : []),
    ...(classes.length > 0
      ? [
          {
            href: "/teacher/promotions",
            moduleKey: "PROMOTIONS_ENGINE",
            title: "1-Tap Class Promotion Review",
            desc: "Review auto-tagged class averages, flag repeaters & confirm for rollover.",
            icon: ArrowUpRight,
            color:
              "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
          },
        ]
      : []),
    {
      href: "/teacher/elibrary",
      moduleKey: "ELIBRARY_MARKETPLACE",
      title: "E-Library Course Shelf",
      desc: "Browse institutional & global textbooks, publish manuals & launch DRM reader.",
      icon: Layers,
      color: "bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-300",
    },
    {
      href: "/teacher/communities",
      moduleKey: "STUDY_COMMUNITIES",
      title: "Campus Channels & Study Chats",
      desc: "Post class/dept announcements, mentor scholars & reply to 1v1 study DMs.",
      icon: MessageCircle,
      color: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
    },
    {
      href: "/teacher/tournaments",
      moduleKey: "INTER_SCHOOL_OLYMPIADS",
      title: "Inter-School Olympiads",
      desc: "Follow school Olympiad standings, cheer teammates & inspect live brackets.",
      icon: Trophy,
      color: "bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300",
    },
    {
      href: "/teacher/opportunities",
      moduleKey: "INSTITUTION_VACANCIES",
      title: "Opportunities & Staff Vacancies",
      desc: "Browse verified grants, fellowships, academic events & staff openings.",
      icon: Award,
      color: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
    },
    {
      href: "/teacher/referrals",
      title: "Refer & Earn Commission",
      desc: "Share your educator invite code, track signups & withdraw to NUBAN bank.",
      icon: Wallet,
      color: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
    },
    {
      href: "/teacher/academic-calendar",
      title: "Academic Calendar & Breaks",
      desc: "Inspect term dates, resumption schedule, mid-term breaks & holidays.",
      icon: CalendarDays,
      color: "bg-purple-50 text-purple-600 dark:bg-purple-500/15 dark:text-purple-300",
    },
    ...(isTertiary
      ? [
          {
            href: "/teacher/course-rep",
            moduleKey: "COURSE_REP_PORTAL",
            title: "Course Rep & Venue Hub",
            desc: "Delegate Course Reps, broadcast lecture hall updates & share slides.",
            icon: Megaphone,
            color:
              "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
          },
          {
            href: "/teacher/departmental-pq",
            moduleKey: "COURSE_REP_PORTAL",
            title: "Departmental Past Questions",
            desc: "Upload 10-yr past papers, generate AI workings & mark Lecturer Verified.",
            icon: Compass,
            color:
              "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300",
          },
          {
            href: "/teacher/sug-hub",
            moduleKey: "SUG_GOVERNANCE",
            title: "SUG Governance & Elections",
            desc: "Watch live SUG election polls & view union bulletins.",
            icon: Shield,
            color:
              "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PortalPageHeader
        eyebrow={`${educatorLabel} Command Workspace`}
        title={`Welcome, ${displayName}`}
        subtitle={`${user?.schoolName || "Institution"}${profile?.specialization ? ` · ${profile.specialization}` : ""} · Manage classes, roll calls, grades, E-Library & communities`}
        schoolName={user?.schoolName}
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Pencil className="h-3.5 w-3.5 text-indigo-500" /> Edit Profile
            </button>
            <Link
              href="/teacher/attendance"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white"
            >
              <KeyRound className="h-3.5 w-3.5" /> Take Attendance
            </Link>
            <Link
              data-tour="teacher-open-gradebook"
              href="/teacher/gradebook"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" /> Open
              Gradebook
            </Link>
          </div>
        }
      />

      {user?.schoolId ? <StaffSignInCard /> : null}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard
          title={isTertiary ? "Assigned Courses" : "Assigned Subjects"}
          value={isLoading ? "—" : (dash?.stats?.coursesCount ?? courses.length)}
          icon={BookOpen}
          accent="indigo"
        />
        <KpiCard
          title="Enrolled Students"
          value={isLoading ? "—" : (dash?.stats?.studentsCount ?? 0)}
          icon={Users}
          accent="cyan"
        />
        <KpiCard
          title="Notes Shared"
          value={isLoading ? "—" : (dash?.stats?.notesCount ?? 0)}
          icon={Wallet}
          accent="emerald"
        />
        <KpiCard
          title="Active CBTs"
          value={isLoading ? "—" : (dash?.stats?.cbtCount ?? 0)}
          icon={GraduationCap}
          accent="amber"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {workspaces.map((w: any) => {
          const Icon = w.icon;
          const locked = isModuleLocked(w.moduleKey);
          return (
            <Link
              key={w.href}
              href={w.href}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md p-5 shadow-xs transition-all"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${w.color}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  {locked && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-800 dark:text-amber-300">
                      <Lock className="h-3 w-3" /> UPGRADE
                    </span>
                  )}
                </div>
                <h2 className="mt-3 text-sm font-bold group-hover:text-indigo-600">
                  {w.title}
                </h2>
                <p className="mt-1 text-xs text-slate-500">{w.desc}</p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-indigo-600">
                <span>{locked ? "Locked · Request Renewal" : "Open"}</span>{" "}
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </Link>
          );
        })}
      </div>

      {courses.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-extrabold">
              My Assigned {isTertiary ? "Courses" : "Subjects"} ({filteredCourses.length})
            </h3>
            {classes.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedClassFilterId("ALL")}
                  className={`rounded-full px-3 py-1 font-bold cursor-pointer ${
                    selectedClassFilterId === "ALL"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  All Classes ({courses.length})
                </button>
                {(classes as any[]).map((cls) => (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => setSelectedClassFilterId(cls.id)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-bold cursor-pointer ${
                      selectedClassFilterId === cls.id
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {cls.isFormTeacher && (
                      <ShieldCheck className="h-3 w-3 text-emerald-500" />
                    )}
                    {cls.name}
                    {cls.isFormTeacher ? " · Form" : ""}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {filteredCourses.map((c: any) => (
              <div
                key={c.id}
                className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge status={c.courseCode} variant="indigo" />
                  <div className="flex items-center gap-1.5">
                    {!isTertiary && formClassIds.has(c.classId) && (
                      <StatusBadge status="Form Teacher" variant="emerald" />
                    )}
                    <span className="text-[11px] font-semibold text-slate-500">
                      {c.className}
                    </span>
                  </div>
                </div>
                <p className="font-bold text-sm">{c.name}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                  <span>
                    {c.enrolledStudentsCount ?? 0} students · {c.creditUnits ?? 2}{" "}
                    {isTertiary ? "Units" : "Periods/Wk"}
                  </span>
                  <Link
                    href="/teacher/attendance"
                    className="font-bold text-indigo-600 hover:underline"
                  >
                    Roll Call →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Edit Educator Profile Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/75"
            onClick={() => setEditOpen(false)}
          />
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingProfile(true);
              try {
                await teacherPortalApi.updateProfile({
                  title: editTitle.trim(),
                  specialization: editSpec.trim(),
                });
                toast.success("Educator profile updated!");
                setEditOpen(false);
                await refetchProfile();
                await queryClient.invalidateQueries({
                  queryKey: ["web", "teacher"],
                });
              } catch (err) {
                toast.error(extractWebApiError(err));
              } finally {
                setSavingProfile(false);
              }
            }}
            className="relative z-10 w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold">
                Edit {educatorLabel} Profile
              </h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="font-bold text-slate-600 dark:text-slate-300">
                Academic Title (e.g., Mr., Mrs., Dr., Prof.)
              </label>
              <input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="e.g. Mr. or Senior Lecturer"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div className="space-y-1.5">
              <label className="font-bold text-slate-600 dark:text-slate-300">
                Field / Specialization
              </label>
              <input
                value={editSpec}
                onChange={(e) => setEditSpec(e.target.value)}
                placeholder="e.g. Physics, Applied Mathematics"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {savingProfile ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
