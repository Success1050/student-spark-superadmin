"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Eye, FileText, Loader2, MessageSquareWarning, Pencil, Printer, Search } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import type { ExamPaperSessionOption, ExamPaperView, UpdateExamPaperBody } from "@/lib/api/teacher-portal.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { promptDialog } from "@/lib/utils/confirm";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { DataTableSkeleton, EmptyState, ErrorState, PaginationBar } from "@/components/ui/DataState";
import { ExamPaperEditor } from "@/components/features/exam-papers/ExamPaperEditor";
import { ClosedTermBanner } from "@/components/ui/ClosedTermBanner";
import {
  ExamPaperPreview,
  ExamStatusChip,
  formatExamDate,
  printExamPaper,
  questionCountText,
} from "@/components/features/exam-papers/exam-paper-shared";
import { STATIC_STALE_MS } from "@/lib/constants/query";

const PAGE_SIZE = 20;

type NamedRow = { id: string; name: string; classId?: string | null; courseCode?: string | null };
type StaffRow = { userId?: string | null; user?: { fullName?: string | null; email?: string | null } | null };
type TermsSession = {
  id: string;
  name: string;
  isCurrent?: boolean;
  isClosed?: boolean;
  terms?: Array<{ id: string; name: string; isCurrent?: boolean; isClosed?: boolean }>;
};

type AdminStatusTab = "PENDING_REVIEW" | "CHANGES_REQUESTED" | "APPROVED" | "ALL";

const TABS: Array<{ value: AdminStatusTab; label: string }> = [
  { value: "PENDING_REVIEW", label: "To review" },
  { value: "CHANGES_REQUESTED", label: "Changes requested" },
  { value: "APPROVED", label: "Approved" },
  { value: "ALL", label: "All" },
];

const btn =
  "inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50";

