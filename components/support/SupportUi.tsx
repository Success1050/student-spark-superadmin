"use client";
/* eslint-disable @next/next/no-img-element */

import React, { useRef, useState } from "react";
import { toast } from "sonner";
import { ImagePlus, Loader2, Send, X } from "lucide-react";
import type { SupportTicket, SupportTicketStatus } from "@/lib/api/support.api";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { cn, formatDateTime, formatRelativeTime } from "@/lib/utils/format";

export const MAX_SUPPORT_IMAGES = 5;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export const STATUS_OPTIONS: Array<{ value: SupportTicketStatus; label: string }> = [
  { value: "OPEN", label: "Open" },
  { value: "IN_PROGRESS", label: "In progress" },
  { value: "RESOLVED", label: "Resolved" },
  { value: "CLOSED", label: "Closed" },
];

const STATUS_TONES: Record<SupportTicketStatus, "amber" | "indigo" | "emerald" | "slate"> = {
  OPEN: "amber",
  IN_PROGRESS: "indigo",
  RESOLVED: "emerald",
  CLOSED: "slate",
};

export function TicketStatusBadge({ status }: { status: SupportTicketStatus }) {
  const label = STATUS_OPTIONS.find((s) => s.value === status)?.label || status;
  return <StatusBadge label={label} tone={STATUS_TONES[status]} />;
}

export const inputClass =
  "w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40";

export function ImageStrip({ urls, size = "md" }: { urls: string[]; size?: "sm" | "md" }) {
  if (!urls?.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {urls.map((u, i) => (
        <a
          key={u}
          href={u}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "block overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800",
            size === "sm" ? "h-14 w-14" : "h-24 w-24",
          )}
          title="Open full size"
        >
          <img src={u} alt={`Screenshot ${i + 1}`} className="h-full w-full object-cover" />
        </a>
      ))}
    </div>
  );
}

/** Pick, upload, preview and remove up to 5 screenshots. */
export function ScreenshotPicker({
  urls,
  onChange,
  upload,
  max = MAX_SUPPORT_IMAGES,
  compact = false,
}: {
  urls: string[];
  onChange: (urls: string[]) => void;
  upload: (file: File) => Promise<string>;
  max?: number;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const room = max - urls.length;
    const picked = Array.from(files).slice(0, Math.max(0, room));
    if (files.length > room) toast.error(`You can add up to ${max} screenshots.`);
    const next = [...urls];
    for (const file of picked) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        toast.error(`${file.name}: only JPG, PNG or WEBP images.`);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        toast.error(`${file.name} is bigger than 5 MB.`);
        continue;
      }
      setUploading((n) => n + 1);
      try {
        next.push(await upload(file));
        onChange([...next]);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Upload failed");
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (inputRef.current) inputRef.current.value = "";
  };

  const thumb = compact ? "h-12 w-12" : "h-20 w-20";
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {urls.map((u, i) => (
          <div key={u} className={cn("relative overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700", thumb)}>
            <img src={u} alt={`Screenshot ${i + 1}`} className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => onChange(urls.filter((x) => x !== u))}
              className="absolute right-0.5 top-0.5 rounded-full bg-slate-900/70 p-0.5 text-white hover:bg-rose-600"
              aria-label="Remove screenshot"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
        {Array.from({ length: uploading }).map((_, i) => (
          <div
            key={`up-${i}`}
            className={cn("flex items-center justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700", thumb)}
          >
            <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
          </div>
        ))}
        {urls.length + uploading < max && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-[10px] font-semibold text-slate-500 hover:border-indigo-400 hover:text-indigo-600",
              thumb,
            )}
          >
            <ImagePlus className="h-4 w-4" />
            {!compact && "Add"}
          </button>
        )}
      </div>
      {!compact && (
        <p className="text-[11px] text-slate-500">Up to {max} screenshots. JPG, PNG or WEBP, 5 MB each.</p>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />
    </div>
  );
}

