"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Clock, LogIn, LogOut } from "lucide-react";
import { extractWebApiError } from "@/lib/api/web-client";
import { lagosTime, staffAttendanceApi, type StaffTodayStatus } from "@/lib/api/staff-attendance.api";
import { StatusBadge } from "@/components/ui/StatusBadge";

const QUERY_KEY = ["web", "staff-attendance", "me-today"] as const;

/** "Sign in for today" card for teachers and other school staff. */
export function StaffSignInCard() {
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");

  const { data, isLoading, isError } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => staffAttendanceApi.myToday(),
    staleTime: 60_000,
    retry: 1,
  });

  const onDone = (next: StaffTodayStatus, message: string) => {
    queryClient.setQueryData(QUERY_KEY, next);
    setCode("");
    toast.success(message);
  };

  const signIn = useMutation({
    mutationFn: (c: string) => staffAttendanceApi.signIn(c),
    onSuccess: (res) =>
      onDone(res, `Signed in at ${lagosTime(res?.signedInAt)}${res?.isLate ? " · Late" : " · On time"}`),
    onError: (err) => toast.error(extractWebApiError(err)),
  });
  const signOut = useMutation({
    mutationFn: (c: string) => staffAttendanceApi.signOut(c),
    onSuccess: (res) => onDone(res, `Signed out at ${lagosTime(res?.signedOutAt)}`),
    onError: (err) => toast.error(extractWebApiError(err)),
  });

  // The school has not turned this on, or the account is not a school staff account.
  if (isError) return null;

  const signedIn = Boolean(data?.signedInAt);
  const signedOut = Boolean(data?.signedOutAt);
  const busy = signIn.isPending || signOut.isPending;
  const canSubmit = /^\d{4}$/.test(code) && !busy;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (signedIn) signOut.mutate(code);
    else signIn.mutate(code);
  };

  return (
    <div data-tour="staff-signin-card" className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/90 p-4 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              signedIn ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15" : "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15"
            }`}
          >
            {signedIn ? <CheckCircle2 className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-slate-900 dark:text-white">Sign in for today</p>
            {isLoading ? (
              <p className="text-xs text-slate-500">Checking…</p>
            ) : signedIn ? (
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                Signed in at <b>{lagosTime(data?.signedInAt)}</b>
                <StatusBadge label={data?.isLate ? "Late" : "On time"} tone={data?.isLate ? "amber" : "emerald"} />
                {signedOut ? (
                  <span>
                    · Signed out at <b>{lagosTime(data?.signedOutAt)}</b>
                  </span>
                ) : null}
              </p>
            ) : (
              <p className="text-xs text-slate-500">
                Not signed in yet.{data?.resumeTime ? ` Resumption time is ${data.resumeTime}.` : ""} Enter the 4-digit
                code on the school&apos;s Sign-in Board.
              </p>
            )}
          </div>
        </div>

        {!isLoading && !signedOut ? (
          <form onSubmit={submit} className="flex items-center gap-2">
            <input
              data-tour="staff-signin-code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="0000"
              aria-label="4-digit code from the Sign-in Board"
              className="w-24 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-center text-base font-extrabold tracking-[0.3em]"
            />
            <button
              data-tour="staff-signin-submit"
              type="submit"
              disabled={!canSubmit}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white disabled:opacity-45 cursor-pointer ${
                signedIn ? "bg-slate-700 hover:bg-slate-800" : "bg-indigo-600 hover:bg-indigo-700"
              }`}
            >
              {signedIn ? <LogOut className="h-3.5 w-3.5" /> : <LogIn className="h-3.5 w-3.5" />}
              {busy ? "Please wait…" : signedIn ? "Sign out" : "Sign in"}
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
