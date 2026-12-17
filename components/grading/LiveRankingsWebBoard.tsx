"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { io, Socket } from "socket.io-client";
import {
  Activity,
  Award,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronUp,
  Layers,
  PauseCircle,
  Radio,
  RefreshCw,
  Search,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { WEB_WS_BASE_URL } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { UserAvatar } from "@/components/ui/Avatars";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTableSkeleton, EmptyState } from "@/components/ui/DataState";
import { ClosedTermBanner } from "@/components/ui/ClosedTermBanner";

export type LiveRankingScope =
  | "CLASS"
  | "COMBINED_CLASS"
  | "SUBJECT"
  | "DEPARTMENT"
  | "FACULTY"
  | "SCHOOL"
  | "SCHOOL_TOP_10";

export type LiveRankingMetricMode = "SEMESTER_GPA" | "CUMULATIVE_CGPA";

export interface LiveRankingSubjectScore {
  subjectId: string;
  courseCode: string;
  name: string;
  score: number;
  letterGrade: string;
}

export interface LiveRankingRow {
  rank: number | null;
  ordinal: string;
  previousRank: number | null;
  rankDelta: number;
  isNew: boolean;
  studentId: string;
  fullName: string;
  matricOrAdmissionNo: string;
  avatarUrl: string | null;
  classId: string;
  className: string;
  levelCode: string | null;
  combinedKey: string;
  combinedLabel: string;
  departmentName: string | null;
  unitName: string | null;
  averageScore: number;
  totalPoints: number;
  gpa: number;
  cgpa: number;
  gpaScaleMax: number;
  totalUnits: number;
  cumulativeUnits: number;
  gradedSubjectsCount: number;
  enrolledSubjectsCount: number;
  cumulativeGradedCount: number;
  rating: number;
  letterGrade: string;
  bestSubject: { courseCode: string; name: string; score: number } | null;
  subjectScores?: LiveRankingSubjectScore[];
  latestUpdatedAt: string | null;
  isMe: boolean;
}

export interface LiveRankingUpdateEvent {
  schoolId: string;
  termId: string;
  termName?: string;
  sessionName?: string;
  eventType:
    | "GRADES_SAVED"
    | "CBT_IMPORTED"
    | "RESULTS_PUBLISHED"
    | "CONFIG_UPDATED";
  subjectId?: string;
  subjectName?: string;
  classId?: string;
  className?: string;
  combinedKey?: string;
  combinedLabel?: string;
  updatedCount?: number;
  summaryText: string;
  movers: Array<{
    studentId: string;
    fullName: string;
    avatarUrl?: string | null;
    className: string;
    newRank: number;
    previousRank: number | null;
    rankDelta: number;
    averageScore: number;
    gpa: number;
  }>;
  updatedAt: string;
}

const STAGE_LABELS: Record<string, string> = {
  ALL: "All Levels",
  CRECHE: "Creche",
  NURSERY: "Nursery / KG",
  PRIMARY: "Primary",
  JUNIOR_SEC: "JSS",
  SENIOR_SEC: "SSS",
  POLYTECHNIC: "Polytechnic",
  UNIVERSITY: "University",
};

function getRatingClasses(rating: number): string {
  if (rating >= 8.5) return "bg-sky-500 text-white";
  if (rating >= 7.0) return "bg-emerald-500 text-white";
  if (rating >= 5.5) return "bg-amber-500 text-white";
  if (rating > 0) return "bg-rose-500 text-white";
  return "bg-slate-400 text-white";
}

function getZoneBorder(row: LiveRankingRow): string {
  if (row.rank === 1) return "border-l-4 border-l-amber-400";
  if (row.rank !== null && row.rank <= 3) return "border-l-4 border-l-emerald-500";
  if (row.rank !== null && row.rank <= 10) return "border-l-4 border-l-indigo-500";
  if (row.gradedSubjectsCount > 0 && row.averageScore < 40)
    return "border-l-4 border-l-rose-500";
  return "border-l-4 border-l-transparent";
}

function isRecentlyUpdated(iso?: string | null): boolean {
  if (!iso) return false;
  return Date.now() - new Date(iso).getTime() < 3 * 60 * 1000;
}

function ScopeIcon({ name }: { name: string }) {
  switch (name) {
    case "people":
      return <Users className="h-3.5 w-3.5" />;
    case "layers":
      return <Layers className="h-3.5 w-3.5" />;
    case "book":
      return <BookOpen className="h-3.5 w-3.5" />;
    case "business":
      return <Building2 className="h-3.5 w-3.5" />;
    case "trophy":
    default:
      return <Trophy className="h-3.5 w-3.5" />;
  }
}

