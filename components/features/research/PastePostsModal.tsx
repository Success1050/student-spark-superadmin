"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, ClipboardPaste, Copy, Loader2, Sparkles, Trash2 } from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { commsApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { PostAttachmentPicker, type PostFiles } from "./PostAttachmentPicker";
import { PostingTimesModal, PostingTimesSummary, formatScheduleTime } from "./PostSchedule";

type Category = "JOB_VACANCY" | "SCHOLARSHIP" | "GRANT_HACKATHON" | "ACADEMIC_EVENT" | "NEWS";

export interface PastedDraft {
  category: Category;
  title: string;
  summary: string;
  fullContent: string;
  organizationName: string;
  locationOrCountry: string;
  benefitOrSalary: string;
  eligibilitySummary: string;
  tags: string[];
  applyUrl: string;
  howToApply: string;
  deadlineAt: string | null;
  scamFlags: string[];
  warnings: string[];
  possibleDuplicate: { id: string; title: string; status: string } | null;
}

type DraftRow = PastedDraft &
  PostFiles & {
    key: string;
    state: "draft" | "saving" | "published" | "queued" | "scheduled" | "discarded";
    scheduledFor?: string;
  };
type SaveAction = "PUBLISH" | "QUEUE" | "SCHEDULE";

const CATEGORY_LABEL: Record<Category, string> = {
  JOB_VACANCY: "Job / internship",
  SCHOLARSHIP: "Scholarship",
  GRANT_HACKATHON: "Grant / competition",
  ACADEMIC_EVENT: "Event",
  NEWS: "News",
};

const inputCls =
  "w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500/40";

/**
 * "Paste posts": copy job posts from a WhatsApp / Telegram channel or an email, paste them here,
 * and the AI fills in the opportunity form for each one. Review, then publish or queue for review.
 */
