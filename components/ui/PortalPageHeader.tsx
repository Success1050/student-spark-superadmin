"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { SchoolLogo } from "@/components/ui/Avatars";

interface PortalPageHeaderProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  backHref?: string;
  backLabel?: string;
  schoolLogoUrl?: string | null;
  schoolName?: string | null;
  actions?: React.ReactNode;
  children?: React.ReactNode;
}

export function PortalPageHeader({
  title,
  subtitle,
  eyebrow,
  backHref,
  backLabel = "Back to Overview",
  schoolLogoUrl,
  schoolName,
  actions,
  children,
}: PortalPageHeaderProps) {
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xs">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3.5 min-w-0">
          {(schoolLogoUrl || schoolName) && (
            <SchoolLogo
              logoUrl={schoolLogoUrl}
              name={schoolName}
              size="lg"
              className="hidden sm:inline-flex"
            />
          )}
          <div className="min-w-0">
            {backHref && (
              <Link
                href={backHref}
                className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {backLabel}
              </Link>
            )}
            {eyebrow && (
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                {eyebrow}
              </p>
            )}
            <h1 className="mt-0.5 truncate text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {actions}
          </div>
        )}
      </div>

      {children && (
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80">
          {children}
        </div>
      )}
    </div>
  );
}
