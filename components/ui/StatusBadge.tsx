"use client";

import React from "react";
import { cn } from "@/lib/utils/format";

type Tone =
  | "slate"
  | "indigo"
  | "emerald"
  | "amber"
  | "rose"
  | "cyan"
  | "violet";

const TONE_CLASSES: Record<Tone, string> = {
  slate:
    "bg-slate-100 text-slate-700 ring-slate-300/60 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
  indigo:
    "bg-indigo-50 text-indigo-700 ring-indigo-500/20 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-400/25",
  emerald:
    "bg-emerald-50 text-emerald-700 ring-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25",
  amber:
    "bg-amber-50 text-amber-700 ring-amber-500/20 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/25",
  rose: "bg-rose-50 text-rose-700 ring-rose-500/20 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/25",
  cyan: "bg-cyan-50 text-cyan-700 ring-cyan-500/20 dark:bg-cyan-500/15 dark:text-cyan-300 dark:ring-cyan-400/25",
  violet:
    "bg-violet-50 text-violet-700 ring-violet-500/20 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/25",
};

const AUTO_TONE: Record<string, Tone> = {
  ACTIVE: "emerald",
  APPROVED: "emerald",
  PAID: "emerald",
  COMPLETED: "emerald",
  RESOLVED: "emerald",
  HEALTHY: "emerald",
  OPEN: "amber",
  PENDING: "amber",
  PENDING_REVIEW: "amber",
  IN_REVIEW: "amber",
  TRIAL: "cyan",
  REGISTRATION_OPEN: "cyan",
  LIVE: "indigo",
  SUSPENDED: "rose",
  REJECTED: "rose",
  REMOVED: "rose",
  EXPIRED: "rose",
  DISQUALIFIED: "rose",
  URGENT: "rose",
  IMPORTANT: "amber",
  UNIVERSITY: "indigo",
  POLYTECHNIC: "violet",
  TERTIARY: "indigo",
  SECONDARY: "cyan",
  NON_TERTIARY: "cyan",
  SCHOLARSHIP: "emerald",
  NEWS: "indigo",
  JOB_VACANCY: "cyan",
  ACADEMIC_EVENT: "violet",
  GRANT_HACKATHON: "amber",
};

type VariantOrTone = Tone | "neutral";

export function StatusBadge({
  label,
  status,
  tone,
  variant,
  className,
}: {
  label?: string;
  status?: string;
  tone?: Tone;
  variant?: VariantOrTone;
  className?: string;
}) {
  const displayLabel = label ?? status ?? "";
  const rawTone = tone ?? (variant === "neutral" ? "slate" : variant);
  const resolved = rawTone || AUTO_TONE[String(displayLabel).toUpperCase()] || "slate";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-tight ring-1 ring-inset whitespace-nowrap",
        TONE_CLASSES[resolved],
        className,
      )}
    >
      {String(displayLabel).replace(/_/g, " ")}
    </span>
  );
}
