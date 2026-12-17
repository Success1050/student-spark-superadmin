"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CalendarCheck,
  CheckCircle2,
  Lock,
  Save,
  Search,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { teacherPortalApi } from "@/lib/api/teacher-portal.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { UserAvatar } from "@/components/ui/Avatars";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTableSkeleton, EmptyState } from "@/components/ui/DataState";
import { ClosedTermBanner } from "@/components/ui/ClosedTermBanner";

export default function TeacherTraitsPage() {
  const user = useWebAuthStore((s) => s.user);
  const isAdmin =
    String(user?.role || "").toUpperCase() === "SCHOOL_ADMIN" ||
    String(user?.role || "").toUpperCase() === "SUPER_ADMIN";

  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [ratings, setRatings] = useState<Record<string, string>>({});
  const [daysPresent, setDaysPresent] = useState("");
  const [daysLate, setDaysLate] = useState("");
  const [daysAbsent, setDaysAbsent] = useState("");
  const [daysExcused, setDaysExcused] = useState("");
  const [teacherRemark, setTeacherRemark] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: classes = [] } = useQuery({
    queryKey: ["web", "teacher", "classes"],
    queryFn: () => teacherPortalApi.classes(),
  });

  const activeClassId = selectedClassId || classes[0]?.id || "";

  const {
    data: traitsData,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: [
      "web",
      "teacher",
      "traits",
      activeClassId,
      selectedTermId || "CURRENT",
    ],
    queryFn: () =>
      teacherPortalApi.classTraits(
        activeClassId,
        selectedTermId || undefined,
      ),
    enabled: Boolean(activeClassId),
  });

  const terms: any[] = traitsData?.terms || [];
  const activeTerm = traitsData?.term;
  const students: any[] = traitsData?.students || [];
  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s: any) =>
        (s.fullName || "").toLowerCase().includes(q) ||
        (s.matricOrAdmissionNo || "").toLowerCase().includes(q),
    );
  }, [students, searchQuery]);

  const activeStudent =
    filteredStudents.find((s: any) => s.studentId === selectedStudentId) ||
    students.find((s: any) => s.studentId === selectedStudentId) ||
    filteredStudents[0] ||
    students[0];

  const categories: any[] = traitsData?.traitsConfig?.categories || [];
  const scaleMode = traitsData?.traitsConfig?.scaleMode || "1_TO_5";
  const scaleValues =
    scaleMode === "A_TO_E" ? ["A", "B", "C", "D", "E"] : ["5", "4", "3", "2", "1"];

  const totalTraitsCount = useMemo(
    () =>
      categories.reduce(
        (acc: number, c: any) => acc + (c.items?.length || 0),
        0,
      ),
    [categories],
  );
  const completedStudentsCount = useMemo(
    () =>
      students.filter(
        (s: any) =>
          (s.totalTraitsCount || totalTraitsCount) > 0 &&
          (s.ratedCount || 0) >= (s.totalTraitsCount || totalTraitsCount),
      ).length,
    [students, totalTraitsCount],
  );

  // A closed term is final for everyone (admins reopen it from Sessions & Terms).
  const isTermClosed = Boolean(activeTerm?.isClosed);
  const isTermReadOnly =
    isTermClosed ||
    (!isAdmin && Boolean(activeTerm && !activeTerm.isEnabled && !activeTerm.isCurrent));

  // Sync draft form whenever class, term, or selected student changes
  useEffect(() => {
    if (!activeStudent) return;
    setRatings(activeStudent.ratings || {});
    setDaysPresent(
      String(
        activeStudent.daysPresent ?? activeStudent.attendanceAuto?.present ?? 0,
      ),
    );
    setDaysLate(
      String(activeStudent.daysLate ?? activeStudent.attendanceAuto?.late ?? 0),
    );
    setDaysAbsent(
      String(
        activeStudent.daysAbsent ?? activeStudent.attendanceAuto?.absent ?? 0,
      ),
    );
    setDaysExcused(
      String(
        activeStudent.daysExcused ?? activeStudent.attendanceAuto?.excused ?? 0,
      ),
    );
    setTeacherRemark(activeStudent.teacherRemark || "");
  }, [activeStudent, activeClassId, activeTerm?.id]);

  const draftRatedCount = useMemo(
    () =>
      categories
        .flatMap((c: any) => c.items || [])
        .filter((it: any) => Boolean(ratings[it.key])).length,
    [categories, ratings],
  );

  const handleSave = async () => {
    if (!activeClassId || !activeStudent || isTermReadOnly) return;
    setSaving(true);
    try {
      await teacherPortalApi.saveStudentTraits(
        activeClassId,
        activeStudent.studentId,
        {
          termId: activeTerm?.id,
          ratings,
          daysPresent: daysPresent !== "" ? Number(daysPresent) : null,
          daysLate: daysLate !== "" ? Number(daysLate) : null,
          daysAbsent: daysAbsent !== "" ? Number(daysAbsent) : null,
          daysExcused: daysExcused !== "" ? Number(daysExcused) : null,
          teacherRemark: teacherRemark.trim() || null,
        },
      );
      toast.success(
        `Saved ${activeTerm?.name || "Term"} qualities for ${activeStudent.fullName}!`,
      );
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/teacher"
        eyebrow={
          activeTerm
            ? `${traitsData?.schoolClass?.name || "Class"} · ${activeTerm.name} (${activeTerm.sessionName})`
            : "Report Card Qualities & Attendance"
        }
        title="Affective & Psychomotor Traits"
        subtitle="Rate student conduct, sync term roll call breakdown (Present/Late/Absent/Excused), and write Form Teacher report card remarks."
        actions={
          <button
            type="button"
            disabled={saving || !activeStudent || isTermReadOnly}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving
              ? "Saving..."
              : isTermReadOnly
                ? "Term Closed (Read-Only)"
                : `Save ${activeTerm?.name || "Trait"} Ratings`}
          </button>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeClassId}
            onChange={(e) => {
              setSelectedClassId(e.target.value);
              setSelectedStudentId("");
            }}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-bold"
          >
            {classes.map((c: any) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          {terms.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {terms.map((t: any) => {
                const active = t.id === activeTerm?.id;
                const locked = !isAdmin && !t.isEnabled && !t.isCurrent && !t.isClosed;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={locked}
                    onClick={() => setSelectedTermId(t.id)}
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer transition disabled:opacity-50 ${
                      active
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {(locked || t.isClosed) && <Lock className="h-3 w-3" />}
                    {t.name}
                    {t.isCurrent ? " · Active" : t.isClosed ? " · Closed" : ""}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </PortalPageHeader>

      {isLoading ? (
        <DataTableSkeleton rows={5} />
      ) : students.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="No students or traits configured"
          description="Select a class with enrolled students and ensure Report Card Qualities are enabled in Grading Settings."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          {/* Student List & Progress */}
          <div className="lg:col-span-4 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 space-y-3 h-fit">
            <div className="flex items-center justify-between gap-2">
              <p className="font-extrabold text-sm">
                Class Students ({students.length})
              </p>
              <span className="font-bold text-indigo-600 text-[11px]">
                {completedStudentsCount}/{students.length} Done
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Scale: {scaleMode === "A_TO_E" ? "A – E" : "5 – 1"} · {totalTraitsCount} Qualities
            </p>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student or admission no..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-2"
              />
            </div>

            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {filteredStudents.map((st: any) => {
                const selected = st.studentId === activeStudent?.studentId;
                const done =
                  (st.totalTraitsCount || totalTraitsCount) > 0 &&
                  (st.ratedCount || 0) >= (st.totalTraitsCount || totalTraitsCount);
                return (
                  <button
                    key={st.studentId}
                    type="button"
                    onClick={() => setSelectedStudentId(st.studentId)}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-xl border p-2.5 text-left cursor-pointer transition ${
                      selected
                        ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30"
                        : done
                          ? "border-emerald-300/70 bg-emerald-50/30 dark:bg-emerald-950/10"
                          : "border-slate-100 dark:border-slate-800"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar avatarUrl={st.avatarUrl} name={st.fullName} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate font-bold">{st.fullName}</p>
                        <p className="font-mono text-[10px] text-slate-400 truncate">
                          {st.matricOrAdmissionNo}
                          {st.overallAverage ? ` · ${Number(st.overallAverage).toFixed(1)}%` : ""}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-extrabold ${
                        done
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {st.ratedCount ?? 0}/{st.totalTraitsCount || totalTraitsCount}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Panel: Selected Student Qualities & 4-Box Attendance Breakdown */}
          <div className="lg:col-span-8 space-y-4">
            {isTermClosed && (
              <ClosedTermBanner termName={activeTerm?.name} sessionName={activeTerm?.sessionName} isAdmin={isAdmin} />
            )}
            {isTermReadOnly && !isTermClosed && (
              <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-4 flex items-start gap-3">
                <Lock className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold text-rose-700 dark:text-rose-300">
                    {activeTerm?.isClosed
                      ? `${activeTerm.name} Officially Closed · Read-Only`
                      : "Term Disabled · Read-Only"}
                  </p>
                  <p className="text-[11px] text-rose-600 dark:text-rose-200 mt-0.5">
                    Only the School Admin can edit report card qualities or attendance counts after a term is closed.
                  </p>
                </div>
              </div>
            )}

            {activeStudent && (
              <>
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        avatarUrl={activeStudent.avatarUrl}
                        name={activeStudent.fullName}
                        size="md"
                      />
                      <div>
                        <h2 className="text-base font-extrabold">{activeStudent.fullName}</h2>
                        <p className="text-[11px] text-slate-500">
                          {activeStudent.matricOrAdmissionNo} ·{" "}
                          {activeTerm ? `${activeTerm.name} (${activeTerm.sessionName})` : "Current Term"} · Avg:{" "}
                          {Number(activeStudent.overallAverage || 0).toFixed(1)}%
                          {activeStudent.overallOrdinal ? ` (${activeStudent.overallOrdinal})` : ""}
                        </p>
                      </div>
                    </div>
                    <StatusBadge
                      status={`${draftRatedCount}/${totalTraitsCount} Rated`}
                      variant={draftRatedCount >= totalTraitsCount && totalTraitsCount > 0 ? "emerald" : "indigo"}
                    />
                  </div>

                  {/* Term Attendance Breakdown matching mobile */}
                  <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold flex items-center gap-1.5">
                            <CalendarCheck className="h-3.5 w-3.5 text-emerald-500" />
                            Term Attendance Breakdown ({activeTerm?.name || "Term"})
                          </span>
                          {activeStudent.isAttendanceAuto && (
                            <span className="rounded-md bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                              Auto-filled from Roll Call
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {traitsData?.reportCardMeta?.daysSchoolOpened
                            ? `Out of ${traitsData.reportCardMeta.daysSchoolOpened} school days`
                            : "Auto-synced to Report Card"}
                          {activeStudent.attendanceAuto
                            ? ` · ${activeStudent.attendanceAuto.totalMarkedDays} roll call record(s)`
                            : ""}
                        </p>
                      </div>
                      {activeStudent.attendanceAuto && !isTermReadOnly && (
                        <button
                          type="button"
                          onClick={() => {
                            const auto = activeStudent.attendanceAuto;
                            setDaysPresent(String(auto.present ?? 0));
                            setDaysLate(String(auto.late ?? 0));
                            setDaysAbsent(String(auto.absent ?? 0));
                            setDaysExcused(String(auto.excused ?? 0));
                            toast.info("Synced all 4 counts from digital roll call!");
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 px-3 py-1.5 font-bold text-indigo-600 cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5" /> Sync Roll Call
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {[
                        { label: "Present", val: daysPresent, set: setDaysPresent, tone: "border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-700" },
                        { label: "Late", val: daysLate, set: setDaysLate, tone: "border-amber-200 bg-amber-50/50 dark:bg-amber-950/20 text-amber-700" },
                        { label: "Absent", val: daysAbsent, set: setDaysAbsent, tone: "border-rose-200 bg-rose-50/50 dark:bg-rose-950/20 text-rose-700" },
                        { label: "Excused", val: daysExcused, set: setDaysExcused, tone: "border-sky-200 bg-sky-50/50 dark:bg-sky-950/20 text-sky-700" },
                      ].map((box) => (
                        <div key={box.label} className={`rounded-xl border p-2.5 ${box.tone}`}>
                          <label className="block text-[10px] font-extrabold uppercase mb-1">
                            {box.label}
                          </label>
                          <input
                            type="number"
                            min={0}
                            disabled={isTermReadOnly}
                            value={box.val}
                            onChange={(e) => box.set(e.target.value)}
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono font-bold text-slate-900 dark:text-white"
                          />
                        </div>
                      ))}
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-200">
                        Form Teacher Remark ({activeTerm?.name || "Report Card"})
                      </label>
                      <textarea
                        rows={2}
                        disabled={isTermReadOnly}
                        value={teacherRemark}
                        onChange={(e) => setTeacherRemark(e.target.value)}
                        placeholder="Optional terminal comment for this student's report sheet..."
                        className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2.5"
                      />
                    </div>
                  </div>
                </div>

                {categories.map((cat: any) => (
                  <div
                    key={cat.key}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs"
                  >
                    <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-indigo-500" />
                      {cat.title}
                    </h3>
                    <div className="space-y-2.5">
                      {(cat.items || []).map((item: any) => (
                        <div
                          key={item.key}
                          className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2"
                        >
                          <span className="font-semibold">{item.label}</span>
                          <div className="flex gap-1.5">
                            {scaleValues.map((val) => (
                              <button
                                key={val}
                                type="button"
                                disabled={isTermReadOnly}
                                onClick={() =>
                                  setRatings((prev) => ({
                                    ...prev,
                                    [item.key]: val,
                                  }))
                                }
                                className={`h-7 w-7 rounded-lg font-bold cursor-pointer disabled:opacity-50 ${
                                  ratings[item.key] === val
                                    ? "bg-indigo-600 text-white"
                                    : "border border-slate-200 dark:border-slate-700 text-slate-500"
                                }`}
                              >
                                {val}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