export default function SchoolAdminExamPapersPage() {
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const openId = searchParams.get("id") || "";

  const [status, setStatus] = useState<AdminStatusTab>("PENDING_REVIEW");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  // "" = all terms, else "term:<id>" or "session:<id>"
  const [termKey, setTermKey] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  // Wait a moment after typing before searching.
  useEffect(() => {
    const t = setTimeout(() => {
      const next = searchInput.trim();
      setSearch((prev) => {
        if (prev !== next) setPage(1);
        return next;
      });
    }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  /** Changing a filter goes back to page 1. */
  const withPageReset =
    <T,>(setter: (v: T) => void) =>
    (v: T) => {
      setter(v);
      setPage(1);
    };

  const openPaper = useCallback(
    (id: string | null) => {
      router.replace(id ? `${pathname}?id=${encodeURIComponent(id)}` : pathname, { scroll: false });
      if (typeof window !== "undefined") window.scrollTo({ top: 0 });
    },
    [router, pathname],
  );

  const { data: hierarchy } = useQuery({
    queryKey: ["web", "school-admin", "hierarchy", schoolId],
    queryFn: () => schoolAdminPortalApi.hierarchy(schoolId),
    staleTime: STATIC_STALE_MS,
    enabled: Boolean(schoolId),
  });
  const { data: termsRes } = useQuery({
    queryKey: ["web", "school-admin", "terms", schoolId],
    queryFn: () => schoolAdminPortalApi.terms(schoolId),
    staleTime: STATIC_STALE_MS,
    enabled: Boolean(schoolId),
  });
  const { data: staffRes } = useQuery({
    queryKey: ["web", "school-admin", "staff", schoolId],
    queryFn: () => schoolAdminPortalApi.staff(schoolId),
    enabled: Boolean(schoolId),
  });

  const classes: NamedRow[] = hierarchy?.allClasses || [];
  const subjects: NamedRow[] = useMemo(() => {
    const all: NamedRow[] = hierarchy?.allSubjects || [];
    return classId ? all.filter((s) => !s.classId || s.classId === classId) : all;
  }, [hierarchy, classId]);
  const teachers = useMemo(() => {
    const list: StaffRow[] = staffRes?.staff || [];
    return list
      .filter((m) => m.userId)
      .map((m) => ({ id: String(m.userId), name: m.user?.fullName || m.user?.email || "Teacher" }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [staffRes]);
  const sessions: ExamPaperSessionOption[] = useMemo(
    () =>
      ((termsRes?.sessions || []) as TermsSession[]).map((s) => ({
        id: s.id,
        name: s.name,
        isCurrent: Boolean(s.isCurrent),
        isClosed: Boolean(s.isClosed) || (Boolean(s.terms?.length) && (s.terms || []).every((t) => t.isClosed)),
        terms: (s.terms || []).map((t) => ({
          id: t.id,
          name: t.name,
          isCurrent: Boolean(t.isCurrent),
          isClosed: Boolean(t.isClosed),
        })),
      })),
    [termsRes],
  );

  const filters = {
    status,
    classId: classId || undefined,
    subjectId: subjectId || undefined,
    teacherId: teacherId || undefined,
    termId: termKey.startsWith("term:") ? termKey.slice(5) : undefined,
    sessionId: termKey.startsWith("session:") ? termKey.slice(8) : undefined,
    search: search || undefined,
    take: PAGE_SIZE,
    skip: (page - 1) * PAGE_SIZE,
  };

  const {
    data: listRes,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["web", "school-admin", "exam-papers", schoolId, filters],
    queryFn: () => schoolAdminPortalApi.examPapers(schoolId, filters),
    enabled: Boolean(schoolId) && !openId,
    // New papers from teachers show up without reloading (the notification socket also refreshes this).
    refetchOnWindowFocus: "always",
    refetchInterval: 60_000,
  });
  const items = listRes?.items || [];
  const total = listRes?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const counts = listRes?.statusCounts;

  const refreshList = () =>
    queryClient.invalidateQueries({ queryKey: ["web", "school-admin", "exam-papers", schoolId] });

  if (openId && schoolId) {
    return (
      <AdminPaperScreen
        schoolId={schoolId}
        id={openId}
        sessions={sessions}
        onBack={() => openPaper(null)}
        onChanged={refreshList}
      />
    );
  }

  const selectClass =
    "rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold";

  const countFor = (tab: AdminStatusTab) => {
    if (!counts) return null;
    if (tab === "ALL") return counts.PENDING_REVIEW + counts.CHANGES_REQUESTED + counts.APPROVED;
    return counts[tab];
  };

  return (
    <div className="space-y-5">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Academics"
        title="Exam Papers"
        subtitle="Check exam and test papers your teachers send. Approve them or ask for changes. Teachers can print only after you approve."
      />

      <div className="flex flex-wrap items-center gap-2 text-xs">
        {TABS.map((t) => {
          const n = countFor(t.value);
          const active = status === t.value;
          return (
            <button
              key={t.value}
              type="button"
              onClick={() => withPageReset(setStatus)(t.value)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-bold transition ${
                active
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
              }`}
            >
              {t.label}
              {n !== null ? (
                <span
                  className={`rounded-full px-1.5 text-[10px] ${
                    active ? "bg-white/25" : t.value === "PENDING_REVIEW" && n > 0 ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300" : "bg-slate-100 dark:bg-slate-800"
                  }`}
                >
                  {n}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search title, subject or teacher"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-2 pl-8 pr-3 text-xs font-semibold"
          />
        </div>
        <select value={termKey} onChange={(e) => withPageReset(setTermKey)(e.target.value)} className={selectClass} aria-label="Session and term">
          <option value="">All terms</option>
          {sessions.map((sess) => (
            <optgroup key={sess.id} label={`${sess.name}${sess.isClosed ? " (Closed)" : ""}`}>
              <option value={`session:${sess.id}`}>{sess.name} · Whole session</option>
              {sess.terms.map((t) => (
                <option key={t.id} value={`term:${t.id}`}>
                  {sess.name} · {t.name}
                  {t.isCurrent ? " (current)" : ""}
                  {t.isClosed ? " (Closed)" : ""}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <select
          value={classId}
          onChange={(e) => {
            setClassId(e.target.value);
            setSubjectId("");
            setPage(1);
          }}
          className={selectClass}
          aria-label="Class"
        >
          <option value="">All classes</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select value={subjectId} onChange={(e) => withPageReset(setSubjectId)(e.target.value)} className={selectClass} aria-label="Subject">
          <option value="">All subjects</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
              {s.courseCode ? ` (${s.courseCode})` : ""}
            </option>
          ))}
        </select>
        <select value={teacherId} onChange={(e) => withPageReset(setTeacherId)(e.target.value)} className={selectClass} aria-label="Teacher">
          <option value="">All teachers</option>
          {teachers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <DataTableSkeleton rows={6} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={status === "PENDING_REVIEW" ? "Nothing to review" : "No exam papers found"}
          description={
            status === "PENDING_REVIEW"
              ? "When a teacher sends an exam paper for approval, it shows here."
              : "Try another term, class, subject or teacher."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Teacher</th>
                  <th className="px-4 py-3">Questions</th>
                  <th className="px-4 py-3">Sent</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => openPaper(p.id)}
                    className="cursor-pointer hover:bg-indigo-50/60 dark:hover:bg-slate-800/60"
                  >
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                      {p.title}
                      {p.termName ? (
                        <span className="block text-[10px] font-semibold text-slate-400">
                          {[p.termName, p.sessionName].filter(Boolean).join(" · ")}
                          {(p.termIsClosed || p.isTermClosed) ? <span className="text-amber-600 dark:text-amber-400"> · Term closed</span> : null}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">{p.className}</td>
                    <td className="px-4 py-3">{p.subjectName}</td>
                    <td className="px-4 py-3">{p.teacherName}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{questionCountText(p.objectiveCount, p.theoryCount)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatExamDate(p.submittedAt || p.updatedAt)}</td>
                    <td className="px-4 py-3">
                      <ExamStatusChip status={p.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}

function AdminPaperScreen({
  schoolId,
  id,
  sessions,
  onBack,
  onChanged,
}: {
  schoolId: string;
  id: string;
  sessions: ExamPaperSessionOption[];
  onBack: () => void;
  onChanged: () => void;
}) {
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => ["web", "school-admin", "exam-paper", schoolId, id], [schoolId, id]);
  const { data: paper, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: () => schoolAdminPortalApi.examPaper(schoolId, id),
  });
  const [showAnswers, setShowAnswers] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState("");

  const setPaper = (p: ExamPaperView) => {
    queryClient.setQueryData(queryKey, p);
    onChanged();
  };

  const back = (
    <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
      <ArrowLeft className="h-3.5 w-3.5" /> Back to exam papers
    </button>
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        {back}
        <DataTableSkeleton rows={6} />
      </div>
    );
  }
  if (error || !paper) {
    return (
      <div className="space-y-4">
        {back}
        <ErrorState error={error || new Error("Exam paper not found.")} onRetry={() => void refetch()} />
      </div>
    );
  }

  // Closed term: admins are locked too (reopen from Sessions & Terms). Printing stays available.
  const termClosed = Boolean(
    (paper.termIsClosed || paper.isTermClosed) ||
      (paper.termId && sessions.some((s) => s.terms.some((t) => t.id === paper.termId && t.isClosed))) ||
      (!paper.termId && paper.sessionId && sessions.some((s) => s.id === paper.sessionId && s.isClosed)),
  );
  const canApprove = !termClosed && (paper.status === "PENDING_REVIEW" || paper.status === "CHANGES_REQUESTED");
  const canAskChanges = !termClosed && paper.status !== "CHANGES_REQUESTED";

  const save = async (body: UpdateExamPaperBody) => {
    try {
      const updated = await schoolAdminPortalApi.updateExamPaper(schoolId, paper.id, body);
      setPaper(updated);
      setEditing(false);
      toast.success("Changes saved.");
      return true;
    } catch (err) {
      toast.error(extractWebApiError(err));
      return false;
    }
  };

  const approve = async () => {
    const note = await promptDialog({
      title: "Approve this paper?",
      message: "The teacher will be told, and can then print it. You can add a short note (optional).",
      placeholder: "e.g. Well done. Print 45 copies.",
      confirmLabel: "Approve",
      required: false,
    });
    if (note === null) return;
    setBusy("approve");
    try {
      setPaper(await schoolAdminPortalApi.approveExamPaper(schoolId, paper.id, note.trim() || undefined));
      toast.success("Paper approved. The teacher has been told.");
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setBusy("");
    }
  };

  const askChanges = async () => {
    const note = await promptDialog({
      title: "Ask for changes",
      message: "Tell the teacher what to change. They will see this note.",
      placeholder: "e.g. Question 5 has two correct options. Please fix it.",
      confirmLabel: "Send to teacher",
      required: true,
      variant: "warning",
    });
    if (note === null) return;
    if (!note.trim()) {
      toast.error("Tell the teacher what to change.");
      return;
    }
    setBusy("changes");
    try {
      setPaper(await schoolAdminPortalApi.requestExamPaperChanges(schoolId, paper.id, note.trim()));
      toast.success("Sent back to the teacher with your note.");
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setBusy("");
    }
  };

  const details = [
    paper.teacherName ? `By ${paper.teacherName}` : "",
    paper.subjectName,
    paper.className,
    [paper.termName, paper.sessionName].filter(Boolean).join(" · "),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-5">
      {back}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">{paper.title}</h1>
              <ExamStatusChip status={paper.status} />
            </div>
            <p className="mt-0.5 text-xs text-slate-500">{details}</p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {questionCountText(paper.objectiveCount, paper.theoryCount)}
              {paper.submittedAt ? ` · Sent ${formatExamDate(paper.submittedAt)}` : ""}
            </p>
          </div>
          {!editing ? (
            <div className="flex flex-wrap items-center gap-2">
              {canApprove ? (
                <button
                  type="button"
                  onClick={() => void approve()}
                  disabled={Boolean(busy)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  {busy === "approve" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  Approve
                </button>
              ) : null}
              {canAskChanges ? (
                <button type="button" onClick={() => void askChanges()} disabled={Boolean(busy)} className={`${btn} text-amber-700 dark:text-amber-300`}>
                  {busy === "changes" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageSquareWarning className="h-3.5 w-3.5" />}
                  Ask for changes
                </button>
              ) : null}
              {!termClosed ? (
                <button type="button" onClick={() => setEditing(true)} disabled={Boolean(busy)} className={btn}>
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
              ) : null}
              <button type="button" onClick={() => printExamPaper(paper, "QUESTIONS")} className={btn}>
                <Printer className="h-3.5 w-3.5" /> Print question paper
              </button>
              <button type="button" onClick={() => printExamPaper(paper, "ANSWER_KEY")} className={btn}>
                <Printer className="h-3.5 w-3.5" /> Print answer key
              </button>
            </div>
          ) : null}
        </div>
        {termClosed ? <ClosedTermBanner termName={paper.termName} sessionName={paper.sessionName} isAdmin /> : null}
        {paper.reviewNote && paper.status !== "PENDING_REVIEW" ? (
          <div
            className={`rounded-xl px-3 py-2 text-xs ${
              paper.status === "CHANGES_REQUESTED"
                ? "border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200"
                : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200"
            }`}
          >
            <p className="font-bold">
              {paper.status === "CHANGES_REQUESTED" ? "Changes asked for" : "Approval note"}
              {paper.reviewedByName ? ` by ${paper.reviewedByName}` : ""}
              {paper.reviewedAt ? ` (${formatExamDate(paper.reviewedAt)})` : ""}:
            </p>
            <p className="mt-0.5 whitespace-pre-wrap">{paper.reviewNote}</p>
          </div>
        ) : null}
        {paper.status === "APPROVED" && !paper.reviewNote ? (
          <p className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            Approved{paper.reviewedByName ? ` by ${paper.reviewedByName}` : ""}
            {paper.reviewedAt ? ` on ${formatExamDate(paper.reviewedAt)}` : ""}.
          </p>
        ) : null}
      </div>

      {editing && !termClosed ? (
        <ExamPaperEditor
          key={`${paper.id}-${paper.updatedAt}`}
          paper={paper}
          sessions={sessions}
          onSave={save}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className="space-y-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
            <input type="checkbox" checked={showAnswers} onChange={(e) => setShowAnswers(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
            <Eye className="h-3.5 w-3.5" /> Show answers
          </label>
          <ExamPaperPreview paper={paper} showAnswers={showAnswers} />
        </div>
      )}
    </div>
  );
}
