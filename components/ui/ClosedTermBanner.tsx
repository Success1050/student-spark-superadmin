"use client";

import React from "react";
import Link from "next/link";
import { Lock } from "lucide-react";

/**
 * Amber notice shown whenever the selected academic term (or session) is closed.
 * Records stay viewable but are read-only; admins are pointed to Sessions & Terms to reopen.
 */
export function ClosedTermBanner({
  termName,
  sessionName,
  isAdmin = false,
  message,
  className = "",
}: {
  termName?: string | null;
  sessionName?: string | null;
  isAdmin?: boolean;
  /** Optional override for the first sentence (e.g. "No open term — ask your school admin…"). */
  message?: string;
  className?: string;
}) {
  const label = [termName || "This term", sessionName ? `(${sessionName})` : ""].filter(Boolean).join(" ");
  return (
    <div
      role="status"
      className={`flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200 ${className}`}
    >
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
      <span>
        <span className="font-bold">{message || `${label} is closed. Records are final and can't be changed.`}</span>
        {isAdmin && (
          <>
            {" "}
            <Link
              href="/school-admin/sessions"
              className="font-bold underline underline-offset-2 hover:text-amber-900 dark:hover:text-amber-100"
            >
              Reopen it from Sessions &amp; Terms
            </Link>{" "}
            to make changes.
          </>
        )}
      </span>
    </div>
  );
}
