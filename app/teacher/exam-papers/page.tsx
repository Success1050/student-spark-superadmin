"use client";

import React, { useCallback, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Copy,
  Eye,
  FileText,
  Loader2,
  Plus,
  Printer,
  Trash2,
  Undo2,
} from "lucide-react";
import {
  teacherPortalApi,
  type ExamPaperListItem,
  type ExamPaperSessionOption,
  type ExamPaperStatus,
  type ExamPaperView,
  type UpdateExamPaperBody,
} from "@/lib/api/teacher-portal.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { confirmDialog } from "@/lib/utils/confirm";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { DataTableSkeleton, EmptyState, ErrorState } from "@/components/ui/DataState";
import { ExamPaperEditor } from "@/components/features/exam-papers/ExamPaperEditor";
import { ClosedTermBanner } from "@/components/ui/ClosedTermBanner";
import { NewExamPaperForm } from "@/components/features/exam-papers/NewExamPaperForm";
import {
  DIFFICULTY_LABELS,
  ExamPaperPreview,
  ExamStatusChip,
  formatExamDate,
  printExamPaper,
  questionCountText,
} from "@/components/features/exam-papers/exam-paper-shared";

const STATUS_FILTERS: Array<{ value: "" | ExamPaperStatus; label: string }> = [
  { value: "", label: "All" },
  { value: "DRAFT", label: "Drafts" },
  { value: "PENDING_REVIEW", label: "Waiting for approval" },
  { value: "CHANGES_REQUESTED", label: "Changes requested" },
  { value: "APPROVED", label: "Approved" },
];

const btn =
  "inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50";
const primaryBtn =
  "inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50";