export function PastePostsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [sourceName, setSourceName] = useState("");
  // OPPORTUNITIES: split into separate jobs/scholarships. NEWS: keep the whole paste as one news post.
  const [mode, setMode] = useState<"OPPORTUNITIES" | "NEWS">("OPPORTUNITIES");
  const [parsing, setParsing] = useState(false);
  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  // File attached before "Fill with AI": goes onto the post (the first one if several are found).
  const [pendingFiles, setPendingFiles] = useState<PostFiles>({});

  const reset = () => {
    setText("");
    setDrafts([]);
    setPendingFiles({});
  };

  const parse = async () => {
    if (text.trim().length < 30) {
      toast.error("Paste at least one full post.");
      return;
    }
    setParsing(true);
    try {
      const res = await commsApi.parseOpportunityText({
        text,
        sourceName: sourceName.trim() || undefined,
        mode,
      });
      setDrafts(
        (res.drafts || []).map((d: PastedDraft, i: number) => ({
          ...d,
          ...(i === 0 ? pendingFiles : {}),
          key: `${Date.now()}-${i}`,
          state: "draft" as const,
        }))
      );
      if ((res.drafts || []).length > 1 && (pendingFiles.imageUrl || pendingFiles.attachmentUrl)) {
        toast.info("Your file was added to the first post. Check it's on the right one before publishing.");
      }
      toast.success(
        mode === "NEWS"
          ? "News post ready. Check it, then publish."
          : `Found ${res.drafts.length} post${res.drafts.length === 1 ? "" : "s"}. Check them, then publish.`,
      );
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setParsing(false);
    }
  };

  const update = (key: string, patch: Partial<DraftRow>) =>
    setDrafts((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  /** Returns true when the post was saved. SCHEDULE puts it in the next free posting time. */
  const save = async (row: DraftRow, action: SaveAction, quiet = false): Promise<boolean> => {
    const publishNow = action === "PUBLISH";
    if (!row.title.trim() || !row.summary.trim()) {
      toast.error(`"${row.title || "A post"}": title and summary are required.`);
      return false;
    }
    let applyUrl = row.applyUrl.trim();
    if (!applyUrl) {
      const emailInHowTo = row.howToApply?.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
      if (emailInHowTo) applyUrl = `mailto:${emailInHowTo}`;
    } else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(applyUrl)) {
      applyUrl = `mailto:${applyUrl}`;
    } else if (!/^(https?:\/\/|mailto:)/i.test(applyUrl) && /^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(applyUrl)) {
      applyUrl = `https://${applyUrl}`;
    }
    // News is for reading only, so it doesn't need a link.
    if (!applyUrl && row.category !== "NEWS") {
      toast.error(`"${row.title}": add an application link or email (mailto:...) first.`);
      return false;
    }
    update(row.key, { state: "saving", applyUrl });
    try {
      const fullContent = row.howToApply && !row.fullContent.includes(row.howToApply)
        ? `${row.fullContent}\n\nHow to apply: ${row.howToApply}`
        : row.fullContent;
      const res = await commsApi.createOpportunity({
        category: row.category,
        title: row.title.trim(),
        summary: row.summary.trim(),
        fullContent,
        organizationName: row.organizationName || undefined,
        locationOrCountry: row.locationOrCountry || undefined,
        benefitOrSalary: row.benefitOrSalary || undefined,
        eligibilitySummary: row.eligibilitySummary || undefined,
        tags: row.tags,
        applyUrl: applyUrl || undefined,
        sourceName: sourceName.trim() || undefined,
        deadlineAt: row.deadlineAt || undefined,
        imageUrl: row.imageUrl || undefined,
        attachmentUrl: row.attachmentUrl || undefined,
        attachmentName: row.attachmentName || undefined,
        publishImmediately: publishNow,
        notifyUsers: action !== "QUEUE",
        ...(action === "SCHEDULE" ? { scheduleAt: "AUTO" } : {}),
      });
      if (action === "SCHEDULE") {
        update(row.key, { state: "scheduled", scheduledFor: res?.scheduledFor });
        if (!quiet) toast.success(`Scheduled for ${formatScheduleTime(res?.scheduledFor)}.`);
      } else {
        update(row.key, { state: publishNow ? "published" : "queued" });
        if (!quiet) toast.success(publishNow ? "Published to the app." : "Saved to the review queue.");
      }
      void queryClient.invalidateQueries({ queryKey: ["sa", "comms"] });
      return true;
    } catch (err) {
      update(row.key, { state: "draft" });
      toast.error(extractApiError(err));
      return false;
    }
  };

  // Schedules every post still waiting here, in order, into the next free posting times.
  // Posts flagged as possible scams are skipped: save those for review instead.
  const [schedulingAll, setSchedulingAll] = useState(false);
  const [timesOpen, setTimesOpen] = useState(false);
  const scheduleAll = async () => {
    const rows = drafts.filter((d) => d.state === "draft" && !d.scamFlags.length);
    if (!rows.length) return;
    setSchedulingAll(true);
    let ok = 0;
    for (const row of rows) {
      if (await save(row, "SCHEDULE", true)) ok += 1;
    }
    setSchedulingAll(false);
    if (ok) toast.success(`${ok} post${ok === 1 ? "" : "s"} added to the schedule.`);
  };

  const remaining = drafts.filter((d) => d.state === "draft" || d.state === "saving").length;
  const schedulable = drafts.filter((d) => d.state === "draft" && !d.scamFlags.length).length;

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        onClose();
        if (!remaining) reset();
      }}
      title="Paste posts"
      subtitle="Paste posts copied from WhatsApp, Telegram or email. Choose what you are pasting, and the AI fills in the post for you to check."
      maxWidthClass="max-w-3xl"
    >
      {drafts.length === 0 ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(
              [
                {
                  key: "OPPORTUNITIES",
                  title: "Jobs & opportunities",
                  hint: "Jobs, scholarships, grants, events. Each post becomes its own item.",
                },
                {
                  key: "NEWS",
                  title: "News / headlines",
                  hint: "School news or a headlines list. Everything stays as ONE news post. No apply link needed.",
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setMode(opt.key)}
                className={`rounded-xl border p-3 text-left transition ${
                  mode === opt.key
                    ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10 ring-2 ring-indigo-500/30"
                    : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                }`}
              >
                <div className="text-sm font-bold">{opt.title}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{opt.hint}</div>
              </button>
            ))}
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={12}
            placeholder={
              mode === "NEWS"
                ? "Paste the news or headlines here.\n\nExample:\nLATEST SCHOOL HEADLINES, 6 Dec 2026\n1. JAMB registration begins tomorrow\n2. UNILORIN promotes 51 academics..."
                : "Paste one or more posts here.\n\nExample:\nGraduate Trainee – Zenith Bank\nRequirements: B.Sc 2:1, NYSC...\nApply: https://...\nDeadline: 20 Dec 2026"
            }
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              placeholder="Source (optional), e.g. Naija Jobs channel"
              className={`${inputCls} max-w-xs text-sm`}
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  const clip = await navigator.clipboard.readText();
                  if (clip) setText((t) => (t ? `${t}\n\n${clip}` : clip));
                } catch {
                  toast.error("Your browser blocked clipboard access. Paste with Ctrl+V instead.");
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ClipboardPaste className="h-3.5 w-3.5" /> Paste from clipboard
            </button>
            <div className="flex-1" />
            <button
              type="button"
              onClick={parse}
              disabled={parsing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {parsing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {parsing ? "Reading posts..." : "Fill with AI"}
            </button>
          </div>
          <PostAttachmentPicker value={pendingFiles} onChange={setPendingFiles} />
          <p className="text-[11px] text-slate-500">
            {mode === "NEWS"
              ? "The whole paste becomes one news post. Nothing is published until you click Publish."
              : "Several posts at once is fine: they are split automatically. Nothing is published until you click Publish."}{" "}
            You can also add or change files on each post after the AI fills it in.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              {drafts.length} post{drafts.length === 1 ? "" : "s"} found · {remaining} left to review
            </span>
            <div className="flex items-center gap-3">
              {schedulable > 1 && (
                <button
                  type="button"
                  disabled={schedulingAll}
                  onClick={scheduleAll}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 font-bold text-white disabled:opacity-60"
                >
                  {schedulingAll ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CalendarClock className="h-3.5 w-3.5" />}
                  Schedule all ({schedulable})
                </button>
              )}
              <button type="button" onClick={reset} className="font-bold text-indigo-600 hover:underline">
                Paste more
              </button>
            </div>
          </div>
          <PostingTimesSummary onEdit={() => setTimesOpen(true)} />
          <PostingTimesModal open={timesOpen} onClose={() => setTimesOpen(false)} />

          {drafts.map((d) => {
            const done =
              d.state === "published" || d.state === "queued" || d.state === "scheduled" || d.state === "discarded";
            return (
              <div
                key={d.key}
                className={`rounded-xl border p-3 space-y-2 ${
                  d.scamFlags.length
                    ? "border-red-300 dark:border-red-800 bg-red-50/40 dark:bg-red-950/20"
                    : "border-slate-200 dark:border-slate-700"
                } ${done ? "opacity-60" : ""}`}
              >
                {done ? (
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-bold">{d.title}</span>
                    <span className="text-xs font-bold text-slate-500">
                      {d.state === "published"
                        ? "Published"
                        : d.state === "queued"
                          ? "In review queue"
                          : d.state === "scheduled"
                            ? `Scheduled · ${formatScheduleTime(d.scheduledFor)}`
                            : "Discarded"}
                    </span>
                  </div>
                ) : (
                  <>
                    {d.scamFlags.length > 0 && (
                      <div className="flex gap-2 rounded-lg bg-red-100 dark:bg-red-900/40 p-2 text-xs text-red-800 dark:text-red-200">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <div>
                          <b>Possible scam:</b> {d.scamFlags.join(" · ")}
                        </div>
                      </div>
                    )}
                    {d.possibleDuplicate && (
                      <div className="flex gap-2 rounded-lg bg-amber-50 dark:bg-amber-900/30 p-2 text-xs text-amber-800 dark:text-amber-200">
                        <Copy className="h-4 w-4 shrink-0" />
                        <div>
                          Already posted: &quot;{d.possibleDuplicate.title}&quot; ({d.possibleDuplicate.status.toLowerCase().replace("_", " ")}).
                        </div>
                      </div>
                    )}
                    {d.warnings.length > 0 && (
                      <ul className="list-disc pl-5 text-[11px] text-amber-700 dark:text-amber-300">
                        {d.warnings.map((w) => (
                          <li key={w}>{w}</li>
                        ))}
                      </ul>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="text-[11px] font-semibold text-slate-500 sm:col-span-2">
                        Title
                        <input className={inputCls} value={d.title} onChange={(e) => update(d.key, { title: e.target.value })} />
                      </label>
                      <label className="text-[11px] font-semibold text-slate-500">
                        Category
                        <select
                          className={inputCls}
                          value={d.category}
                          onChange={(e) => update(d.key, { category: e.target.value as Category })}
                        >
                          {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
                            <option key={c} value={c}>
                              {CATEGORY_LABEL[c]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[11px] font-semibold text-slate-500">
                        Company / organisation
                        <input
                          className={inputCls}
                          value={d.organizationName}
                          onChange={(e) => update(d.key, { organizationName: e.target.value })}
                        />
                      </label>
                      <label className="text-[11px] font-semibold text-slate-500">
                        {d.category === "NEWS" ? "Read-more link (optional)" : "Apply link or mailto:"}
                        <input className={inputCls} value={d.applyUrl} onChange={(e) => update(d.key, { applyUrl: e.target.value })} />
                      </label>
                      <label className="text-[11px] font-semibold text-slate-500">
                        Deadline
                        <input
                          type="date"
                          className={inputCls}
                          value={d.deadlineAt ? d.deadlineAt.slice(0, 10) : ""}
                          onChange={(e) =>
                            update(d.key, { deadlineAt: e.target.value ? new Date(`${e.target.value}T23:59:00+01:00`).toISOString() : null })
                          }
                        />
                      </label>
                      <label className="text-[11px] font-semibold text-slate-500">
                        Location
                        <input
                          className={inputCls}
                          value={d.locationOrCountry}
                          onChange={(e) => update(d.key, { locationOrCountry: e.target.value })}
                        />
                      </label>
                      <label className="text-[11px] font-semibold text-slate-500">
                        Pay / benefit
                        <input
                          className={inputCls}
                          value={d.benefitOrSalary}
                          onChange={(e) => update(d.key, { benefitOrSalary: e.target.value })}
                        />
                      </label>
                      <label className="text-[11px] font-semibold text-slate-500 sm:col-span-2">
                        Summary
                        <textarea
                          rows={2}
                          className={inputCls}
                          value={d.summary}
                          onChange={(e) => update(d.key, { summary: e.target.value })}
                        />
                      </label>
                      <details open className="sm:col-span-2 text-[11px] text-slate-500">
                        <summary className="cursor-pointer font-semibold">Full post, eligibility & how to apply</summary>
                        <textarea
                          rows={6}
                          className={`${inputCls} mt-1`}
                          value={d.fullContent}
                          onChange={(e) => update(d.key, { fullContent: e.target.value })}
                        />
                        <input
                          className={`${inputCls} mt-1`}
                          placeholder="Who can apply"
                          value={d.eligibilitySummary}
                          onChange={(e) => update(d.key, { eligibilitySummary: e.target.value })}
                        />
                        <input
                          className={`${inputCls} mt-1`}
                          placeholder="How to apply"
                          value={d.howToApply}
                          onChange={(e) => update(d.key, { howToApply: e.target.value })}
                        />
                      </details>
                      <div className="sm:col-span-2">
                        <PostAttachmentPicker
                          compact
                          value={{ imageUrl: d.imageUrl, attachmentUrl: d.attachmentUrl, attachmentName: d.attachmentName }}
                          onChange={(files) => update(d.key, files)}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => update(d.key, { state: "discarded" })}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Discard
                      </button>
                      <button
                        type="button"
                        disabled={d.state === "saving"}
                        onClick={() => save(d, "QUEUE")}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
                      >
                        Save for review
                      </button>
                      <button
                        type="button"
                        disabled={d.state === "saving" || d.scamFlags.length > 0}
                        title={
                          d.scamFlags.length
                            ? "Looks like a scam: save for review instead if you're sure"
                            : "Goes live at the next free posting time"
                        }
                        onClick={() => save(d, "SCHEDULE")}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        <CalendarClock className="h-3.5 w-3.5" /> Add to schedule
                      </button>
                      <button
                        type="button"
                        disabled={d.state === "saving" || d.scamFlags.length > 0}
                        title={d.scamFlags.length ? "Looks like a scam: save for review instead if you're sure" : undefined}
                        onClick={() => save(d, "PUBLISH")}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {d.state === "saving" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                        Publish
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </ModalDialog>
  );
}