/** Title + description + screenshots. */
export function TicketForm({
  upload,
  onSubmit,
  submitLabel = "Send ticket",
  note,
}: {
  upload: (file: File) => Promise<string>;
  onSubmit: (payload: { title: string; description: string; imageUrls: string[] }) => Promise<void>;
  submitLabel?: string;
  note?: React.ReactNode;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) return toast.error("Add a short title (at least 3 characters).");
    if (description.trim().length < 10) return toast.error("Describe the problem (at least 10 characters).");
    setBusy(true);
    try {
      await onSubmit({ title: title.trim(), description: description.trim(), imageUrls });
      setTitle("");
      setDescription("");
      setImageUrls([]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send the ticket");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      {note}
      <div className="space-y-1">
        <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Title</label>
        <input
          className={inputClass}
          value={title}
          maxLength={150}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. I can't open my results"
        />
      </div>
      <div className="space-y-1">
        <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">What happened?</label>
        <textarea
          className={cn(inputClass, "min-h-[120px]")}
          value={description}
          maxLength={5000}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Tell us what you were doing, what you expected and what went wrong."
        />
      </div>
      <div className="space-y-1">
        <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Screenshots (optional)</label>
        <ScreenshotPicker urls={imageUrls} onChange={setImageUrls} upload={upload} />
      </div>
      <button
        type="submit"
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        {submitLabel}
      </button>
    </form>
  );
}

export function TicketListItem({
  ticket,
  active,
  onClick,
  showCreator = false,
}: {
  ticket: SupportTicket;
  active?: boolean;
  onClick: () => void;
  showCreator?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full rounded-xl border p-3 text-left transition",
        active
          ? "border-indigo-400 bg-indigo-50/60 dark:border-indigo-500/60 dark:bg-indigo-500/10"
          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-bold text-slate-900 dark:text-white line-clamp-1">{ticket.title}</p>
        <TicketStatusBadge status={ticket.status} />
      </div>
      <p className="mt-0.5 text-xs text-slate-500 line-clamp-1">{ticket.description}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
        <span className="font-mono">{ticket.reference}</span>
        {showCreator && (
          <span>
            · {ticket.createdBy.fullName || "User"} ({ticket.creatorRoleLabel})
            {ticket.school ? ` · ${ticket.school.name}` : ""}
          </span>
        )}
        <span>· {formatRelativeTime(ticket.updatedAt)}</span>
        {ticket.messageCount > 0 && <span>· {ticket.messageCount} repl{ticket.messageCount === 1 ? "y" : "ies"}</span>}
        {ticket.imageUrls.length > 0 && <span>· {ticket.imageUrls.length} image(s)</span>}
      </div>
    </button>
  );
}

/** Ticket detail: the original request, the conversation and a reply box. */
export function TicketThread({
  ticket,
  onReply,
  upload,
  staffView = false,
  onStatusChange,
  onClose,
}: {
  ticket: SupportTicket;
  onReply?: (body: string, imageUrls: string[]) => Promise<void>;
  upload?: (file: File) => Promise<string>;
  staffView?: boolean;
  onStatusChange?: (status: SupportTicketStatus) => Promise<void>;
  onClose?: () => Promise<void>;
}) {
  const [body, setBody] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const closed = ticket.status === "CLOSED";

  const send = async () => {
    if (!onReply || !body.trim()) return;
    setBusy(true);
    try {
      await onReply(body.trim(), imageUrls);
      setBody("");
      setImageUrls([]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-slate-500">{ticket.reference}</span>
          <TicketStatusBadge status={ticket.status} />
          <span className="text-[11px] text-slate-400">Handled by {ticket.handledBy}</span>
        </div>
        <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">{ticket.title}</h3>
        {staffView && (
          <p className="text-xs text-slate-500">
            {ticket.createdBy.fullName || "User"} · {ticket.creatorRoleLabel}
            {ticket.school ? ` · ${ticket.school.name}` : " · No school"}
            {ticket.createdBy.email ? ` · ${ticket.createdBy.email}` : ""}
          </p>
        )}
        <p className="text-[11px] text-slate-400">Opened {formatDateTime(ticket.createdAt)}</p>
        <p className="whitespace-pre-wrap rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3 text-sm text-slate-700 dark:text-slate-200">
          {ticket.description}
        </p>
        <ImageStrip urls={ticket.imageUrls} />
      </div>

      {staffView && onStatusChange && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Status:</span>
          {STATUS_OPTIONS.map((s) => (
            <button
              key={s.value}
              type="button"
              disabled={busy || ticket.status === s.value}
              onClick={async () => {
                setBusy(true);
                try {
                  await onStatusChange(s.value);
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Could not change status");
                } finally {
                  setBusy(false);
                }
              }}
              className={cn(
                "rounded-lg px-2.5 py-1 text-xs font-semibold border",
                ticket.status === s.value
                  ? "border-indigo-500 bg-indigo-600 text-white"
                  : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Replies</p>
        {!ticket.messages?.length && <p className="text-xs text-slate-500">No replies yet.</p>}
        {ticket.messages?.map((m) => (
          <div
            key={m.id}
            className={cn(
              "rounded-xl p-3 text-sm",
              m.isStaffReply
                ? "bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20"
                : "bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800",
            )}
          >
            <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-slate-500">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {m.isMine ? "You" : m.authorName}
                {m.isStaffReply && !m.isMine ? " (support)" : ""}
              </span>
              <span>{formatDateTime(m.createdAt)}</span>
            </div>
            <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">{m.body}</p>
            {m.imageUrls.length > 0 && (
              <div className="mt-2">
                <ImageStrip urls={m.imageUrls} size="sm" />
              </div>
            )}
          </div>
        ))}
      </div>

      {onReply && !closed && (
        <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
          <textarea
            className={cn(inputClass, "min-h-[80px]")}
            value={body}
            maxLength={5000}
            onChange={(e) => setBody(e.target.value)}
            placeholder={staffView ? "Write a reply to the user..." : "Add more details or reply..."}
          />
          {upload && <ScreenshotPicker urls={imageUrls} onChange={setImageUrls} upload={upload} compact />}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void send()}
              disabled={busy || !body.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Send reply
            </button>
            {onClose && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onClose();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Could not close");
                  } finally {
                    setBusy(false);
                  }
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:border-rose-400 hover:text-rose-600"
              >
                Close ticket
              </button>
            )}
          </div>
        </div>
      )}
      {closed && (
        <p className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3 text-xs text-slate-500">
          This ticket is closed.{staffView ? " Reopen it to reply." : " Open a new ticket if you still need help."}
        </p>
      )}
    </div>
  );
}