interface LiveRankingsWebBoardProps {
  role: "TEACHER" | "SCHOOL_ADMIN";
  backHref: string;
}

export function LiveRankingsWebBoard({
  role,
  backHref,
}: LiveRankingsWebBoardProps) {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const accessToken = useWebAuthStore((s) => s.accessToken);
  const activeSchoolId = useWebAuthStore((s) => s.activeSchoolId);
  const schoolId = activeSchoolId || user?.schoolId || "";

  const [scope, setScope] = useState<LiveRankingScope>("CLASS");
  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [selectedCombinedKey, setSelectedCombinedKey] = useState<string>("");
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");
  const [selectedDeptId, setSelectedDeptId] = useState<string>("");
  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [metricMode, setMetricMode] =
    useState<LiveRankingMetricMode>("SEMESTER_GPA");
  const [selectedLevelCode, setSelectedLevelCode] = useState<string>("ALL");
  const [stageFilter, setStageFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [perfFilter, setPerfFilter] = useState<
    "ALL" | "TOP_10" | "PASSED" | "AT_RISK"
  >("ALL");
  const [subjectClassFilter, setSubjectClassFilter] = useState<string>("ALL");
  const [liveEnabled, setLiveEnabled] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);
  const [liveFlash, setLiveFlash] = useState<LiveRankingUpdateEvent | null>(
    null,
  );

  const queryParams = useMemo(
    () => ({
      scope,
      termId: selectedTermId || undefined,
      classId: scope === "CLASS" ? selectedClassId || undefined : undefined,
      combinedKey:
        scope === "COMBINED_CLASS"
          ? selectedCombinedKey || undefined
          : undefined,
      subjectId:
        scope === "SUBJECT" ? selectedSubjectId || undefined : undefined,
      departmentId:
        scope === "DEPARTMENT" || scope === "FACULTY"
          ? selectedDeptId || undefined
          : undefined,
      unitId:
        scope === "FACULTY" || scope === "DEPARTMENT"
          ? selectedUnitId || undefined
          : undefined,
      metricMode,
      levelCode:
        selectedLevelCode !== "ALL" &&
        (scope === "FACULTY" ||
          scope === "DEPARTMENT" ||
          scope === "SCHOOL" ||
          scope === "SCHOOL_TOP_10")
          ? selectedLevelCode
          : undefined,
    }),
    [
      scope,
      selectedTermId,
      selectedClassId,
      selectedCombinedKey,
      selectedSubjectId,
      selectedDeptId,
      selectedUnitId,
      metricMode,
      selectedLevelCode,
    ],
  );

  const queryKey = useMemo(
    () => ["web", "live-rankings", schoolId, role, queryParams],
    [schoolId, role, queryParams],
  );

  const { data, isLoading, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey,
    queryFn: () => schoolAdminPortalApi.liveRankings(schoolId, queryParams),
    enabled: Boolean(schoolId),
    refetchInterval: liveEnabled && !socketConnected ? 12000 : false,
  });

  // Real-time WebSocket connection (/live-rankings) matching mobile LiveRankingsView
  useEffect(() => {
    if (!schoolId || !liveEnabled) {
      setSocketConnected(false);
      return;
    }

    let mounted = true;
    let flashTimer: ReturnType<typeof setTimeout> | null = null;

    const sock: Socket = io(`${WEB_WS_BASE_URL}/live-rankings`, {
      auth: { token: accessToken || undefined, schoolId },
      query: { schoolId },
      transports: ["websocket", "polling"],
    });

    const joinSchoolRoom = () => {
      if (!mounted) return;
      setSocketConnected(true);
      sock.emit("watch", { schoolId });
    };

    const handleDisconnect = () => {
      if (mounted) setSocketConnected(false);
    };

    const handleLiveUpdate = (event: LiveRankingUpdateEvent) => {
      if (!mounted || event.schoolId !== schoolId) return;
      setLiveFlash(event);
      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(() => {
        if (mounted) setLiveFlash(null);
      }, 15000);
      void queryClient.invalidateQueries({
        queryKey: ["web", "live-rankings", schoolId],
      });
      void refetch();
    };

    if (sock.connected) {
      joinSchoolRoom();
    } else {
      sock.emit("watch", { schoolId });
    }

    sock.on("connect", joinSchoolRoom);
    sock.on("disconnect", handleDisconnect);
    sock.on("ranking:live_update", handleLiveUpdate);

    return () => {
      mounted = false;
      if (flashTimer) clearTimeout(flashTimer);
      sock.off("connect", joinSchoolRoom);
      sock.off("disconnect", handleDisconnect);
      sock.off("ranking:live_update", handleLiveUpdate);
      sock.disconnect();
    };
  }, [schoolId, accessToken, liveEnabled, queryClient, refetch]);

  const isTertiary = Boolean(data?.school?.isTertiary);
  const isCgpaMode =
    isTertiary && scope !== "SUBJECT" && metricMode === "CUMULATIVE_CGPA";

  const teacherClassCount: number =
    data?.availableScopes?.classes?.length ?? 0;

  const roleTabs = useMemo<
    Array<{ key: LiveRankingScope; label: string; icon: string }>
  >(() => {
    if (isCgpaMode) {
      if (role === "TEACHER") {
        return [
          {
            key: "DEPARTMENT",
            label: "My Dept CGPA (All Levels)",
            icon: "business",
          },
        ];
      }
      return [
        { key: "SCHOOL", label: "All Faculties (Sorted)", icon: "trophy" },
        { key: "FACULTY", label: "By Faculty", icon: "business" },
        { key: "DEPARTMENT", label: "By Department", icon: "business" },
      ];
    }

    if (role === "TEACHER") {
      if (isTertiary) {
        return [
          { key: "CLASS", label: "Assigned Levels", icon: "people" },
          {
            key: "DEPARTMENT",
            label: "My Dept (All Levels)",
            icon: "business",
          },
          { key: "SUBJECT", label: "My Courses", icon: "book" },
        ];
      }
      return [
        {
          key: "CLASS",
          label: teacherClassCount === 1 ? "My Class" : "My Classes",
          icon: "people",
        },
        { key: "COMBINED_CLASS", label: "Combined Class", icon: "layers" },
        { key: "SUBJECT", label: "Subject", icon: "book" },
        { key: "SCHOOL_TOP_10", label: "School Top 10", icon: "trophy" },
        { key: "SCHOOL", label: "Full School", icon: "trophy" },
      ];
    }

    if (isTertiary) {
      return [
        { key: "SCHOOL", label: "All Faculties (Sorted)", icon: "trophy" },
        { key: "FACULTY", label: "By Faculty", icon: "business" },
        { key: "DEPARTMENT", label: "By Department", icon: "business" },
        { key: "COMBINED_CLASS", label: "Same Level (Campus)", icon: "layers" },
        { key: "SUBJECT", label: "Courses", icon: "book" },
      ];
    }

    const adminTabs: Array<{
      key: LiveRankingScope;
      label: string;
      icon: string;
    }> = [
      { key: "CLASS", label: "Classes / Arms", icon: "people" },
      { key: "COMBINED_CLASS", label: "Combined Levels", icon: "layers" },
      { key: "SUBJECT", label: "Subjects", icon: "book" },
      { key: "SCHOOL", label: "Overall School", icon: "trophy" },
    ];
    if ((data?.availableScopes?.departments?.length ?? 0) > 0) {
      adminTabs.push({
        key: "DEPARTMENT",
        label: "Departments",
        icon: "business",
      });
    }
    if ((data?.availableScopes?.faculties?.length ?? 0) > 0) {
      adminTabs.push({ key: "FACULTY", label: "Sections", icon: "business" });
    }
    return adminTabs;
  }, [
    role,
    isTertiary,
    isCgpaMode,
    teacherClassCount,
    data?.availableScopes?.departments?.length,
    data?.availableScopes?.faculties?.length,
  ]);

  const availableClasses: any[] = data?.availableScopes?.classes || [];
  const allCombined: any[] = data?.availableScopes?.combinedClasses || [];
  const availableSubjects: any[] = data?.availableScopes?.subjects || [];
  const availableDepts: any[] = data?.availableScopes?.departments || [];
  const availableFaculties: any[] = data?.availableScopes?.faculties || [];
  const availableLevels: string[] = data?.availableScopes?.levels || [];
  const termsList: any[] = data?.terms || [];

  const availableStages = useMemo(() => {
    const set = new Set<string>(["ALL"]);
    allCombined.forEach((c) => {
      if (c.stage) set.add(c.stage);
    });
    return Array.from(set);
  }, [allCombined]);

  const combinedOptions = useMemo(() => {
    if (stageFilter === "ALL") return allCombined;
    return allCombined.filter((c) => c.stage === stageFilter);
  }, [allCombined, stageFilter]);

  const subjectClassFilters = useMemo(() => {
    const set = new Set<string>(["ALL"]);
    availableSubjects.forEach((s) => {
      if (s.className) set.add(s.className);
    });
    return Array.from(set);
  }, [availableSubjects]);

  const filteredSubjectOptions = useMemo(() => {
    if (subjectClassFilter === "ALL") return availableSubjects;
    return availableSubjects.filter((s) => s.className === subjectClassFilter);
  }, [availableSubjects, subjectClassFilter]);

  const rowMatchesFilter = useCallback(
    (r: LiveRankingRow) => {
      const q = searchQuery.trim().toLowerCase();
      if (perfFilter === "TOP_10" && (r.rank === null || r.rank > 10)) {
        return false;
      }
      if (
        perfFilter === "PASSED" &&
        (r.gradedSubjectsCount === 0 || r.averageScore < 40)
      ) {
        return false;
      }
      if (
        perfFilter === "AT_RISK" &&
        (r.gradedSubjectsCount === 0 || r.averageScore >= 40)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        (r.fullName || "").toLowerCase().includes(q) ||
        (r.matricOrAdmissionNo || "").toLowerCase().includes(q) ||
        (r.className || "").toLowerCase().includes(q) ||
        (r.departmentName || "").toLowerCase().includes(q) ||
        (r.unitName || "").toLowerCase().includes(q)
      );
    },
    [searchQuery, perfFilter],
  );

  const rawStandings: LiveRankingRow[] = data?.standings || [];
  const filteredStandings = useMemo(
    () => rawStandings.filter(rowMatchesFilter),
    [rawStandings, rowMatchesFilter],
  );

  const filteredGroupedSections = useMemo(
    () =>
      ((data?.groupedSections || []) as any[])
        .map((sec) => ({
          ...sec,
          rows: (sec.rows || []).filter(rowMatchesFilter),
        }))
        .filter((sec) => sec.rows.length > 0),
    [data?.groupedSections, rowMatchesFilter],
  );

  const showGroupedTertiaryView =
    isTertiary &&
    (scope === "SCHOOL" || scope === "FACULTY" || scope === "DEPARTMENT") &&
    (data?.groupedSections?.length ?? 0) > 0;

  const podium: LiveRankingRow[] = data?.podium || [];
  const summary = data?.summary || {};
  const activeClassId =
    selectedClassId || data?.activeClassId || availableClasses[0]?.id || "";
  const activeClass = availableClasses.find((c) => c.id === activeClassId);
  const activeClassIsEmpty =
    scope === "CLASS" &&
    Boolean(data) &&
    !isPlaceholderData &&
    (activeClass
      ? activeClass.studentCount === 0
      : rawStandings.length === 0 && (summary.totalParticipants ?? 0) === 0);
  const otherClassesHaveStudents = availableClasses.some(
    (c) => c.id !== activeClassId && (c.studentCount ?? 0) > 0,
  );
  const activeCombinedKey =
    selectedCombinedKey || allCombined[0]?.key || "";
  const activeSubjectId =
    selectedSubjectId ||
    filteredSubjectOptions[0]?.id ||
    availableSubjects[0]?.id ||
    "";

  const renderRowsTable = (rows: LiveRankingRow[], sectionTitle?: string) => (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
      {sectionTitle && (
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950 px-4 py-2.5 flex items-center justify-between">
          <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
            {sectionTitle}
          </span>
          <span className="text-[11px] font-semibold text-slate-500">
            {rows.length} student(s)
          </span>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950 text-[11px] uppercase text-slate-500">
            <tr>
              <th className="p-3.5 w-16">Rank</th>
              <th className="p-3.5 w-16">Move</th>
              <th className="p-3.5">Student / Class</th>
              <th className="p-3.5">
                {scope === "SUBJECT"
                  ? "Subject Score & Grade"
                  : isTertiary
                    ? "Course Scores Breakdown"
                    : "Subject Scores Breakdown"}
              </th>
              <th className="p-3.5 text-right">Total Pts</th>
              <th className="p-3.5 text-right">Average</th>
              {isTertiary && scope !== "SUBJECT" && (
                <th className="p-3.5 text-right">
                  {isCgpaMode ? "CGPA" : "GPA"}
                </th>
              )}
              <th className="p-3.5 text-center w-16">Rating</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row, idx) => {
              const avg = Number(row.averageScore ?? 0);
              const totalPts = Number(row.totalPoints ?? 0);
              const rating = Number(row.rating ?? 0);
              const fresh = isRecentlyUpdated(row.latestUpdatedAt);
              const subjects = row.subjectScores || [];

              return (
                <tr
                  key={`${row.studentId}-${row.classId}-${idx}`}
                  className={`${getZoneBorder(row)} ${
                    fresh
                      ? "bg-emerald-50/60 dark:bg-emerald-950/20"
                      : "hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  } transition-colors`}
                >
                  <td className="p-3.5 font-extrabold">
                    <span
                      className={
                        row.rank === 1
                          ? "text-amber-500 text-sm"
                          : row.rank !== null && row.rank <= 3
                            ? "text-emerald-600 text-sm"
                            : "text-slate-700 dark:text-slate-200"
                      }
                    >
                      {row.ordinal !== "—"
                        ? row.ordinal
                        : row.rank
                          ? `#${row.rank}`
                          : "Wait"}
                    </span>
                  </td>

                  <td className="p-3.5">
                    {row.isNew ? (
                      <span className="inline-flex rounded-md bg-emerald-100 dark:bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                        NEW
                      </span>
                    ) : row.rankDelta > 0 ? (
                      <span className="inline-flex items-center gap-0.5 font-bold text-emerald-600">
                        <ChevronUp className="h-3.5 w-3.5" />
                        {row.rankDelta}
                      </span>
                    ) : row.rankDelta < 0 ? (
                      <span className="inline-flex items-center gap-0.5 font-bold text-rose-500">
                        <ChevronDown className="h-3.5 w-3.5" />
                        {Math.abs(row.rankDelta)}
                      </span>
                    ) : (
                      <span className="text-slate-400">•</span>
                    )}
                  </td>

                  <td className="p-3.5">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        avatarUrl={row.avatarUrl}
                        name={row.fullName}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="font-bold text-slate-900 dark:text-white truncate">
                            {row.fullName}
                          </p>
                          {fresh && (
                            <span
                              title="Updated just now"
                              className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0"
                            />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">
                          <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                            {row.className}
                          </span>
                          {row.matricOrAdmissionNo &&
                          row.matricOrAdmissionNo !== "—"
                            ? ` · ${row.matricOrAdmissionNo}`
                            : ""}
                          {row.departmentName && isTertiary
                            ? ` · ${row.departmentName}`
                            : ""}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="p-3.5">
                    {row.gradedSubjectsCount === 0 ? (
                      <span className="text-[11px] italic text-slate-400">
                        Awaiting grade entry
                      </span>
                    ) : subjects.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {subjects.map((sub, sIdx) => (
                          <span
                            key={`${sub.subjectId || sub.courseCode}-${sIdx}`}
                            title={sub.name}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-0.5 font-mono text-[11px]"
                          >
                            <span className="font-bold text-slate-600 dark:text-slate-300">
                              {sub.courseCode}
                            </span>
                            <span className="font-extrabold text-indigo-600 dark:text-indigo-400">
                              {sub.score}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400">
                              ({sub.letterGrade})
                            </span>
                          </span>
                        ))}
                      </div>
                    ) : row.bestSubject ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px]">
                        <Award className="h-3 w-3 text-amber-500" />
                        Top: <strong>{row.bestSubject.courseCode}</strong> (
                        {row.bestSubject.score})
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        {row.gradedSubjectsCount}/
                        {Math.max(
                          row.gradedSubjectsCount,
                          row.enrolledSubjectsCount,
                        )}{" "}
                        graded
                      </span>
                    )}
                  </td>

                  <td className="p-3.5 text-right font-mono font-bold text-slate-700 dark:text-slate-200">
                    {row.gradedSubjectsCount > 0 ? (
                      <div>
                        <p>{totalPts.toFixed(totalPts % 1 === 0 ? 0 : 1)}</p>
                        {scope !== "SUBJECT" && (
                          <p className="text-[10px] font-normal text-slate-400">
                            /{row.gradedSubjectsCount * 100} ({row.gradedSubjectsCount}/
                            {Math.max(
                              row.gradedSubjectsCount,
                              row.enrolledSubjectsCount,
                            )}{" "}
                            {isTertiary ? "crse" : "subj"})
                          </p>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>

                  <td className="p-3.5 text-right font-extrabold">
                    {row.gradedSubjectsCount > 0 ? (
                      <span
                        className={
                          avg >= 70
                            ? "text-emerald-600"
                            : avg >= 40
                              ? "text-indigo-600 dark:text-indigo-400"
                              : "text-rose-500"
                        }
                      >
                        {avg.toFixed(1)}%
                      </span>
                    ) : (
                      <span className="text-slate-400 font-normal">Wait</span>
                    )}
                  </td>

                  {isTertiary && scope !== "SUBJECT" && (
                    <td className="p-3.5 text-right font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      {row.gradedSubjectsCount > 0
                        ? Number(
                            isCgpaMode ? (row.cgpa ?? row.gpa) : (row.gpa ?? 0),
                          ).toFixed(2)
                        : "—"}
                    </td>
                  )}

                  <td className="p-3.5 text-center">
                    <span
                      className={`inline-flex min-w-[2.2rem] justify-center rounded-lg px-2 py-0.5 font-mono text-[11px] font-extrabold ${getRatingClasses(
                        row.gradedSubjectsCount > 0 ? rating : 0,
                      )}`}
                    >
                      {row.gradedSubjectsCount > 0 ? rating.toFixed(1) : "—"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <PortalPageHeader
        backHref={backHref}
        eyebrow={data?.school?.name || "Live Academic Standings"}
        title={data?.scopeTitle || "Live Academic Rankings"}
        subtitle={
          isCgpaMode
            ? "Cumulative CGPA across all semesters"
            : data?.term
              ? `${data.term.name} (${data.term.sessionName}) · ${data?.scopeSubtitle || "Real-time academic standings"}`
              : "Real-time class, combined cohort & subject standings synchronized via WebSockets."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!isCgpaMode && termsList.length > 1 && (
              <select
                value={selectedTermId || data?.term?.id || ""}
                onChange={(e) => setSelectedTermId(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
              >
                {termsList.map((t: any) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.sessionName}
                    {t.isCurrent ? " (Current)" : ""}
                    {t.isClosed ? " (Closed)" : ""}
                  </option>
                ))}
              </select>
            )}

            {isTertiary && scope !== "SUBJECT" && (
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-bold">
                {(
                  [
                    { key: "SEMESTER_GPA", label: "Semester GPA" },
                    { key: "CUMULATIVE_CGPA", label: "Cumulative CGPA" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setMetricMode(opt.key);
                      setSelectedLevelCode("ALL");
                      if (opt.key === "CUMULATIVE_CGPA") {
                        setScope(role === "TEACHER" ? "DEPARTMENT" : "SCHOOL");
                      } else if (role === "TEACHER") {
                        setScope("CLASS");
                      }
                    }}
                    className={`rounded-lg px-3 py-1.5 transition ${
                      metricMode === opt.key
                        ? "bg-white dark:bg-slate-900 text-indigo-600 shadow-xs"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setLiveEnabled((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                liveEnabled
                  ? socketConnected
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                  : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
              title="Toggle real-time WebSocket auto-refresh"
            >
              {liveEnabled ? (
                <>
                  <Radio
                    className={`h-3.5 w-3.5 ${
                      socketConnected ? "animate-pulse text-emerald-500" : ""
                    }`}
                  />
                  {socketConnected ? "LIVE (WS)" : "SYNCING"}
                </>
              ) : (
                <>
                  <PauseCircle className="h-3.5 w-3.5" />
                  PAUSED
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void refetch()}
              disabled={isFetching}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>
        }
      />

      {!isCgpaMode &&
        Boolean(
          data?.term?.isClosed ||
            termsList.find((t: { id: string }) => t.id === (selectedTermId || data?.term?.id))?.isClosed,
        ) && (
          <ClosedTermBanner
            termName={data?.term?.name}
            sessionName={data?.term?.sessionName}
            isAdmin={role === "SCHOOL_ADMIN"}
          />
        )}

      {/* Live Flash Update Banner (SofaScore ticker) */}
      {liveFlash && (
        <div className="rounded-2xl border border-emerald-300 dark:border-emerald-700/60 bg-emerald-600 text-white px-4 py-3 flex items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <span className="shrink-0 rounded-lg bg-white/20 px-2 py-1 text-[10px] font-black tracking-wider uppercase">
              LIVE UPDATE
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold">
                {liveFlash.summaryText}
              </p>
              {liveFlash.movers?.[0] && (
                <p className="truncate text-[11px] text-emerald-100">
                  Leader: {liveFlash.movers[0].fullName} (#
                  {liveFlash.movers[0].newRank}
                  {liveFlash.movers[0].rankDelta > 0
                    ? ` ▲${liveFlash.movers[0].rankDelta}`
                    : ""}
                  ) · {liveFlash.movers[0].averageScore.toFixed(1)}%
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLiveFlash(null)}
            className="rounded-lg p-1 hover:bg-white/15 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Primary Scope Switcher Tabs (Matching Mobile LiveRankingsView) */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-3 shadow-xs space-y-3">
        <div className="flex flex-wrap gap-2">
          {roleTabs.map((tab) => {
            const shownScope = isPlaceholderData
              ? scope
              : (data?.activeScope ?? scope);
            const active = shownScope === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setScope(tab.key);
                  setSearchQuery("");
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                  active
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <ScopeIcon name={tab.icon} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Scope-Specific Sub-Selectors */}
        {scope === "CLASS" && availableClasses.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400 mr-1">
              Class / Level:
            </span>
            {availableClasses.map((cls: any) => {
              const active = activeClassId === cls.id;
              const isEmpty = cls.studentCount === 0;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => setSelectedClassId(cls.id)}
                  title={isEmpty ? "No students enrolled yet" : undefined}
                  className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-slate-900 text-white dark:bg-indigo-500"
                      : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-indigo-300"
                  } ${isEmpty ? "opacity-50" : ""}`}
                >
                  {(cls.isFormClass || cls.isFullClass) && (
                    <Award className="h-3 w-3 text-amber-500" />
                  )}
                  {cls.name}
                  {cls.departmentName ? ` (${cls.departmentName})` : ""}
                  {typeof cls.studentCount === "number"
                    ? ` · ${cls.studentCount}`
                    : ""}
                  {(cls.isFormClass || cls.isFullClass) && (
                    <span
                      className={`ml-0.5 rounded-md px-1 text-[9px] font-extrabold uppercase tracking-wide ${
                        active
                          ? "bg-white/20 text-white"
                          : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                      }`}
                    >
                      {cls.roleLabel || "Form class"}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {scope === "COMBINED_CLASS" && allCombined.length > 0 && (
          <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            {availableStages.length > 2 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400 mr-1">
                  Stage:
                </span>
                {availableStages.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStageFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      stageFilter === st
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {STAGE_LABELS[st] || st}
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400 mr-1">
                Combined Cohort:
              </span>
              {combinedOptions.map((comb: any) => {
                const active = activeCombinedKey === comb.key;
                return (
                  <button
                    key={comb.key}
                    type="button"
                    onClick={() => setSelectedCombinedKey(comb.key)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold text-left transition ${
                      active
                        ? "bg-slate-900 text-white dark:bg-indigo-500"
                        : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-indigo-300"
                    }`}
                  >
                    <span>{comb.label}</span>
                    <span
                      className={`ml-1.5 text-[10px] ${
                        active ? "text-slate-300" : "text-slate-400"
                      }`}
                    >
                      (
                      {comb.isCombined
                        ? `${comb.armNames?.length || 1} arms`
                        : comb.armNames?.[0] || "Cohort"}{" "}
                      · {comb.totalStudents})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {scope === "SUBJECT" && availableSubjects.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400 mr-1">
              {isTertiary ? "Course:" : "Subject:"}
            </span>
            {subjectClassFilters.length > 2 && (
              <select
                value={subjectClassFilter}
                onChange={(e) => {
                  const cls = e.target.value;
                  setSubjectClassFilter(cls);
                  const first = availableSubjects.find(
                    (s) => cls === "ALL" || s.className === cls,
                  );
                  if (first) setSelectedSubjectId(first.id);
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-bold"
              >
                {subjectClassFilters.map((c) => (
                  <option key={c} value={c}>
                    {c === "ALL" ? "All Classes" : c}
                  </option>
                ))}
              </select>
            )}
            <select
              value={activeSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-bold min-w-[260px]"
            >
              {filteredSubjectOptions.map((sub: any) => (
                <option key={sub.id} value={sub.id}>
                  {sub.courseCode} · {sub.name} ({sub.className})
                </option>
              ))}
            </select>
          </div>
        )}

        {scope === "DEPARTMENT" && availableDepts.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            {isTertiary && role !== "TEACHER" && availableFaculties.length > 1 && (
              <select
                value={selectedUnitId}
                onChange={(e) => {
                  const uid = e.target.value;
                  setSelectedUnitId(uid);
                  const firstDept = availableDepts.find(
                    (d) => !uid || d.unitId === uid,
                  );
                  setSelectedDeptId(firstDept?.id || "");
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-bold"
              >
                <option value="">All Faculties</option>
                {availableFaculties.map((u: any) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            )}
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
              Department:
            </span>
            {availableDepts
              .filter((d) => !selectedUnitId || d.unitId === selectedUnitId)
              .map((d: any) => {
                const active =
                  (selectedDeptId || availableDepts[0]?.id) === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedDeptId(d.id)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                      active
                        ? "bg-slate-900 text-white dark:bg-indigo-500"
                        : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {d.name}
                  </button>
                );
              })}
          </div>
        )}

        {scope === "FACULTY" && availableFaculties.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
              {isTertiary ? "Faculty:" : "Section:"}
            </span>
            {availableFaculties.map((u: any) => {
              const active =
                (selectedUnitId || availableFaculties[0]?.id) === u.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setSelectedUnitId(u.id);
                    setSelectedDeptId("");
                  }}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                    active
                      ? "bg-slate-900 text-white dark:bg-indigo-500"
                      : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  {u.name}
                </button>
              );
            })}
          </div>
        )}

        {isTertiary &&
          (scope === "FACULTY" ||
            scope === "DEPARTMENT" ||
            scope === "SCHOOL" ||
            scope === "SCHOOL_TOP_10") &&
          availableLevels.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400 mr-1">
                Level Filter:
              </span>
              {["ALL", ...availableLevels].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSelectedLevelCode(lvl)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    selectedLevelCode === lvl
                      ? "bg-teal-700 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {lvl === "ALL" ? "All Levels" : lvl}
                </button>
              ))}
            </div>
          )}
      </div>

      {/* KPI Strip (Matching Mobile LiveRankingsView) */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
            {isTertiary && scope !== "SUBJECT"
              ? isCgpaMode
                ? "Leader CGPA"
                : "Leader GPA"
              : "Top Score"}
          </p>
          <p className="mt-1 text-xl font-black text-indigo-600 dark:text-indigo-400">
            {isTertiary && scope !== "SUBJECT"
              ? Number(summary.topGpa ?? 0).toFixed(2)
              : `${Number(summary.topAverageScore ?? 0).toFixed(1)}%`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
            Scored Live
          </p>
          <p className="mt-1 text-xl font-black text-slate-900 dark:text-white">
            {summary.gradedParticipants ?? 0} / {summary.totalParticipants ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
            Cohort Avg
          </p>
          <p className="mt-1 text-xl font-black text-sky-600 dark:text-sky-400">
            {Number(summary.scopeAverageScore ?? 0).toFixed(1)}%
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
            Pass Rate (40%+)
          </p>
          <p className="mt-1 text-xl font-black text-emerald-600">
            {summary.passRate ?? 0}%
          </p>
        </div>
      </div>

      {/* Top 3 Champions Podium */}
      {podium.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
          {podium.map((p, idx) => {
            const avg = Number(p.averageScore ?? 0);
            const medalBg =
              idx === 0
                ? "border-amber-300/90 dark:border-amber-600/50"
                : idx === 1
                  ? "border-slate-300 dark:border-slate-700"
                  : "border-orange-300/80 dark:border-orange-700/50";
            return (
              <div
                key={p.studentId || idx}
                className={`rounded-2xl border ${medalBg} bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3 shadow-xs`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-black ${
                      idx === 0
                        ? "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                        : idx === 1
                          ? "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          : "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300"
                    }`}
                  >
                    #{p.rank || idx + 1}
                  </span>
                  <UserAvatar
                    avatarUrl={p.avatarUrl}
                    name={p.fullName}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-extrabold text-sm">
                      {p.fullName}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {p.className} ·{" "}
                      {scope === "SUBJECT"
                        ? `Grade ${p.letterGrade}`
                        : `${p.gradedSubjectsCount} ${isTertiary ? "courses" : "subjects"} graded`}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-black text-sm text-emerald-600">
                    {avg.toFixed(1)}%
                  </p>
                  <p className="font-mono text-[11px] text-slate-500">
                    {isTertiary && scope !== "SUBJECT"
                      ? `${isCgpaMode ? "CGPA" : "GPA"} ${Number(
                          isCgpaMode ? (p.cgpa ?? p.gpa) : p.gpa,
                        ).toFixed(2)}`
                      : `${Number(p.totalPoints ?? 0).toFixed(0)} pts · RTG ${Number(p.rating ?? 0).toFixed(1)}`}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Search & Performance Filter Chips */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search student name, admission/matric no, or class..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: "ALL", label: "All Students" },
              { key: "TOP_10", label: "Top 10" },
              { key: "PASSED", label: "Passed (40%+)" },
              { key: "AT_RISK", label: "Below 40%" },
            ] as const
          ).map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setPerfFilter(chip.key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                perfFilter === chip.key
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Live Table */}
      {isLoading ? (
        <DataTableSkeleton rows={6} />
      ) : showGroupedTertiaryView ? (
        filteredGroupedSections.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No matching standings"
            description="Adjust your Faculty, Department, or Level filter or save student scores to see organized standings here."
          />
        ) : (
          <div className="space-y-5">
            {filteredGroupedSections.map((sec: any) =>
              renderRowsTable(
                sec.rows || [],
                `${sec.facultyName || ""} ${
                  sec.departmentName ? `· ${sec.departmentName}` : ""
                } · ${sec.levelLabel || sec.levelCode || ""}`,
              ),
            )}
          </div>
        )
      ) : activeClassIsEmpty ? (
        <EmptyState
          icon={Users}
          title={`No students are enrolled in ${activeClass?.name || "this class"} yet.`}
          description={
            otherClassesHaveStudents ? "Pick another class above." : ""
          }
        />
      ) : filteredStandings.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No live rankings yet"
          description="Once grades are recorded for the active term, standings and subject breakdowns appear live here."
        />
      ) : (
        renderRowsTable(filteredStandings)
      )}

      {/* Legend Bar */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 px-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-amber-400" /> 1st Place
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" /> Top 3 Podium
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-indigo-500" /> Top 10 Honour Roll
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" /> Below 40% Pass Line
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />{" "}
          Score updated in last 3 minutes
        </span>
      </div>
    </div>
  );
}
