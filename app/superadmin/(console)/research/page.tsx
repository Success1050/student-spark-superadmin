"use client";

import { PostAttachmentPicker } from "@/components/features/research/PostAttachmentPicker";
import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BookOpen,
  ExternalLink,
  Globe2,
  Image as ImageIcon,
  Mail,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  ClipboardPaste,
  CalendarClock,
  Clock,
  Rocket,
  XCircle,
} from "lucide-react";
import { commsApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { saKeys, useOpportunitiesList } from "@/hooks/useSuperAdminQueries";
import {
  refreshAdminJobs,
  trackBackgroundJob,
} from "@/hooks/useBackgroundJobNotifications";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { CuratedOpportunityRow } from "@/lib/types/super-admin";
import { formatDate, formatRelativeTime, decodeHtmlEntities } from "@/lib/utils/format";
import { confirmDialog } from "@/lib/utils/confirm";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalDialog } from "@/components/ui/ModalDialog";
import {
  ErrorState,
  DataTableSkeleton,
  EmptyState,
  PaginationBar,
} from "@/components/ui/DataState";
import { OpportunityReviewDrawer } from "@/components/features/research/OpportunityReviewDrawer";
import { PastePostsModal } from "@/components/features/research/PastePostsModal";
import { AdminBroadcastsTab } from "@/components/features/research/AdminBroadcastsTab";
import { ParentAdmissionsHubTab } from "@/components/features/research/ParentAdmissionsHubTab";
import {
  PostingTimesModal,
  SchedulePostDialog,
  formatScheduleTime,
} from "@/components/features/research/PostSchedule";