export default function TeacherExamPapersPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const openId = searchParams.get("id") || "";
  const [creating, setCreating] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"" | ExamPaperStatus>("");
  const [classFilter, setClassFilter] = useState("");

  const openPaper = useCallback(
    (id: string | null) => {
      setCreating(false);
      router.replace(id ? `${pathname}?id=${encodeURIComponent(id)}` : pathname, { scroll: false });
      if (typeof window !== "undefined") window.scrollTo({ top: 0 });
    },
    [router, pathname],
  );

  const { data: options, isLoading: optionsLoading } = useQuery({
    queryKey: ["web", "teacher", "exam-papers", "options"],
    queryFn: () => teacherPortalApi.examPaperOptions(),
  });

  const {
    data: papers = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["web", "teacher", "exam-papers", "list", statusFilter, classFilter],
    queryFn: () =>
      teacherPortalApi.examPapers({ status: statusFilter || undefined, classId: classFilter || undefined }),
    enabled: !openId && !creating,
    // While a paper waits for the admin, check again every 45s (the notification socket refreshes approvals instantly).
    refetchOnWindowFocus: "always",
    refetchInterval: (query) =>
      (query.state.data || []).some((p) => p.status === "PENDING_REVIEW") ? 45_000 : false,
  });

  const refreshList = () => queryClient.invalidateQueries({ queryKey: ["web", "teacher", "exam-papers", "list"] });

  if (openId) {
    return <TeacherPaperScreen id={openId} sessions={options?.sessions || []} onBack={() => openPaper(null)} onOpen={openPaper} onChanged={refreshList} />;
  }

  if (creating) {
    return (
      <div className="space-y-5">
        <PortalPageHeader
          eyebrow="Exam Papers"
          title="New exam paper"
          subtitle="Pick the class and subject, say how many questions you want, and give your notes. AI writes the questions; you check them before sending."
        />
        {optionsLoading || !options ? (
          <DataTableSkeleton rows={4} />
        ) : (
          <NewExamPaperForm
            options={options}
            onCancel={() => setCreating(false)}
            onGenerated={(paper) => {
              void refreshList();
              queryClient.setQueryData(["web", "teacher", "exam-papers", "paper", paper.id], paper);
              openPaper(paper.id);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PortalPageHeader
        backHref="/teacher"
        eyebrow="Assessments"
        title="Exam Papers"
        subtitle="Let AI write exam or test questions from your notes. Check them, send to your school admin, and print once approved."
        actions={
          <button data-tour="exam-papers-new" type="button" onClick={() => setCreating(true)} className={primaryBtn}>
            <Plus className="h-4 w-4" /> New paper
          </button>
        }
      />

      <div data-tour="exam-papers-filters" className="flex flex-wrap items-center gap-2 text-xs">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.value || "ALL"}
            type="button"
            onClick={() => setStatusFilter(f.value)}
            className={`rounded-xl border px-3 py-1.5 font-bold transition ${
              statusFilter === f.value
                ? "border-indigo-600 bg-indigo-600 text-white"
                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
            }`}
          >
            {f.label}
          </button>
        ))}
        {(options?.classes.length || 0) > 1 ? (
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label="Class"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
          >
            <option value="">All classes</option>
            {options?.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {isLoading ? (
        <DataTableSkeleton rows={5} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : papers.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={statusFilter || classFilter ? "No papers here" : "No exam papers yet"}
          description={
            statusFilter || classFilter
              ? "Try another filter."
              : "Tap “New paper” to let AI write exam or test questions from your notes."
          }
          action={
            !statusFilter && !classFilter ? (
              <button type="button" onClick={() => setCreating(true)} className={primaryBtn}>
                <Plus className="h-4 w-4" /> New paper
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {papers.map((p) => (
            <PaperCard key={p.id} paper={p} onOpen={() => openPaper(p.id)} />
          ))}
        </div>
      )}
    </div>
  );
}

function PaperCard({ paper, onOpen }: { paper: ExamPaperListItem; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex flex-col gap-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 text-left text-xs shadow-xs transition hover:-translate-y-0.5 hover:border-indigo-300 dark:hover:border-indigo-600"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-extrabold text-slate-900 dark:text-white">{paper.title}</p>
          <p className="truncate text-[11px] text-slate-500">
            {paper.subjectName} · {paper.className}
          </p>
        </div>
        <ExamStatusChip status={paper.status} />
      </div>
      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
        {questionCountText(paper.objectiveCount, paper.theoryCount)}
        {paper.difficulty ? ` · ${DIFFICULTY_LABELS[paper.difficulty] || paper.difficulty}` : ""}
      </p>
      {paper.status === "CHANGES_REQUESTED" && paper.reviewNote ? (
        <p className="line-clamp-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
          Admin says: {paper.reviewNote}
        </p>
      ) : null}
      <p className="text-[10px] text-slate-400">
        {(paper.termIsClosed || paper.isTermClosed) ? <span className="mr-1 font-bold text-amber-600 dark:text-amber-400">Term closed ·</span> : null}
        {[paper.termName, paper.sessionName].filter(Boolean).join(" · ")}
        {paper.updatedAt ? ` · Updated ${formatExamDate(paper.updatedAt)}` : ""}
      </p>
    </button>
  );
}

function TeacherPaperScreen({
  id,
  sessions,
  onBack,
  onOpen,
  onChanged,
}: {
  id: string;
  sessions: ExamPaperSessionOption[];
  onBack: () => void;
  onOpen: (id: string) => void;
  onChanged: () => void;
}) {
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => ["web", "teacher", "exam-papers", "paper", id], [id]);
  const { data: paper, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: () => teacherPortalApi.examPaper(id),
    refetchOnWindowFocus: "always",
    refetchInterval: (query) => (query.state.data?.status === "PENDING_REVIEW" ? 45_000 : false),
  });
  const [showAnswers, setShowAnswers] = useState(false);
  const [busy, setBusy] = useState("");

  const setPaper = (p: ExamPaperView) => {
    queryClient.setQueryData(queryKey, p);
    onChanged();
  };

  const act = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setBusy("");
    }
  };

  const header = (
    <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
      <ArrowLeft className="h-3.5 w-3.5" /> Back to my exam papers
    </button>
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        {header}
        <DataTableSkeleton rows={6} />
      </div>
    );
  }
  if (error || !paper) {
    return (
      <div className="space-y-4">
        {header}
        <ErrorState error={error || new Error("Exam paper not found.")} onRetry={() => void refetch()} />
      </div>
    );
  }

  // A closed term makes the paper read-only (approved papers can still be printed).
  const termClosed = Boolean(
    (paper.termIsClosed || paper.isTermClosed) ||
      (paper.termId && sessions.some((s) => s.terms.some((t) => t.id === paper.termId && t.isClosed))) ||
      (!paper.termId && paper.sessionId && sessions.some((s) => s.id === paper.sessionId && s.isClosed)),
  );
  const editable = (paper.status === "DRAFT" || paper.status === "CHANGES_REQUESTED") && !termClosed;

  const save = async (body: UpdateExamPaperBody) => {
    try {
      const updated = await teacherPortalApi.updateExamPaper(paper.id, body);
      setPaper(updated);
      toast.success("Saved.");
      return true;
    } catch (err) {
      toast.error(extractWebApiError(err));
      return false;
    }
  };

  const saveAndSend = async (body: UpdateExamPaperBody, changed: boolean) => {
    const ok = await confirmDialog({
      title: "Send for approval?",
      message: "Your school admin will check this paper. You can't change it while it is waiting, unless you take it back.",
      confirmLabel: "Send",
    });
    if (!ok) return;
    try {
      if (changed) await teacherPortalApi.updateExamPaper(paper.id, body);
      const sent = await teacherPortalApi.submitExamPaper(paper.id);
      setPaper(sent);
      toast.success("Sent to your school admin for approval.");
    } catch (err) {
      toast.error(extractWebApiError(err));
      void refetch();
    }
  };

  const withdraw = () =>
    act("withdraw", async () => {
      const ok = await confirmDialog({
        title: "Take back this paper?",
        message: "It goes back to your drafts so you can change it. You will need to send it again.",
        confirmLabel: "Take back",
      });
      if (!ok) return;
      setPaper(await teacherPortalApi.withdrawExamPaper(paper.id));
      toast.success("The paper is back in your drafts.");
    });

  const duplicate = () =>
    act("duplicate", async () => {
      const copy = await teacherPortalApi.duplicateExamPaper(paper.id);
      queryClient.setQueryData(["web", "teacher", "exam-papers", "paper", copy.id], copy);
      onChanged();
      toast.success("Copy made. You can now change it.");
      onOpen(copy.id);
    });

  const remove = () =>
    act("delete", async () => {
      const ok = await confirmDialog({
        title: "Delete this paper?",
        message: "This can't be undone.",
        confirmLabel: "Delete",
        variant: "danger",
      });
      if (!ok) return;
      await teacherPortalApi.deleteExamPaper(paper.id);
      queryClient.removeQueries({ queryKey });
      onChanged();
      toast.success("Paper deleted.");
      onBack();
    });

  const subtitle = [paper.subjectName, paper.className, paper.termName, paper.sessionName].filter(Boolean).join(" · ");

  return (
    <div className="space-y-5">
      {header}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">{paper.title}</h1>
              <ExamStatusChip status={paper.status} />
            </div>
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
            <p className="mt-0.5 text-[11px] text-slate-400">{questionCountText(paper.objectiveCount, paper.theoryCount)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {paper.status === "APPROVED" ? (
              <>
                <button type="button" onClick={() => printExamPaper(paper, "QUESTIONS")} className={primaryBtn}>
                  <Printer className="h-3.5 w-3.5" /> Print question paper
                </button>
                <button type="button" onClick={() => printExamPaper(paper, "ANSWER_KEY")} className={btn}>
                  <Printer className="h-3.5 w-3.5" /> Print answer key
                </button>
              </>
            ) : null}
            {paper.status === "PENDING_REVIEW" && !termClosed ? (
              <button type="button" onClick={() => void withdraw()} disabled={Boolean(busy)} className={btn}>
                {busy === "withdraw" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Undo2 className="h-3.5 w-3.5" />}
                Take back to edit
              </button>
            ) : null}
            {paper.status === "APPROVED" || paper.status === "PENDING_REVIEW" ? (
              <button type="button" onClick={() => void duplicate()} disabled={Boolean(busy)} className={btn}>
                {busy === "duplicate" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Copy className="h-3.5 w-3.5" />}
                Make a copy
              </button>
            ) : null}
            {paper.status !== "APPROVED" && !termClosed ? (
              <button
                type="button"
                onClick={() => void remove()}
                disabled={Boolean(busy)}
                className={`${btn} text-rose-600 dark:text-rose-400`}
              >
                {busy === "delete" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                Delete
              </button>
            ) : null}
          </div>
        </div>

        {termClosed ? <ClosedTermBanner termName={paper.termName} sessionName={paper.sessionName} /> : null}
        {paper.status === "CHANGES_REQUESTED" && paper.reviewNote ? (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
            <p className="font-bold">
              {paper.reviewedByName || "Your school admin"} asked for changes
              {paper.reviewedAt ? ` (${formatExamDate(paper.reviewedAt)})` : ""}:
            </p>
            <p className="mt-0.5 whitespace-pre-wrap">{paper.reviewNote}</p>
          </div>
        ) : null}
        {paper.status === "PENDING_REVIEW" ? (
          <p className="rounded-xl bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
            Waiting for your school admin to approve. You can print it once it is approved.
          </p>
        ) : null}
        {paper.status === "APPROVED" ? (
          <p className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            Approved{paper.reviewedByName ? ` by ${paper.reviewedByName}` : ""}
            {paper.reviewedAt ? ` on ${formatExamDate(paper.reviewedAt)}` : ""}. To save as PDF, click Print and choose
            &ldquo;Save as PDF&rdquo;.
            {paper.reviewNote ? <span className="mt-1 block font-normal">Note: {paper.reviewNote}</span> : null}
          </p>
        ) : null}
        {paper.status === "DRAFT" && !termClosed ? (
          <p className="rounded-xl bg-indigo-50 dark:bg-indigo-950/40 px-3 py-2 text-xs font-semibold text-indigo-800 dark:text-indigo-300">
            Read every question. Fix anything wrong, then click &ldquo;Send for approval&rdquo;.
          </p>
        ) : null}
      </div>

      {editable ? (
        <ExamPaperEditor
          key={`${paper.id}-${paper.updatedAt}-${paper.status}`}
          paper={paper}
          sessions={sessions}
          onSave={save}
          sendAction={{ label: "Send for approval", onSend: saveAndSend }}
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
