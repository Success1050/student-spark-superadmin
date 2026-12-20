"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Maximize, Minimize, RefreshCw } from "lucide-react";
import { extractWebApiError } from "@/lib/api/web-client";
import { lagosLongDate, staffAttendanceApi } from "@/lib/api/staff-attendance.api";

/** How long one code lasts (the backend changes it every 60 seconds). */
const CODE_PERIOD_SECONDS = 60;
/** Background refresh, in case the clock on this device drifts. */
const POLL_MS = 12_000;

type WakeLockSentinelLike = { release: () => Promise<void> };
type WakeLockNavigator = Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> } };

/** Full-screen code display kept open at the school entrance. */
export default function StaffSignInBoardPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => Date.now());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const lastExpiryRefetch = useRef(0);

  const boardQuery = useQuery({
    queryKey: ["web", "school-admin", "staff-attendance", "board"],
    queryFn: () => staffAttendanceApi.board(),
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    retry: 2,
    gcTime: 0,
  });
  const board = boardQuery.data;

  // Seconds left on the code, counted down locally from when we fetched it.
  const fetchedAt = boardQuery.dataUpdatedAt || now;
  const remaining = board
    ? Math.max(0, Math.ceil(board.expiresInSeconds - (now - fetchedAt) / 1000))
    : 0;

  // Tick once a second.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // When the countdown runs out, fetch the new code (at most once every 3 seconds).
  const { refetch, isFetching } = boardQuery;
  useEffect(() => {
    if (!board || remaining > 0 || isFetching) return;
    if (Date.now() - lastExpiryRefetch.current < 3000) return;
    lastExpiryRefetch.current = Date.now();
    void refetch();
  }, [board, remaining, isFetching, refetch]);

  // Keep the screen awake while the board is open.
  useEffect(() => {
    const nav = navigator as WakeLockNavigator;
    if (!nav.wakeLock) return;
    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        const s = await nav.wakeLock!.request("screen");
        if (cancelled) void s.release();
        else sentinel = s;
      } catch {
        // Not allowed (e.g. battery saver): the board still works.
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      if (sentinel) void sentinel.release().catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    } else {
      void (rootRef.current || document.documentElement).requestFullscreen?.().catch(() => undefined);
    }
  };

  const period = Math.max(CODE_PERIOD_SECONDS, board?.expiresInSeconds ?? 0);
  const pct = board ? Math.min(100, (remaining / period) * 100) : 0;
  const code = String(board?.code || "").split("");

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[60] flex flex-col bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-950 text-white"
    >
      {/* Top bar (small, so the code is the star) */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {isFullscreen ? (
          <span />
        ) : (
          <Link
            href="/school-admin/staff-sign-in"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Staff Sign-in
          </Link>
        )}
        <button
          type="button"
          onClick={toggleFullscreen}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-bold text-white/90 hover:bg-white/10 cursor-pointer"
        >
          {isFullscreen ? <Minimize className="h-3.5 w-3.5" /> : <Maximize className="h-3.5 w-3.5" />}
          {isFullscreen ? "Exit full screen" : "Full screen"}
        </button>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
        <p className="text-sm font-bold uppercase tracking-[0.3em] text-indigo-300">Staff Sign-in Board</p>
        <h1 className="mt-2 text-2xl font-extrabold sm:text-4xl">{board?.schoolName || " "}</h1>
        <p className="mt-1 text-base text-indigo-200 sm:text-xl">{lagosLongDate(board?.date)}</p>

        {boardQuery.isError && !board ? (
          <div className="mt-10 max-w-md rounded-2xl border border-rose-400/40 bg-rose-500/10 px-6 py-5">
            <p className="font-bold">Couldn&apos;t load the sign-in code</p>
            <p className="mt-1 text-sm text-rose-100">{extractWebApiError(boardQuery.error)}</p>
            <button
              type="button"
              onClick={() => void boardQuery.refetch()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Try again
            </button>
          </div>
        ) : (
          <>
            <div className="mt-8 flex gap-3 sm:gap-5" aria-live="polite" aria-label={`Sign-in code ${board?.code || ""}`}>
              {(code.length ? code : ["", "", "", ""]).map((d, i) => (
                <span
                  key={i}
                  className="flex h-28 w-20 items-center justify-center rounded-2xl bg-white/10 font-mono text-7xl font-black tabular-nums shadow-lg ring-1 ring-white/15 sm:h-44 sm:w-32 sm:text-[8rem] lg:h-56 lg:w-40 lg:text-[10rem]"
                >
                  {d || "·"}
                </span>
              ))}
            </div>

            <div className="mt-8 w-full max-w-xl">
              <div className="h-3 overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${
                    remaining <= 10 ? "bg-amber-400" : "bg-emerald-400"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="mt-2 text-sm text-indigo-200">
                {!board
                  ? "Loading code…"
                  : remaining > 0
                    ? `New code in ${remaining} second${remaining === 1 ? "" : "s"}`
                    : "Getting a new code…"}
              </p>
            </div>
          </>
        )}

        <div className="mt-10 max-w-2xl rounded-2xl bg-white/5 px-6 py-4 text-base ring-1 ring-white/10 sm:text-lg">
          <p className="font-bold">Teachers:</p>
          <p className="text-indigo-100">
            Open StudentSpark → <b>Sign in for today</b> → enter this code.
          </p>
          <p className="mt-1 text-sm text-indigo-300">Do the same when you leave, to sign out. The code changes every minute.</p>
        </div>
      </div>
    </div>
  );
}
