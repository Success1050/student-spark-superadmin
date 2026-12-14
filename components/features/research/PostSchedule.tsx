"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Clock, Loader2, Plus, Trash2 } from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { commsApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";

/** "Mon 15 Dec, 8:00 AM" in Nigeria time. */
export function formatScheduleTime(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-NG", {
    timeZone: "Africa/Lagos",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

/** "08:00" → "8:00 AM". */
export function formatSlot(slot: string): string {
  const [h, m] = slot.split(":").map(Number);
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export const postScheduleKey = ["sa", "comms", "post-schedule-settings"] as const;

export function usePostScheduleSettings() {
  return useQuery({
    queryKey: postScheduleKey,
    queryFn: () => commsApi.getPostScheduleSettings(),
    staleTime: 60_000,
  });
}

/** Line like "Posting times: 8:00 AM · 12:00 PM · 6:00 PM (1 post each)". */
export function PostingTimesSummary({ onEdit }: { onEdit?: () => void }) {
  const { data } = usePostScheduleSettings();
  if (!data) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
      <Clock className="h-3.5 w-3.5" />
      <span>
        Posting times: {data.slots.map(formatSlot).join(" · ")} ({data.perSlot} post{data.perSlot === 1 ? "" : "s"} each)
      </span>
      {onEdit && (
        <button type="button" onClick={onEdit} className="font-bold text-indigo-600 hover:underline cursor-pointer">
          Change
        </button>
      )}
    </div>
  );
}

/** Edit the daily posting times and how many posts go out at each. */
export function PostingTimesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data } = usePostScheduleSettings();
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Posting times"
      subtitle="When you tap Add to schedule, the post goes into the next free time below (Nigeria time)."
    >
      {data ? (
        <PostingTimesForm initialSlots={data.slots} initialPerSlot={data.perSlot} onClose={onClose} />
      ) : (
        <div className="flex justify-center py-6">
          <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
        </div>
      )}
    </ModalDialog>
  );
}

function PostingTimesForm({
  initialSlots,
  initialPerSlot,
  onClose,
}: {
  initialSlots: string[];
  initialPerSlot: number;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [slots, setSlots] = useState<string[]>(initialSlots);
  const [perSlot, setPerSlot] = useState(initialPerSlot);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const clean = Array.from(new Set(slots.filter(Boolean))).sort();
    if (!clean.length) {
      toast.error("Add at least one posting time.");
      return;
    }
    setSaving(true);
    try {
      await commsApi.updatePostScheduleSettings({ slots: clean, perSlot });
      toast.success("Posting times saved.");
      void queryClient.invalidateQueries({ queryKey: postScheduleKey });
      onClose();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
      <div className="space-y-4 text-xs">
        <div className="space-y-2">
          {slots.map((slot, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="time"
                value={slot}
                onChange={(e) => setSlots((s) => s.map((v, j) => (j === i ? e.target.value : v)))}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
              <span className="text-slate-500">{slot ? formatSlot(slot) : ""}</span>
              <button
                type="button"
                onClick={() => setSlots((s) => s.filter((_, j) => j !== i))}
                className="ml-auto rounded-lg p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                title="Remove this time"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setSlots((s) => [...s, "15:00"])}
            className="inline-flex items-center gap-1 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-3 py-1.5 font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Add a time
          </button>
        </div>

        <label className="flex items-center gap-2">
          <span className="font-bold">Posts at each time</span>
          <input
            type="number"
            min={1}
            max={20}
            value={perSlot}
            onChange={(e) => setPerSlot(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
            className="w-20 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
        </label>
        <p className="text-[11px] text-slate-500">
          Example: 3 times a day with 2 posts each = up to 6 posts a day. Extra posts move to the next day.
        </p>

        <div className="flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 font-bold text-slate-600 cursor-pointer">
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white disabled:opacity-60 cursor-pointer"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Save times
          </button>
        </div>
      </div>
  );
}

/** datetime-local value for a Date, in the browser's time (Nigeria for the team). */
function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Schedule (or re-schedule) one post that is already in the queue.
 * Choose "Next free posting time" or an exact time; optionally notify users when it goes live.
 */
export function SchedulePostDialog({
  open,
  onClose,
  postId,
  postTitle,
  currentTime,
  defaultNotify = true,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  postId: string | null;
  postTitle?: string;
  currentTime?: string | null;
  defaultNotify?: boolean;
  onDone?: (scheduledFor: string) => void;
}) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={currentTime ? "Change time" : "Add to schedule"}
      subtitle={postTitle ? `"${postTitle}"` : undefined}
    >
      {/* ModalDialog renders nothing while closed, so the form starts fresh each time it opens. */}
      <ScheduleForm
        postId={postId}
        currentTime={currentTime}
        defaultNotify={defaultNotify}
        onClose={onClose}
        onDone={onDone}
      />
    </ModalDialog>
  );
}

function defaultPickTime(currentTime?: string | null) {
  if (currentTime) return toLocalInput(new Date(currentTime));
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  return toLocalInput(d);
}

function ScheduleForm({
  postId,
  currentTime,
  defaultNotify,
  onClose,
  onDone,
}: {
  postId: string | null;
  currentTime?: string | null;
  defaultNotify: boolean;
  onClose: () => void;
  onDone?: (scheduledFor: string) => void;
}) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"AUTO" | "AT">(currentTime ? "AT" : "AUTO");
  const [at, setAt] = useState(() => defaultPickTime(currentTime));
  const [notify, setNotify] = useState(defaultNotify);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!postId) return;
    let iso: string | undefined;
    if (mode === "AT") {
      const d = new Date(at);
      if (!at || Number.isNaN(d.getTime())) {
        toast.error("Pick a date and time.");
        return;
      }
      if (d.getTime() < Date.now() + 30_000) {
        toast.error("Pick a time in the future.");
        return;
      }
      iso = d.toISOString();
    }
    setSaving(true);
    try {
      const res = await commsApi.scheduleOpportunity(postId, { at: iso ?? "AUTO", notifyUsers: notify });
      toast.success(`Scheduled for ${formatScheduleTime(res.scheduledFor)}.`);
      void queryClient.invalidateQueries({ queryKey: ["sa", "comms"] });
      onDone?.(res.scheduledFor);
      onClose();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {(
            [
              { key: "AUTO", title: "Next free posting time", hint: "Uses your posting times." },
              { key: "AT", title: "Pick a time", hint: "Any date and time (Nigeria time)." },
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setMode(opt.key)}
              className={`rounded-xl border p-3 text-left cursor-pointer ${
                mode === opt.key
                  ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10 ring-2 ring-indigo-500/30"
                  : "border-slate-200 dark:border-slate-700"
              }`}
            >
              <div className="text-sm font-bold">{opt.title}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{opt.hint}</div>
            </button>
          ))}
        </div>

        {mode === "AUTO" ? (
          <PostingTimesSummary />
        ) : (
          <input
            type="datetime-local"
            value={at}
            onChange={(e) => setAt(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
        )}

        <label className="flex items-center gap-2">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
          Send a notification to users when it goes live
        </label>

        <div className="flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 font-bold text-slate-600 cursor-pointer">
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CalendarClock className="h-3.5 w-3.5" />}
            Schedule
          </button>
        </div>
      </div>
  );
}
