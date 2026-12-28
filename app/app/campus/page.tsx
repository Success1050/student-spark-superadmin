"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Award,
  Calendar,
  CheckCircle2,
  Copy,
  CreditCard,
  FileUp,
  KeyRound,
  Megaphone,
  Printer,
  TrendingUp,
  Vote,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { campusApi } from "@/lib/api/student-social-campus.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { ReportCardPreviewModal } from "@/components/grading/ReportCardPreviewModal";
import type { StudentReportCardPayload } from "@/lib/utils/report-card-html";
import { StudentFeesWorkspace } from "@/components/finance/StudentFeesWorkspace";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { ClosedTermBanner } from "@/components/ui/ClosedTermBanner";

function CampusHubContent() {
  const searchParams = useSearchParams();
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const schoolId = user?.schoolId || "";
  const isTertiary = Boolean(
    entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );

  const [tab, setTab] = useState<
    "ATTENDANCE" | "RESULTS" | "FEES" | "COURSE_REP" | "SUG" | "RANKINGS"
  >("ATTENDANCE");

  useEffect(() => {
    const pTab = String(searchParams.get("tab") || "").toUpperCase();
    if (
      pTab === "ATTENDANCE" ||
      pTab === "RESULTS" ||
      pTab === "FEES" ||
      pTab === "COURSE_REP" ||
      pTab === "SUG" ||
      pTab === "RANKINGS"
    ) {
      setTab(pTab as any);
    }
  }, [searchParams]);

  // Attendance PIN & filters
  const [pinInput, setPinInput] = useState("");
  const [attSubjectFilter, setAttSubjectFilter] = useState("");
  const [attTermId, setAttTermId] = useState<string>("");
  const [checkingIn, setCheckingIn] = useState(false);

  // Results term selector
  const [selectedTermId, setSelectedTermId] = useState<string>("");

  // Course Rep Slip, Broadcast & Slide Distribution
  const [slipCodeInput, setSlipCodeInput] = useState("");
  const [newSlipCourse, setNewSlipCourse] = useState("");
  const [newSlipVenue, setNewSlipVenue] = useState("");
  const [repBroadcastTitle, setRepBroadcastTitle] = useState("");
  const [repBroadcastMsg, setRepBroadcastMsg] = useState("");
  const [repBroadcastVenue, setRepBroadcastVenue] = useState("");
  const [repBroadcastUrgency, setRepBroadcastUrgency] = useState<"NORMAL" | "URGENT" | "CANCELLED">("NORMAL");
  const [slideTitle, setSlideTitle] = useState("");
  const [slideCourse, setSlideCourse] = useState("");
  const [slideUrl, setSlideUrl] = useState("");

  const [previewReportCard, setPreviewReportCard] = useState<StudentReportCardPayload | null>(null);

  // SUG Welfare, Post & Vote Confirmation
  const [welfareCategory, setWelfareCategory] = useState("ACADEMIC");
  const [welfareTitle, setWelfareTitle] = useState("");
  const [welfareDesc, setWelfareDesc] = useState("");
  const [sugPostTitle, setSugPostTitle] = useState("");
  const [sugPostBody, setSugPostBody] = useState("");
  const [confirmVote, setConfirmVote] = useState<{
    electionId: string;
    electionTitle: string;
    candidate: any;
  } | null>(null);

  // Rankings Scope
  const [rankingScope, setRankingScope] = useState<"CLASS" | "SCHOOL">("CLASS");

  const { data: attendance, refetch: refetchAttendance } = useQuery({
    queryKey: ["web", "campus", "attendance", attTermId || "current"],
    queryFn: () => campusApi.myAttendance(attTermId || undefined),
    placeholderData: (prev) => prev,
    enabled: Boolean(schoolId) && tab === "ATTENDANCE",
  });

  const { data: grades } = useQuery({
    queryKey: ["web", "campus", "grades", selectedTermId || "latest"],
    queryFn: () => campusApi.myGrades(selectedTermId || undefined),
    placeholderData: (prev) => prev,
    enabled: Boolean(schoolId) && tab === "RESULTS",
  });

  const { data: courseRep, refetch: refetchCourseRep } = useQuery({
    queryKey: ["web", "campus", "course-rep"],
    queryFn: () => campusApi.courseRepDashboard(),
    enabled: Boolean(schoolId && isTertiary) && tab === "COURSE_REP",
  });

  const { data: sug, refetch: refetchSug } = useQuery({
    queryKey: ["web", "campus", "sug", schoolId],
    queryFn: () => campusApi.sugOverview(schoolId),
    enabled: Boolean(schoolId && isTertiary) && tab === "SUG",
  });

  const { data: rankings } = useQuery({
    queryKey: ["web", "campus", "rankings", schoolId],
    queryFn: () => campusApi.liveRankings(schoolId),
    enabled: Boolean(schoolId) && tab === "RANKINGS",
  });

  const { data: calendar } = useQuery({
    queryKey: ["web", "campus", "calendar", schoolId],
    queryFn: () => campusApi.calendar(schoolId),
    enabled: Boolean(schoolId) && tab === "RANKINGS",
  });

  if (!schoolId) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
        {isTertiary
          ? "Campus Hub features (Attendance, Semester Results, Fees, Course Rep & SUG) are unlocked for enrolled institutional students."
          : "School Hub features (Attendance, Term Results, School Fees & Rankings) are unlocked for enrolled students."}
      </div>
    );
  }

  const handlePinCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) return;
    setCheckingIn(true);
    try {
      const res = await campusApi.checkInPin(pinInput.trim());
      toast.success(res.message || "Attendance marked!");
      setPinInput("");
      await refetchAttendance();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
          {isTertiary ? "Campus & Student Hub" : "School & Student Hub"}
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {isTertiary
            ? "Attendance PINs, semester results, school fees, Course Rep slips, SUG elections & live rankings."
            : "Attendance records, term report cards, school fees & live class rankings."}
        </p>
      </div>

      {/* Responsive Scrollable Tab Strip */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {[
          { id: "ATTENDANCE" as const, label: "Attendance", icon: KeyRound, show: true },
          { id: "RESULTS" as const, label: isTertiary ? "Results & CGPA" : "Term Results", icon: Award, show: true },
          { id: "FEES" as const, label: "School Fees", icon: CreditCard, show: true },
          { id: "COURSE_REP" as const, label: "Course Rep & Slips", icon: Megaphone, show: isTertiary },
          { id: "SUG" as const, label: "SUG Hub", icon: Vote, show: isTertiary },
          { id: "RANKINGS" as const, label: "Rankings & Calendar", icon: TrendingUp, show: true },
        ]
          .filter((t) => t.show)
          .map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer ${
                  tab === t.id
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
      </div>

      {tab === "ATTENDANCE" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* PIN check-in is tertiary-only: primary & secondary students don't bring phones
                to school, so their teachers take the class roll call instead. */}
            {isTertiary && (
              <form
                onSubmit={handlePinCheckIn}
                className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4 text-xs"
              >
                <h2 className="text-base font-extrabold">
                  {isTertiary ? "Lecture PIN Check-In" : "Class Attendance Check-In"}
                </h2>
                <p className="text-slate-500">
                  {isTertiary
                    ? "Enter the 4-digit PIN displayed by your lecturer to record today's attendance."
                    : "Enter the 4-digit PIN shared by your teacher to mark today's attendance."}
                </p>
                <input
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="e.g. 4821"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-3 text-center font-mono text-2xl font-bold tracking-[0.4em]"
                />
                <button
                  type="submit"
                  disabled={checkingIn || !pinInput.trim()}
                  className="w-full rounded-xl bg-indigo-600 py-3 font-bold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                >
                  {checkingIn ? "Checking In..." : "Mark Me Present"}
                </button>
              </form>
            )}

            <div className={`${isTertiary ? "lg:col-span-7" : "lg:col-span-12"} space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <p className="font-bold uppercase tracking-wider text-slate-400">
                  Attendance Breakdown
                </p>
                {(attendance?.terms || []).length > 0 && (
                  <select
                    value={attTermId}
                    onChange={(e) => {
                      setAttTermId(e.target.value);
                      setAttSubjectFilter("");
                    }}
                    aria-label="Session and term"
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-semibold"
                  >
                    <option value="">All terms so far</option>
                    {(attendance?.terms || []).map((t: any) => (
                      <option key={t.id} value={t.id}>
                        {t.sessionName} · {t.name}
                      </option>
                    ))}
                  </select>
                )}
                {(attendance?.subjects || []).length > 0 && (
                  <select
                    value={attSubjectFilter}
                    onChange={(e) => setAttSubjectFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-semibold"
                  >
                    <option value="">All Subjects / Courses</option>
                    {(attendance?.subjects || []).map((s: any) => (
                      <option key={s.subjectId || s.id} value={s.subjectId || s.id}>
                        {s.courseCode ? `${s.courseCode} · ` : ""}{s.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Mon-Fri Weekly Strip */}
              {Array.isArray(attendance?.weekDays) && attendance.weekDays.length > 0 && (
                <div className="grid grid-cols-5 gap-2 text-center text-xs">
                  {attendance.weekDays.map((wd: any) => (
                    <div
                      key={wd.day || wd.date}
                      className={`rounded-xl border p-2.5 ${
                        wd.status === "PRESENT"
                          ? "border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300"
                          : wd.status === "ABSENT"
                            ? "border-rose-300 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300"
                            : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500"
                      }`}
                    >
                      <p className="font-bold">{wd.label || wd.day}</p>
                      <p className="text-[10px] mt-0.5">{wd.status || "—"}</p>
                    </div>
                  ))}
                </div>
              )}

              {(attendance?.subjects || [])
                .filter((sub: any) =>
                  !attSubjectFilter || (sub.subjectId || sub.id) === attSubjectFilter,
                )
                .map((sub: any) => (
                  <div
                    key={sub.subjectId || sub.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm">
                        {sub.courseCode ? `${sub.courseCode} · ` : ""}{sub.name}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-bold ${
                          sub.examEligible
                            ? "bg-emerald-500/15 text-emerald-600"
                            : "bg-rose-500/15 text-rose-600"
                        }`}
                      >
                        {sub.attendancePercent}% ({sub.examEligible ? "Eligible" : "Below Threshold"})
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          sub.examEligible ? "bg-emerald-500" : "bg-rose-500"
                        }`}
                        style={{ width: `${Math.min(100, sub.attendancePercent || 0)}%` }}
                      />
                    </div>
                  </div>
                ))}

              {(attendance?.recentRecords || attendance?.recentLogs || attendance?.records || []).length > 0 && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
                  <p className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">
                    Recent Roll-Call Logs
                  </p>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {(attendance?.recentRecords || attendance?.recentLogs || attendance?.records || []).slice(0, 12).map((rec: any, i: number) => (
                      <div key={rec.id || i} className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5 last:border-0">
                        <span className="font-semibold">{rec.subjectName || rec.courseCode || "Class Session"}</span>
                        <span className="text-slate-400">
                          {rec.sessionDate || rec.date ? new Date(rec.sessionDate || rec.date).toLocaleDateString() : ""} ·{" "}
                          <strong className={rec.status === "PRESENT" ? "text-emerald-600" : "text-rose-500"}>
                            {rec.status}
                          </strong>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "RESULTS" && (() => {
        // The student's own published terms (history). Picking one reloads
        // that term's results from the server.
        const availableTerms: any[] = (grades?.publishedCards || []).map((rc: any) => ({
          id: rc.termId,
          name: rc.term?.name,
          term: { name: rc.term?.name, sessionName: rc.term?.session?.name || "" },
          className: rc.schoolClass?.name,
        }));
        const activeRc = grades?.currentReportCard || {};
        const activeTermObj = grades?.term || { name: "Current Term", sessionName: "" };
        const sGradesList: any[] =
          grades?.subjectGrades ||
          grades?.subjects ||
          grades?.grades ||
          [];

        return (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-4">
          {grades?.term?.isClosed ? (
            <ClosedTermBanner termName={grades.term.name} sessionName={grades.term.sessionName} />
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold">Published Term Results</h2>
              <p className="text-xs text-slate-500">
                {isTertiary && (
                  <>
                    GPA: <strong>{activeRc?.gpa ?? grades?.gpa ?? "—"}</strong> ·{" "}
                  </>
                )}
                Average: <strong>{activeRc?.overallAverage ?? grades?.average ?? "—"}%</strong>
                {activeRc?.overallOrdinal ? ` · Position: ${activeRc.overallOrdinal}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {availableTerms.length > 0 && (
                <select
                  value={selectedTermId}
                  onChange={(e) => setSelectedTermId(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-bold"
                >
                  <option value="">Current term</option>
                  {availableTerms.map((t: any) => (
                    <option key={t.termId || t.id} value={t.termId || t.id}>
                      {t.term?.name || t.name} {t.term?.sessionName ? `(${t.term.sessionName})` : ""}
                      {t.className ? ` · ${t.className}` : ""}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => {
                  const rc = activeRc;
                  const sGrades: any[] = sGradesList;
                  const recorded = sGrades.filter(
                    (sg: any) => sg.isRecorded !== false && sg.totalScore !== null && sg.totalScore !== undefined,
                  );
                  const totalUnits = recorded.reduce(
                    (sum: number, sg: any) => sum + Math.max(1, Number(sg.subject?.creditUnits ?? sg.creditUnits) || 1),
                    0,
                  );
                  setPreviewReportCard({
                    school: grades?.school || {
                      name: user?.schoolName || "Institution",
                      institutionType: user?.institutionType || "SECONDARY",
                      isTertiary,
                    },
                    schoolClass: {
                      id: rc.classId,
                      name: rc.schoolClass?.name || grades?.student?.className || "Class",
                      levelCode: grades?.student?.level ?? null,
                      departmentName: grades?.student?.departmentName ?? null,
                      totalStudents: grades?.classTotalStudents || 0,
                    },
                    term: activeTermObj,
                    gpaScaleMax: grades?.gpaScaleMax || 5.0,
                    assessmentConfig: grades?.assessmentConfig || undefined,
                    traitRatings: grades?.traitRatings || undefined,
                    student: {
                      studentId: grades?.student?.id || user?.id || "",
                      fullName: grades?.student?.fullName || user?.fullName || "Student",
                      email: grades?.student?.email ?? user?.email ?? null,
                      matricOrAdmissionNo:
                        grades?.student?.matricOrAdmissionNo ||
                        grades?.profileSummary?.matricOrAdmissionNo ||
                        null,
                      level: grades?.student?.level ?? null,
                    },
                    summary: {
                      totalScore: Number(rc.totalScore || 0),
                      overallAverage: Number(rc.overallAverage ?? grades?.average ?? 0),
                      overallPosition: rc.overallPosition ?? null,
                      overallOrdinal: rc.overallOrdinal ?? null,
                      gpa: Number(rc.gpa ?? grades?.gpa ?? 0),
                      cgpa: Number(rc.cgpa ?? grades?.profileSummary?.cgpa ?? 0),
                      termUnits: totalUnits,
                      standing: grades?.standing || "Good Standing",
                      attendancePercent: Number(rc.attendancePercent ?? 100),
                      teacherRemark: rc.teacherRemark ?? null,
                      principalRemark: rc.principalRemark ?? null,
                      published: Boolean(rc.published),
                    },
                    subjectGrades: sGrades.map((sg: any) => {
                      const isRec =
                        sg.isRecorded !== false && sg.totalScore !== null && sg.totalScore !== undefined;
                      return {
                        subjectId: sg.subjectId,
                        name: sg.subjectName || sg.subject?.name || "Subject",
                        courseCode: sg.courseCode || sg.subject?.courseCode || "",
                        creditUnits: sg.subject?.creditUnits ?? sg.creditUnits ?? 1,
                        scoresJson: sg.scoresJson,
                        totalScore: isRec ? Number(sg.totalScore) : null,
                        classAverage: sg.classAverage ?? null,
                        letterGrade: isRec ? sg.letterGrade || sg.grade || "F" : null,
                        gradePoint: isRec ? Number(sg.gradePoint || 0) : null,
                        subjectOrdinal: isRec ? sg.subjectOrdinal ?? null : null,
                        teacherComment: sg.teacherComment ?? null,
                        isRecorded: isRec,
                      };
                    }),
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Official Report Card
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2.5">{isTertiary ? "Course" : "Subject"}</th>
                  {isTertiary && <th className="px-3 py-2.5 text-center">Units</th>}
                  <th className="px-3 py-2.5 text-right">CA</th>
                  <th className="px-3 py-2.5 text-right">Exam</th>
                  <th className="px-3 py-2.5 text-right">Total</th>
                  <th className="px-3 py-2.5">Grade</th>
                  <th className="px-3 py-2.5">Pos</th>
                  <th className="px-3 py-2.5">Teacher Comment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {sGradesList.map((g: any, idx: number) => (
                  <tr key={g.id || g.subjectId || idx}>
                    <td className="px-3 py-2.5 font-semibold">
                      {g.subjectName || g.subject?.name}
                    </td>
                    {isTertiary && (
                      <td className="px-3 py-2.5 text-center font-mono">
                        {g.subject?.creditUnits ?? g.creditUnits ?? 1}
                      </td>
                    )}
                    <td className="px-3 py-2.5 text-right">{g.caScore ?? g.scoresJson?.ca1 ?? "—"}</td>
                    <td className="px-3 py-2.5 text-right">{g.examScore ?? g.scoresJson?.exam ?? "—"}</td>
                    <td className="px-3 py-2.5 text-right font-bold">{g.totalScore ?? "—"}</td>
                    <td className="px-3 py-2.5 font-extrabold text-indigo-600 dark:text-indigo-400">
                      {g.letterGrade || g.grade || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-slate-500">{g.subjectOrdinal || "—"}</td>
                    <td className="px-3 py-2.5 text-slate-500 max-w-[180px] truncate">
                      {g.teacherComment || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        );
      })()}

      {tab === "FEES" && (
        <StudentFeesWorkspace
          schoolId={schoolId}
          schoolName={user?.schoolName}
          isTertiary={isTertiary}
        />
      )}

      {tab === "COURSE_REP" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!slipCodeInput.trim()) return;
                try {
                  await campusApi.signAttendanceSlip(slipCodeInput.trim());
                  setSlipCodeInput("");
                  toast.success("Attendance slip signed!");
                  await refetchCourseRep();
                } catch (err) {
                  toast.error(extractWebApiError(err));
                }
              }}
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <h2 className="text-sm font-extrabold">Sign Digital Attendance Slip</h2>
              <input
                value={slipCodeInput}
                onChange={(e) => setSlipCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter Course Rep Slip Code"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 font-mono uppercase"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer"
              >
                Sign Attendance Slip
              </button>
            </form>

            {courseRep?.permissions?.canGenerateAttendanceSlips && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const classId = courseRep?.classes?.[0]?.id;
                  if (!classId) return;
                  const res = await campusApi.createAttendanceSlip({
                    classId,
                    courseCode: newSlipCourse,
                    venue: newSlipVenue,
                    validMinutes: 45,
                  });
                  toast.success(`Slip created: ${res.slip?.slipCode || "Ready"}`);
                  setNewSlipCourse("");
                  setNewSlipVenue("");
                  await refetchCourseRep();
                }}
                className="rounded-3xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-500/10 p-5 space-y-3"
              >
                <h3 className="text-sm font-extrabold">Generate Class Slip (Course Rep)</h3>
                <input
                  required
                  value={newSlipCourse}
                  onChange={(e) => setNewSlipCourse(e.target.value)}
                  placeholder="Course code (e.g. CSC 201)"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <input
                  value={newSlipVenue}
                  onChange={(e) => setNewSlipVenue(e.target.value)}
                  placeholder="Venue (e.g. LT 2)"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer"
                >
                  Create 45-Min Slip
                </button>
              </form>
            )}
            {courseRep?.permissions?.canBroadcastVenue && (
              <>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const classId = courseRep?.classes?.[0]?.id;
                    if (!classId || !repBroadcastTitle.trim() || !repBroadcastMsg.trim()) return;
                    try {
                      await campusApi.createCourseRepBroadcast({
                        classId,
                        title: repBroadcastTitle.trim(),
                        message: repBroadcastMsg.trim(),
                        venue: repBroadcastVenue.trim() || undefined,
                        urgency: repBroadcastUrgency,
                      });
                      setRepBroadcastTitle("");
                      setRepBroadcastMsg("");
                      setRepBroadcastVenue("");
                      toast.success("Class broadcast sent!");
                      await refetchCourseRep();
                    } catch (err) {
                      toast.error(extractWebApiError(err));
                    }
                  }}
                  className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold">Post Class Broadcast</h3>
                    <select
                      value={repBroadcastUrgency}
                      onChange={(e) => setRepBroadcastUrgency(e.target.value as any)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px] font-bold"
                    >
                      <option value="NORMAL">Normal</option>
                      <option value="URGENT">Urgent</option>
                      <option value="CANCELLED">Class Cancelled</option>
                    </select>
                  </div>
                  <input
                    required
                    value={repBroadcastTitle}
                    onChange={(e) => setRepBroadcastTitle(e.target.value)}
                    placeholder="Headline (e.g. CSC 201 Venue Change)"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    value={repBroadcastVenue}
                    onChange={(e) => setRepBroadcastVenue(e.target.value)}
                    placeholder="Venue / Time (optional)"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <textarea
                    required
                    rows={2}
                    value={repBroadcastMsg}
                    onChange={(e) => setRepBroadcastMsg(e.target.value)}
                    placeholder="Message to class..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2.5"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-emerald-600 py-2.5 font-bold text-white cursor-pointer"
                  >
                    Broadcast to Class
                  </button>
                </form>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const classId = courseRep?.classes?.[0]?.id;
                    if (!classId || !slideTitle.trim()) return;
                    try {
                      await campusApi.distributeSlide({
                        classId,
                        courseCode: slideCourse.trim() || undefined,
                        title: slideTitle.trim(),
                        fileUrl: slideUrl.trim() || undefined,
                      });
                      setSlideTitle("");
                      setSlideCourse("");
                      setSlideUrl("");
                      toast.success("Slide / handout distributed to class!");
                      await refetchCourseRep();
                    } catch (err) {
                      toast.error(extractWebApiError(err));
                    }
                  }}
                  className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                >
                  <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                    <FileUp className="h-4 w-4 text-indigo-500" />
                    Distribute Slides / Handout Link
                  </h3>
                  <input
                    required
                    value={slideTitle}
                    onChange={(e) => setSlideTitle(e.target.value)}
                    placeholder="Material title (e.g. Week 4 Lecture Notes)"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    value={slideCourse}
                    onChange={(e) => setSlideCourse(e.target.value)}
                    placeholder="Course Code (optional)"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    value={slideUrl}
                    onChange={(e) => setSlideUrl(e.target.value)}
                    placeholder="Download / Drive PDF URL"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer"
                  >
                    Share with Class
                  </button>
                </form>
              </>
            )}
          </div>

          <div className="lg:col-span-7 space-y-3">
            {(courseRep?.recentSlips || []).length > 0 && (
              <div className="space-y-2 pb-2">
                <h3 className="font-bold uppercase text-slate-400">Active Attendance Slips</h3>
                {(courseRep?.recentSlips || []).map((s: any) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/20 p-3.5"
                  >
                    <div>
                      <p className="font-bold">{s.courseCode} {s.venue ? `· ${s.venue}` : ""}</p>
                      <p className="text-[11px] text-slate-500">Signed: {s.signedCount ?? 0} students</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(s.slipCode);
                        toast.success(`Copied slip code ${s.slipCode}`);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 font-mono font-bold text-white cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                      {s.slipCode}
                    </button>
                  </div>
                ))}
              </div>
            )}

            <h3 className="font-bold uppercase text-slate-400">Recent Class Broadcasts</h3>
            {(courseRep?.recentBroadcasts || []).map((b: any) => (
              <div
                key={b.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{b.title}</span>
                  <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-600">
                    {b.urgency}
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{b.message}</p>
                {b.venue && <p className="text-indigo-600 font-semibold">Venue: {b.venue}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "SUG" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          <div className="lg:col-span-7 space-y-4">
            {(sug?.publicPosts || []).length > 0 && (
              <div className="space-y-2.5">
                <h2 className="text-base font-extrabold">SUG Public Bulletins & Notices</h2>
                {(sug?.publicPosts || []).slice(0, 5).map((p: any) => (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1"
                  >
                    <p className="font-bold text-sm">{p.title}</p>
                    <p className="text-slate-600 dark:text-slate-300">{p.body}</p>
                  </div>
                ))}
              </div>
            )}

            <h2 className="text-base font-extrabold">Live SUG Elections</h2>
            {(sug?.elections || []).map((el: any) => (
              <div
                key={el.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold">{el.title}</h3>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-bold text-emerald-600">
                    {el.status}
                  </span>
                </div>
                <div className="space-y-2">
                  {(el.candidates || []).map((c: any) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-slate-800 p-3"
                    >
                      <div>
                        <p className="font-bold">{c.fullName}</p>
                        {c.manifesto && (
                          <p className="text-[11px] text-slate-500 line-clamp-2">{c.manifesto}</p>
                        )}
                        <p className="text-slate-500">
                          {c.voteCount} votes ({c.percentage}%)
                        </p>
                      </div>
                      {!el.hasVoted && el.status === "LIVE" && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmVote({
                              electionId: el.id,
                              electionTitle: el.title,
                              candidate: c,
                            })
                          }
                          className="rounded-xl bg-indigo-600 px-3.5 py-1.5 font-bold text-white cursor-pointer"
                        >
                          Vote
                        </button>
                      )}
                      {el.myVotedCandidateId === c.id && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-5 space-y-4 self-start">
            {sug?.canPost && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!sugPostTitle.trim() || !sugPostBody.trim()) return;
                  try {
                    await campusApi.createSugPost({
                      schoolId,
                      title: sugPostTitle.trim(),
                      body: sugPostBody.trim(),
                    });
                    setSugPostTitle("");
                    setSugPostBody("");
                    toast.success("SUG notice published!");
                    await refetchSug();
                  } catch (err) {
                    toast.error(extractWebApiError(err));
                  }
                }}
                className="rounded-3xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-950/20 p-5 space-y-3"
              >
                <h2 className="text-sm font-extrabold">Publish SUG Bulletin</h2>
                <input
                  required
                  value={sugPostTitle}
                  onChange={(e) => setSugPostTitle(e.target.value)}
                  placeholder="Bulletin Headline"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <textarea
                  required
                  rows={3}
                  value={sugPostBody}
                  onChange={(e) => setSugPostBody(e.target.value)}
                  placeholder="Notice details..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer"
                >
                  Publish SUG Notice
                </button>
              </form>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!welfareTitle.trim() || !welfareDesc.trim()) return;
                await campusApi.submitSugWelfare({
                  schoolId,
                  category: welfareCategory,
                  title: welfareTitle.trim(),
                  description: welfareDesc.trim(),
                });
                setWelfareTitle("");
                setWelfareDesc("");
                toast.success("Welfare ticket submitted to SUG!");
                await refetchSug();
              }}
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <h2 className="text-sm font-extrabold">Submit Student Welfare Ticket</h2>
              <select
                value={welfareCategory}
                onChange={(e) => setWelfareCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              >
                <option value="ACADEMIC">Academic Affairs</option>
                <option value="HOSTEL">Hostel &amp; Accommodation</option>
                <option value="FACILITIES">Campus Facilities</option>
                <option value="SECURITY">Security &amp; Safety</option>
                <option value="FINANCE">Fees &amp; Bursary</option>
                <option value="OTHER">General Welfare</option>
              </select>
              <input
                required
                value={welfareTitle}
                onChange={(e) => setWelfareTitle(e.target.value)}
                placeholder="Issue summary"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
              <textarea
                required
                rows={3}
                value={welfareDesc}
                onChange={(e) => setWelfareDesc(e.target.value)}
                placeholder="Describe the campus welfare concern..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer"
              >
                Send to SUG Executives
              </button>
            </form>

            {(sug?.myWelfareTickets || sug?.welfareTickets || []).length > 0 && (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5">
                <h3 className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">
                  Recent Welfare Tickets
                </h3>
                {(sug?.myWelfareTickets || sug?.welfareTickets || []).slice(0, 5).map((wt: any) => (
                  <div key={wt.id} className="rounded-xl border border-slate-100 dark:border-slate-800 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{wt.title}</span>
                      <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600">
                        {wt.status || "OPEN"}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{wt.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "RANKINGS" && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 text-xs">
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-indigo-500" />
                Live Standings
              </h2>
              <div className="flex gap-1">
                {(["CLASS", "SCHOOL"] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setRankingScope(sc)}
                    className={`rounded-lg px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                      rankingScope === sc
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-200 dark:border-slate-700 text-slate-500"
                    }`}
                  >
                    {sc === "CLASS" ? "My Class" : "School"}
                  </button>
                ))}
              </div>
            </div>
            {(
              (rankingScope === "SCHOOL"
                ? rankings?.schoolStandings || rankings?.leaderboard
                : rankings?.standings || rankings?.leaderboard) ||
              rankings?.rankings ||
              []
            ).map((r: any, idx: number) => {
              const isMe = r.studentId === user?.id;
              return (
                <div
                  key={r.studentId || idx}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                    isMe
                      ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15"
                      : "border-slate-100 dark:border-slate-800"
                  }`}
                >
                  <span className="font-bold">
                    #{r.rank || idx + 1} {r.fullName} {isMe ? "(You)" : ""}
                  </span>
                  <span className="font-mono font-bold text-indigo-600">
                    {r.overallAverage ?? r.average ?? r.score ?? 0}%
                  </span>
                </div>
              );
            })}
          </div>

          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-extrabold flex items-center gap-2">
              <Calendar className="h-4 w-4 text-emerald-500" />
              Academic Calendar &amp; Holidays
            </h2>
            {calendar?.metrics && (
              <p className="rounded-xl bg-emerald-500/10 p-3 font-semibold text-emerald-700 dark:text-emerald-300">
                School Days Held: {calendar.metrics.daysSchoolOpened} · Vacation:{" "}
                {calendar.metrics.formattedVacationDate || "TBA"}
              </p>
            )}
            {(calendar?.events || []).map((ev: any) => (
              <div
                key={ev.id}
                className="rounded-xl border border-slate-100 dark:border-slate-800 p-3"
              >
                <p className="font-bold">{ev.title}</p>
                <p className="text-slate-500">
                  {ev.type} · {ev.startDate} – {ev.endDate}
                </p>
              </div>
            ))}
            {Array.isArray(calendar?.holidays) && calendar.holidays.length > 0 && (
              <div className="space-y-2 pt-2">
                <p className="font-bold text-slate-400 uppercase tracking-wider text-[10px]">
                  Scheduled Breaks &amp; Holidays
                </p>
                {calendar.holidays.map((h: any, idx: number) => (
                  <div
                    key={h.id || idx}
                    className="rounded-xl border border-amber-200/70 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-500/10 p-2.5"
                  >
                    <p className="font-bold text-amber-800 dark:text-amber-200">{h.name || h.title}</p>
                    <p className="text-[11px] text-amber-600 dark:text-amber-300">{h.date || `${h.startDate} – ${h.endDate}`}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ModalDialog
        open={Boolean(confirmVote)}
        onClose={() => setConfirmVote(null)}
        title="Confirm SUG Election Vote"
        subtitle={confirmVote?.electionTitle}
        maxWidthClass="max-w-sm"
      >
        {confirmVote && (
          <div className="space-y-4 text-xs">
            <p className="text-slate-600 dark:text-slate-300">
              You are voting for <strong>{confirmVote.candidate?.fullName}</strong>. Votes are final and cannot be changed once submitted.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmVote(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await campusApi.castSugVote(confirmVote.electionId, confirmVote.candidate.id);
                    toast.success("Vote cast successfully!");
                    setConfirmVote(null);
                    await refetchSug();
                  } catch (err) {
                    toast.error(extractWebApiError(err));
                  }
                }}
                className="rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer"
              >
                Confirm Vote
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      <ReportCardPreviewModal
        reportCard={previewReportCard}
        onClose={() => setPreviewReportCard(null)}
      />
    </div>
  );
}

export default function CampusHubPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">Loading School Hub...</div>}>
      <CampusHubContent />
    </Suspense>
  );
}