function ResearchAndCommsContent() {
  const queryClient = useQueryClient();
  const [section, setSection] = useState<
    "OPPORTUNITIES" | "BROADCASTS" | "PARENT_ADS_ADMISSIONS"
  >("OPPORTUNITIES");

  // Queue Filters
  const [status, setStatus] = useState("PENDING_REVIEW");
  const [category, setCategory] = useState("ALL");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [page, setPage] = useState(1);

  const [reviewItem, setReviewItem] = useState<CuratedOpportunityRow | null>(
    null,
  );
  const [researchModalOpen, setResearchModalOpen] = useState(false);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [pasteModalOpen, setPasteModalOpen] = useState(false);

  // AI Research Trigger State
  const [resCategories, setResCategories] = useState<string[]>([
    "SCHOLARSHIP",
    "NEWS",
    "JOB_VACANCY",
    "ACADEMIC_EVENT",
    "GRANT_HACKATHON",
  ]);
  const [resQuery, setResQuery] = useState("");
  const [resMaxPerSource, setResMaxPerSource] = useState(5);
  const [triggering, setTriggering] = useState(false);

  // Manual Creation State
  const [mCategory, setMCategory] = useState("SCHOLARSHIP");
  const [mTitle, setMTitle] = useState("");
  const [mSummary, setMSummary] = useState("");
  const [mApplyUrl, setMApplyUrl] = useState("");
  const [mImageUrl, setMImageUrl] = useState("");
  const [mAttachment, setMAttachment] = useState<{ url: string; name: string }>({ url: "", name: "" });
  const [mOrg, setMOrg] = useState("");
  const [mBenefit, setMBenefit] = useState("");
  const [mTargetScope, setMTargetScope] = useState("ALL");
  /** PUBLISH now, SCHEDULE into the next free posting time, or QUEUE for review. */
  const [mWhen, setMWhen] = useState<"PUBLISH" | "SCHEDULE" | "QUEUE">("PUBLISH");
  const [scheduleTarget, setScheduleTarget] = useState<CuratedOpportunityRow | null>(null);
  const [timesOpen, setTimesOpen] = useState(false);
  const [schedulingPage, setSchedulingPage] = useState(false);
  const [mNotifyUsers, setMNotifyUsers] = useState(true);
  const [savingManual, setSavingManual] = useState(false);
  const [backfilling, setBackfilling] = useState(false);

  const {
    data: oppData,
    isLoading: oppLoading,
    isError: oppIsError,
    error: oppError,
    refetch: refetchOpp,
  } = useOpportunitiesList(
    {
      status,
      category: category !== "ALL" ? category : undefined,
      search: debouncedSearch || undefined,
      page,
      limit: 18,
    },
    section === "OPPORTUNITIES",
  );

  const { data: runsData } = useQuery({
    queryKey: saKeys.oppRuns(),
    queryFn: () => commsApi.listResearchRuns(),
    enabled: section === "OPPORTUNITIES",
    // A research run happens in the background on the server: poll while one is running.
    refetchInterval: (query) => {
      const runs = (query.state.data as { runs?: { status?: string }[] } | undefined)?.runs || [];
      return runs.some((r) => r.status === "RUNNING") ? 5000 : false;
    },
  });

  // When a running research run finishes, refresh the opportunities list. The
  // completion toast comes from the global background-task watcher in the shell
  // (useBackgroundJobNotifications), so this only covers the page's own data
  // (including runs started by another operator or the scheduler).
  const runningRunIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const runs: { id: string; status?: string }[] = runsData?.runs || [];
    const nowRunning = new Set(runs.filter((r) => r.status === "RUNNING").map((r) => r.id));
    const finished = [...runningRunIdsRef.current].some((id) => !nowRunning.has(id));
    if (finished) {
      void queryClient.invalidateQueries({ queryKey: ["sa", "comms"] });
      void queryClient.invalidateQueries({ queryKey: ["sa", "dashboard"] });
    }
    runningRunIdsRef.current = nowRunning;
  }, [runsData, queryClient]);

  const statusCounts = oppData?.statusCounts || {
    PENDING_REVIEW: 0,
    SCHEDULED: 0,
    APPROVED: 0,
    REJECTED: 0,
    ARCHIVED: 0,
  };

  const handleRunResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setTriggering(true);
    try {
      const res = await commsApi.triggerResearch({
        categories: resCategories,
        customQuery: resQuery.trim() || undefined,
        maxPerSource: resMaxPerSource,
      });
      if (res.alreadyRunning || !res.started) {
        toast.info(res.message);
      } else {
        toast.success(res.message);
        trackBackgroundJob(res.jobId);
        void refreshAdminJobs(queryClient);
      }
      setResearchModalOpen(false);
      setStatus("PENDING_REVIEW");
      // The run continues in the background; start polling its status right away.
      void queryClient.invalidateQueries({ queryKey: saKeys.oppRuns() });
      void queryClient.invalidateQueries({ queryKey: ["sa", "comms"] });
      void queryClient.invalidateQueries({ queryKey: ["sa", "dashboard"] });
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setTriggering(false);
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    // News is for reading, so the link is optional there.
    if (!mTitle.trim() || !mSummary.trim() || (mCategory !== "NEWS" && !mApplyUrl.trim())) return;
    setSavingManual(true);
    try {
      const res = await commsApi.createOpportunity({
        category: mCategory,
        title: mTitle.trim(),
        summary: mSummary.trim(),
        applyUrl: mApplyUrl.trim() || undefined,
        imageUrl: mImageUrl.trim() || undefined,
        attachmentUrl: mAttachment.url || undefined,
        attachmentName: mAttachment.name || undefined,
        organizationName: mOrg.trim() || undefined,
        benefitOrSalary: mBenefit.trim() || undefined,
        targetScope: mTargetScope,
        publishImmediately: mWhen === "PUBLISH",
        notifyUsers: mNotifyUsers,
        ...(mWhen === "SCHEDULE" ? { scheduleAt: "AUTO" } : {}),
      });
      toast.success(
        mWhen === "SCHEDULE"
          ? `Scheduled for ${formatScheduleTime(res?.scheduledFor)}.`
          : mWhen === "PUBLISH"
            ? "Published."
            : "Saved for review.",
      );
      setManualModalOpen(false);
      setMTitle("");
      setMSummary("");
      setMApplyUrl("");
      setMImageUrl("");
      setMAttachment({ url: "", name: "" });
      void queryClient.invalidateQueries({ queryKey: ["sa", "comms"] });
      void queryClient.invalidateQueries({ queryKey: ["sa", "dashboard"] });
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSavingManual(false);
    }
  };

  const handleBackfillImages = async () => {
    setBackfilling(true);
    try {
      const res = await commsApi.backfillOpportunityImages(30);
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ["sa", "comms"] });
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBackfilling(false);
    }
  };

  const publishScheduledNow = async (item: CuratedOpportunityRow) => {
    const ok = await confirmDialog({
      title: "Publish now?",
      message: `"${decodeHtmlEntities(item.title)}" will go live straight away instead of at its scheduled time.`,
      confirmLabel: "Publish now",
    });
    if (!ok) return;
    try {
      await commsApi.approveOpportunity(item.id, { notifyUsers: item.scheduledNotify !== false });
      toast.success("Published.");
      void queryClient.invalidateQueries({ queryKey: ["sa", "comms"] });
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const unschedule = async (item: CuratedOpportunityRow) => {
    try {
      await commsApi.unscheduleOpportunity(item.id);
      toast.success("Taken off the schedule. It is back in Pending Review.");
      void queryClient.invalidateQueries({ queryKey: ["sa", "comms"] });
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  // Puts every post on this page of Pending Review into the next free posting times, in order.
  const scheduleThisPage = async () => {
    const ids = (oppData?.data || []).map((i: CuratedOpportunityRow) => i.id);
    if (!ids.length) return;
    const ok = await confirmDialog({
      title: `Schedule ${ids.length} post${ids.length === 1 ? "" : "s"}?`,
      message: "They go into your next free posting times, in the order shown, and users are notified when each goes live.",
      confirmLabel: "Schedule",
    });
    if (!ok) return;
    setSchedulingPage(true);
    try {
      const res = await commsApi.scheduleManyOpportunities(ids, true);
      const done = res.results.filter((r) => r.scheduledFor).length;
      const failed = res.results.length - done;
      toast.success(`${done} scheduled${failed ? `, ${failed} could not be scheduled` : ""}.`);
      void queryClient.invalidateQueries({ queryKey: ["sa", "comms"] });
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSchedulingPage(false);
    }
  };

  const handleDelete = async (id: string) => {
    const confirmed = await confirmDialog({
      title: "Delete Item Permanently?",
      message: "Delete this item permanently? This action cannot be undone.",
      confirmLabel: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      await commsApi.deleteOpportunity(id);
      toast.success("Deleted.");
      void queryClient.invalidateQueries({ queryKey: ["sa", "comms"] });
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Section Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 text-xs">
          <button
            type="button"
            onClick={() => setSection("OPPORTUNITIES")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 font-bold cursor-pointer ${
              section === "OPPORTUNITIES"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <Globe2 className="h-4 w-4" />
            AI Opportunities & Review Queue ({statusCounts.PENDING_REVIEW} pending)
          </button>
          <button
            type="button"
            onClick={() => setSection("BROADCASTS")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 font-bold cursor-pointer ${
              section === "BROADCASTS"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <Mail className="h-4 w-4" />
            Announcements &amp; Welcome
          </button>
          <button
            type="button"
            onClick={() => setSection("PARENT_ADS_ADMISSIONS")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 font-bold cursor-pointer ${
              section === "PARENT_ADS_ADMISSIONS"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <Sparkles className="h-4 w-4" />
            Parents, Circulars, Ads &amp; Admissions
          </button>
        </div>

        {section === "OPPORTUNITIES" && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              href="/superadmin/operations?tab=marketplace"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <BookOpen className="h-3.5 w-3.5 text-indigo-500" />
              AI Book Discovery →
            </Link>

            <button
              type="button"
              onClick={handleBackfillImages}
              disabled={backfilling}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              <ImageIcon className="h-3.5 w-3.5 text-emerald-500" />
              {backfilling ? "Fetching Images..." : "Fetch Missing Images"}
            </button>

            <button
              type="button"
              onClick={() => setPasteModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 px-3.5 py-2 font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 cursor-pointer"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              Paste posts
            </button>

            <button
              type="button"
              onClick={() => setManualModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Manual Post
            </button>

            <button
              type="button"
              onClick={() => setResearchModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 font-bold text-white shadow-sm hover:from-indigo-500 hover:to-violet-500 cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-amber-300" />
              Run AI Web Research
            </button>
          </div>
        )}
      </div>

      {section === "BROADCASTS" ? (
        <AdminBroadcastsTab />
      ) : section === "PARENT_ADS_ADMISSIONS" ? (
        <ParentAdmissionsHubTab />
      ) : (
        <div className="space-y-5 text-xs">
          {/* Status + Category Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: "PENDING_REVIEW", label: `Pending Review (${statusCounts.PENDING_REVIEW})` },
                { key: "SCHEDULED", label: `Scheduled (${statusCounts.SCHEDULED ?? 0})` },
                { key: "APPROVED", label: `Approved / Live (${statusCounts.APPROVED})` },
                { key: "REJECTED", label: `Rejected (${statusCounts.REJECTED})` },
                { key: "ARCHIVED", label: `Archived (${statusCounts.ARCHIVED})` },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => {
                    setStatus(s.key);
                    setPage(1);
                  }}
                  className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer ${
                    status === s.key
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTimesOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 font-bold cursor-pointer"
                title="Set the daily times scheduled posts go live"
              >
                <Clock className="h-3.5 w-3.5 text-indigo-500" /> Posting times
              </button>
              {status === "PENDING_REVIEW" && (oppData?.data?.length || 0) > 0 && (
                <button
                  type="button"
                  disabled={schedulingPage}
                  onClick={scheduleThisPage}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 font-bold text-white disabled:opacity-60 cursor-pointer"
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  {schedulingPage ? "Scheduling..." : "Schedule all on this page"}
                </button>
              )}
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              >
                <option value="ALL">All Categories</option>
                <option value="SCHOLARSHIP">Scholarships</option>
                <option value="NEWS">Education News</option>
                <option value="JOB_VACANCY">Online Job Vacancies</option>
                <option value="ACADEMIC_EVENT">Academic Events</option>
                <option value="GRANT_HACKATHON">Grants & Hackathons</option>
              </select>

              <div className="relative w-56">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search opportunities..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2 pl-8 pr-3"
                />
              </div>
            </div>
          </div>

          {/* Opportunities Cards Grid */}
          {oppIsError && !oppData ? (
            <ErrorState
              title="Couldn't load opportunities"
              error={oppError}
              onRetry={() => void refetchOpp()}
            />
          ) : oppLoading ? (
            <DataTableSkeleton rows={6} />
          ) : !oppData?.data?.length ? (
            <EmptyState
              icon={Sparkles}
              title={`No items in ${status.replace(/_/g, " ")}`}
              description={
                status === "SCHEDULED"
                  ? "Nothing scheduled. Use Add to schedule in Paste posts, or Schedule on a post in Pending Review."
                  : "Click Run AI Web Research above to scrape & verify fresh scholarships, news, jobs, and events from legitimate sources."
              }
            />
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {oppData.data.map((item: CuratedOpportunityRow) => (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs hover:border-indigo-300 dark:hover:border-indigo-500/40 transition-colors"
                  >
                    <div className="space-y-2.5">
                      {item.imageUrl && (
                        <div className="mb-3 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
                          <img
                            src={decodeHtmlEntities(item.imageUrl)}
                            alt=""
                            loading="lazy"
                            className="h-36 w-full object-cover"
                            onError={(e) => {
                              if (e.currentTarget.parentElement) {
                                e.currentTarget.parentElement.style.display = "none";
                              }
                            }}
                          />
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          <StatusBadge label={item.category} />
                          <StatusBadge label={item.targetScope} tone="slate" />
                          {item.isPinned && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-600">
                              <Pin className="h-3 w-3" /> Pinned
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          {item.aiConfidenceScore}% fit
                        </span>
                      </div>

                      <h4 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                        {decodeHtmlEntities(item.title)}
                      </h4>
                      <p className="text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                        {decodeHtmlEntities(item.summary)}
                      </p>

                      {item.scheduledFor && item.status === "PENDING_REVIEW" && (
                        <div className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 px-2 py-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                          <CalendarClock className="h-3.5 w-3.5" />
                          Goes live {formatScheduleTime(item.scheduledFor)}
                          {item.scheduledNotify === false ? " · no notification" : ""}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        <span>Source: {item.sourceDomain || item.sourceName}</span>
                        {item.deadlineAt && (
                          <span>Deadline: {formatDate(item.deadlineAt)}</span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                      <div className="flex items-center gap-1.5">
                        <a
                          href={item.applyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-500 hover:text-indigo-600"
                          title="Open Original URL"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Delete Item"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {item.status === "PENDING_REVIEW" && item.scheduledFor ? (
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => unschedule(item)}
                            className="inline-flex items-center gap-1 rounded-lg p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                            title="Take off the schedule"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setScheduleTarget(item)}
                            className="rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 font-bold cursor-pointer"
                          >
                            Change time
                          </button>
                          <button
                            type="button"
                            onClick={() => setReviewItem(item)}
                            className="rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 font-bold cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => publishScheduledNow(item)}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-500 cursor-pointer"
                          >
                            <Rocket className="h-3.5 w-3.5" /> Now
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          {item.status === "PENDING_REVIEW" && (
                            <button
                              type="button"
                              onClick={() => setScheduleTarget(item)}
                              className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 dark:border-indigo-800 px-2.5 py-1.5 font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer"
                              title="Add to schedule"
                            >
                              <CalendarClock className="h-3.5 w-3.5" /> Schedule
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setReviewItem(item)}
                            className="rounded-xl bg-indigo-600 px-3.5 py-1.5 font-bold text-white hover:bg-indigo-500 cursor-pointer"
                          >
                            {item.status === "PENDING_REVIEW"
                              ? "Review & Approve →"
                              : "Edit / Retarget →"}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {oppData.pagination && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <PaginationBar
                    page={oppData.pagination.page}
                    totalPages={oppData.pagination.totalPages}
                    total={oppData.pagination.total}
                    onPageChange={setPage}
                  />
                </div>
              )}
            </div>
          )}

          {/* Recent AI Scraper Runs Log */}
          {runsData?.runs?.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3 font-bold text-slate-900 dark:text-white">
                Recent AI Research Runs
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2">Query / Categories</th>
                      <th className="px-4 py-2">Model</th>
                      <th className="px-4 py-2 text-right">Sources / Found</th>
                      <th className="px-4 py-2 text-right">Queued / Dupes</th>
                      <th className="px-4 py-2">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {runsData.runs.slice(0, 6).map((r: any) => (
                      <tr key={r.id}>
                        <td className="px-4 py-2 font-medium">
                          {r.customQuery || r.categories.join(", ")}
                        </td>
                        <td className="px-4 py-2 font-mono text-[11px]">
                          {r.providerUsed} / {r.modelUsed}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {r.sourcesScanned} / {r.itemsFound}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums font-bold text-emerald-600">
                          +{r.itemsQueued}{" "}
                          <span className="font-normal text-slate-400">
                            ({r.duplicatesSkipped} skipped)
                          </span>
                        </td>
                        <td className="px-4 py-2 text-slate-500">
                          {formatRelativeTime(r.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Opportunity Review Drawer */}
      <PastePostsModal open={pasteModalOpen} onClose={() => setPasteModalOpen(false)} />
      <SchedulePostDialog
        open={Boolean(scheduleTarget)}
        onClose={() => setScheduleTarget(null)}
        postId={scheduleTarget?.id || null}
        postTitle={scheduleTarget ? decodeHtmlEntities(scheduleTarget.title) : undefined}
        currentTime={scheduleTarget?.scheduledFor || null}
        defaultNotify={scheduleTarget?.scheduledNotify !== false}
      />
      <PostingTimesModal open={timesOpen} onClose={() => setTimesOpen(false)} />
      <OpportunityReviewDrawer
        item={reviewItem}
        onClose={() => setReviewItem(null)}
      />

      {/* Trigger AI Research Modal */}
      <ModalDialog
        open={researchModalOpen}
        onClose={() => setResearchModalOpen(false)}
        title="Trigger AI Web Research"
        subtitle="Scrapes verified RSS/web sources for legitimate Scholarships, News, Jobs & Academic Events, verifies via AI, and queues drafts strictly for your review."
      >
        <form onSubmit={handleRunResearch} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold mb-1.5">
              Categories to Scan
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                { key: "SCHOLARSHIP", label: "Scholarships" },
                { key: "NEWS", label: "Education News" },
                { key: "JOB_VACANCY", label: "Online Job Vacancies" },
                { key: "ACADEMIC_EVENT", label: "Academic Events" },
                { key: "GRANT_HACKATHON", label: "Grants & Hackathons" },
              ].map((c) => {
                const on = resCategories.includes(c.key);
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() =>
                      setResCategories((prev) =>
                        prev.includes(c.key)
                          ? prev.filter((x) => x !== c.key)
                          : [...prev, c.key],
                      )
                    }
                    className={`rounded-xl border px-3 py-1.5 font-bold cursor-pointer ${
                      on
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
                        : "border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">
              Optional Topic / Keyword Focus
            </label>
            <input
              value={resQuery}
              onChange={(e) => setResQuery(e.target.value)}
              placeholder="e.g. Nigeria Undergraduate STEM, Remote Internship, TETFund"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">
              Max Candidates Per Source
            </label>
            <input
              type="number"
              min={2}
              max={10}
              value={resMaxPerSource}
              onChange={(e) => setResMaxPerSource(Number(e.target.value))}
              className="w-28 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setResearchModalOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={triggering || resCategories.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {triggering ? "Researching Live Sites..." : "Run AI Research Now"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Manual Post Modal */}
      <ModalDialog
        open={manualModalOpen}
        onClose={() => setManualModalOpen(false)}
        title="Publish Opportunity or News Manually"
        subtitle="Add a verified scholarship, job, news item, or top-level academic activity directly."
      >
        <form onSubmit={handleCreateManual} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Category</label>
              <select
                value={mCategory}
                onChange={(e) => setMCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              >
                <option value="SCHOLARSHIP">Scholarship</option>
                <option value="NEWS">Education News</option>
                <option value="JOB_VACANCY">Online Job Vacancy</option>
                <option value="ACADEMIC_EVENT">Academic Event</option>
                <option value="GRANT_HACKATHON">Grant / Hackathon</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Target Scope</label>
              <select
                value={mTargetScope}
                onChange={(e) => setMTargetScope(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              >
                <option value="ALL">All Users & Schools</option>
                <option value="TERTIARY_ONLY">Tertiary Only</option>
                <option value="NON_TERTIARY_ONLY">Non-Tertiary Only</option>
                <option value="INDEPENDENT_ONLY">Independent Only</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Title *</label>
            <input
              required
              value={mTitle}
              onChange={(e) => setMTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Summary *</label>
            <textarea
              required
              rows={3}
              value={mSummary}
              onChange={(e) => setMSummary(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Organization</label>
              <input
                value={mOrg}
                onChange={(e) => setMOrg(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Benefit / Stipend</label>
              <input
                value={mBenefit}
                onChange={(e) => setMBenefit(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">
              {mCategory === "NEWS" ? "Source / Read-more link (optional)" : "Apply / Official URL *"}
            </label>
            <input
              required={mCategory !== "NEWS"}
              type="url"
              value={mApplyUrl}
              onChange={(e) => setMApplyUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Picture or document (optional)</label>
            <PostAttachmentPicker
              value={{ imageUrl: mImageUrl, attachmentUrl: mAttachment.url, attachmentName: mAttachment.name }}
              onChange={(f) => {
                setMImageUrl(f.imageUrl || "");
                setMAttachment({ url: f.attachmentUrl || "", name: f.attachmentName || "" });
              }}
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">
              Cover Image URL (optional)
            </label>
            <input
              type="url"
              value={mImageUrl}
              onChange={(e) => setMImageUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
          </div>
          <div className="flex gap-4 pt-1">
            <label className="inline-flex items-center gap-2 font-semibold">
              When
              <select
                value={mWhen}
                onChange={(e) => setMWhen(e.target.value as "PUBLISH" | "SCHEDULE" | "QUEUE")}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
              >
                <option value="PUBLISH">Publish now</option>
                <option value="SCHEDULE">Add to schedule (next free time)</option>
                <option value="QUEUE">Save for review</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={mNotifyUsers}
                onChange={(e) => setMNotifyUsers(e.target.checked)}
              />
              Push Notification
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setManualModalOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingManual}
              className="rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white hover:bg-indigo-500 cursor-pointer"
            >
              {savingManual ? "Saving..." : "Save Opportunity"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

export default function ResearchAndCommsPage() {
  return (
    <Suspense fallback={<DataTableSkeleton rows={6} />}>
      <ResearchAndCommsContent />
    </Suspense>
  );
}
