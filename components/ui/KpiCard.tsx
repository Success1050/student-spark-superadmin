"use client";

import React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils/format";

interface KpiCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  accent?: "indigo" | "emerald" | "amber" | "rose" | "cyan" | "violet";
  delta?: { label: string; positive?: boolean };
  onClick?: () => void;
}

const ACCENT_MAP = {
  indigo:
    "bg-indigo-50 text-indigo-600 ring-indigo-500/20 dark:bg-indigo-500/15 dark:text-indigo-300",
  emerald:
    "bg-emerald-50 text-emerald-600 ring-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-300",
  amber:
    "bg-amber-50 text-amber-600 ring-amber-500/20 dark:bg-amber-500/15 dark:text-amber-300",
  rose: "bg-rose-50 text-rose-600 ring-rose-500/20 dark:bg-rose-500/15 dark:text-rose-300",
  cyan: "bg-cyan-50 text-cyan-600 ring-cyan-500/20 dark:bg-cyan-500/15 dark:text-cyan-300",
  violet:
    "bg-violet-50 text-violet-600 ring-violet-500/20 dark:bg-violet-500/15 dark:text-violet-300",
};

export function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = "indigo",
  delta,
  onClick,
}: KpiCardProps) {
  return (
    <div
      onClick={onClick}
      className={cn(
        "group relative rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/80 p-5 shadow-xs transition-all duration-200",
        onClick &&
          "cursor-pointer hover:-translate-y-0.5 hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-500/50",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
            {value}
          </p>
        </div>
        <div
          className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 transition-transform duration-200 group-hover:scale-105",
            ACCENT_MAP[accent],
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>

      {(subtitle || delta) && (
        <div className="mt-3 flex items-center justify-between gap-2 text-xs">
          <span className="truncate text-slate-500 dark:text-slate-400">
            {subtitle}
          </span>
          {delta && (
            <span
              className={cn(
                "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 font-semibold tabular-nums",
                delta.positive === undefined
                  ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  : delta.positive
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
              )}
            >
              {delta.label}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
