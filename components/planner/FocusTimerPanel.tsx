"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BellOff, Check, Flame, HelpCircle, Loader2, Pause, Pencil, Play, RotateCcw, Timer, Trophy, X } from "lucide-react";
import { focusApi, type FocusCheck, type FocusCheckResult, type FocusFinishResult, type FocusStats } from "@/lib/api/focus.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { confirmDialog } from "@/lib/utils/confirm";
import { isHandledLimitError } from "@/lib/api/enforcement-events";
import { usePremiumStudyAccess } from "@/hooks/useEntitlements";
import { PremiumLimitBadge } from "@/components/entitlements/EnforcementModals";
import { useWebAuthStore } from "@/store/web-auth.store";
import { useFocusModeStore } from "@/store/focus-mode.store";

interface Props {
  initialSubject?: string;
  studyTaskId?: string;
  topic?: string;
  /** Optional preset length (5–90). */
  initialMinutes?: number;
}

/** Local timer state (localStorage) so the timer survives tab switches, sleep and reloads. */
interface LocalTimer {
  sessionId: string;
  plannedMinutes: number;
  accumulatedMs: number;
  /** Epoch ms the running segment started; null while paused. */
  segmentStartedAt: number | null;
  subject: string | null;
  topic: string | null;
  deepFocus: boolean;
}

type Phase = "setup" | "running" | "finished";

const STORAGE_KEY = "studentspark.focusTimer.v1";
const PRESETS = [15, 25, 50];
const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const STATS_KEY = ["web", "focus", "stats"] as const;

const elapsedMs = (t: LocalTimer, now = Date.now()) =>
  t.accumulatedMs + (t.segmentStartedAt ? Math.max(0, now - t.segmentStartedAt) : 0);

const clock = (totalSeconds: number) => {
  const s = Math.max(0, Math.round(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

const fmtMin = (min: number) => {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
};

const saveLocal = (t: LocalTimer | null) => {
  try {
    if (t) localStorage.setItem(STORAGE_KEY, JSON.stringify(t));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // best effort
  }
};

const loadLocal = (): LocalTimer | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LocalTimer) : null;
  } catch {
    return null;
  }
};

const card = "rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs";
const input =
  "w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-indigo-400";
const chip = (on: boolean) =>
  `rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
    on
      ? "border-indigo-500 bg-indigo-500 text-white"
      : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-300"
  }`;
const primaryBtn =
  "inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60";
const ghostBtn =
  "inline-flex items-center justify-center gap-2 rounded-xl border-2 border-indigo-500 px-4 py-2 text-xs font-bold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/10";

/**
 * Focus timer that tracks real study on the server: subject, 15/25/50/custom minutes, pause /
 * finish, deep focus (no live notification toasts), today vs goal, weekly chart, and the
 * premium 5-question check.
 */
export default function FocusTimerPanel({ initialSubject, studyTaskId, topic, initialMinutes }: Props) {
  const qc = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const { badgeTextFor } = usePremiumStudyAccess();
  const setDeepFocusFlag = useFocusModeStore((s) => s.setDeepFocus);

  const statsQuery = useQuery<FocusStats>({
    queryKey: STATS_KEY,
    queryFn: () => focusApi.stats(),
    enabled: Boolean(user?.id),
    staleTime: 30_000,
  });
  const stats = statsQuery.data;

  const refresh = useCallback(
    (withLearning = false) => {
      void qc.invalidateQueries({ queryKey: ["web", "focus"] });
      if (withLearning) {
        void qc.invalidateQueries({ queryKey: ["web", "learning"] });
        void qc.invalidateQueries({ queryKey: ["web", "planner"] });
        void qc.invalidateQueries({ queryKey: ["web", "drills"] });
        void qc.invalidateQueries({ queryKey: ["web", "reports"] });
      }
    },
    [qc],
  );

  const startMut = useMutation({ mutationFn: focusApi.start, onSuccess: () => refresh() });
  const finishMut = useMutation({
    mutationFn: (v: { id: string; secs: number }) => focusApi.finish(v.id, v.secs),
    onSuccess: () => refresh(true),
  });
  const cancelMut = useMutation({ mutationFn: focusApi.cancel, onSuccess: () => refresh() });
  const checkMut = useMutation({ mutationFn: focusApi.check, onSettled: () => refresh(true) });
  const submitMut = useMutation({
    mutationFn: (v: { id: string; answers: (number | null)[] }) => focusApi.submitCheck(v.id, v.answers),
    onSuccess: () => refresh(true),
  });
  const goalMut = useMutation({ mutationFn: focusApi.setGoal, onSuccess: () => refresh() });

  const presetFromProps = initialMinutes && initialMinutes >= 5 && initialMinutes <= 90 ? Math.round(initialMinutes) : 25;
  const [phase, setPhase] = useState<Phase>("setup");
  const [subject, setSubject] = useState(initialSubject || "");
  const [topicText, setTopicText] = useState(topic || "");
  const [taskId, setTaskId] = useState<string | undefined>(studyTaskId);
  const [minutes, setMinutes] = useState(presetFromProps);
  const [customOpen, setCustomOpen] = useState(!PRESETS.includes(presetFromProps));
  const [customText, setCustomText] = useState(PRESETS.includes(presetFromProps) ? "" : String(presetFromProps));
  const [deepFocus, setDeepFocus] = useState(false);

  // A new request from the planner refills the form while idle (adjusting state on prop change).
  const requestKey = JSON.stringify([initialSubject, topic, studyTaskId, initialMinutes]);
  const [seenRequest, setSeenRequest] = useState(requestKey);
  if (requestKey !== seenRequest && phase === "setup") {
    setSeenRequest(requestKey);
    if (initialSubject !== undefined) setSubject(initialSubject);
    if (topic !== undefined) setTopicText(topic);
    setTaskId(studyTaskId);
    if (initialMinutes && initialMinutes >= 5 && initialMinutes <= 90) {
      const m = Math.round(initialMinutes);
      setMinutes(m);
      setCustomOpen(!PRESETS.includes(m));
      setCustomText(PRESETS.includes(m) ? "" : String(m));
    }
  }

  const [timer, setTimer] = useState<LocalTimer | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const autoFinished = useRef(false);
  const [restored, setRestored] = useState(false);

  const [result, setResult] = useState<FocusFinishResult | null>(null);
  const [check, setCheck] = useState<FocusCheck["check"] | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [checkResult, setCheckResult] = useState<FocusCheckResult | null>(null);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalText, setGoalText] = useState("");

  const updateTimer = setTimer;

  // Restore a running session once stats arrive (local first, else the server's running session).
  if (!restored && stats) {
    setRestored(true);
    const local = loadLocal();
    const running = stats.running;
    if (local && running && local.sessionId === running.id) {
      setTimer(local);
      setDeepFocus(local.deepFocus);
      setPhase("running");
    } else if (running) {
      setTimer({
        sessionId: running.id,
        plannedMinutes: running.plannedMinutes,
        accumulatedMs: 0,
        segmentStartedAt: new Date(running.startedAt).getTime(),
        subject: running.subject,
        topic: running.topic,
        deepFocus: running.deepFocus,
      });
      setDeepFocus(running.deepFocus);
      setPhase("running");
    }
  }

  // Persist the timer (after restoring, so the stored one isn't wiped on mount).
  useEffect(() => {
    if (restored) saveLocal(timer);
  }, [restored, timer]);

  // Tick (time comes from timestamps, so background tabs stay correct).
  useEffect(() => {
    if (phase !== "running") return;
    const iv = setInterval(() => setNow(Date.now()), 1000);
    const onVis = () => setNow(Date.now());
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [phase]);

  useEffect(() => {
    setDeepFocusFlag(phase === "running" && deepFocus);
  }, [phase, deepFocus, setDeepFocusFlag]);
  useEffect(() => () => setDeepFocusFlag(false), [setDeepFocusFlag]);

  const plannedSec = (timer?.plannedMinutes ?? minutes) * 60;
  const focusedSec = timer ? Math.floor(elapsedMs(timer, now) / 1000) : 0;
  const remainingSec = Math.max(0, plannedSec - focusedSec);
  const paused = Boolean(timer && timer.segmentStartedAt === null);

  // Tab title shows the countdown while running.
  useEffect(() => {
    if (phase !== "running") return;
    const prev = document.title;
    document.title = `${clock(remainingSec)} · Focus`;
    return () => {
      document.title = prev;
    };
  }, [phase, remainingSec]);

  const finish = useCallback(
    async (t: LocalTimer) => {
      try {
        const res = await finishMut.mutateAsync({ id: t.sessionId, secs: Math.floor(elapsedMs(t) / 1000) });
        updateTimer(null);
        setResult(res);
        setCheck(null);
        setCheckResult(null);
        setAnswers([]);
        setPhase("finished");
      } catch (e) {
        autoFinished.current = false;
        toast.error(extractWebApiError(e));
      }
    },
    [finishMut, updateTimer],
  );

  useEffect(() => {
    if (phase === "running" && timer && remainingSec <= 0 && !autoFinished.current && !finishMut.isPending) {
      autoFinished.current = true;
      try {
        navigator.vibrate?.([300, 150, 300]);
      } catch {
        // ignore
      }
      void finish(timer);
    }
  }, [phase, timer, remainingSec, finish, finishMut.isPending]);

  const start = async () => {
    const planned = customOpen ? Math.round(Number(customText)) : minutes;
    if (!Number.isFinite(planned) || planned < 5 || planned > 90) {
      toast.error("Choose between 5 and 90 minutes.");
      return;
    }
    try {
      const res = await startMut.mutateAsync({
        subject: subject.trim() || undefined,
        topic: topicText.trim() || undefined,
        studyTaskId: taskId,
        plannedMinutes: planned,
        deepFocus,
      });
      autoFinished.current = false;
      setNow(Date.now());
      updateTimer({
        sessionId: res.session.id,
        plannedMinutes: res.session.plannedMinutes,
        accumulatedMs: 0,
        segmentStartedAt: Date.now(),
        subject: res.session.subject,
        topic: res.session.topic,
        deepFocus,
      });
      setResult(null);
      setPhase("running");
    } catch (e) {
      toast.error(extractWebApiError(e));
    }
  };

  const togglePause = () => {
    if (!timer) return;
    const t = Date.now();
    setNow(t);
    updateTimer(
      timer.segmentStartedAt ? { ...timer, accumulatedMs: elapsedMs(timer, t), segmentStartedAt: null } : { ...timer, segmentStartedAt: t },
    );
  };

  const confirmFinish = async () => {
    if (!timer) return;
    if (focusedSec / plannedSec < 0.6) {
      const ok = await confirmDialog({
        title: "Finish Focus Session Early?",
        message: `You've focused for ${fmtMin(focusedSec / 60)}. Those minutes still count, but the session won't count as completed (needs 60%). Finish now?`,
        confirmLabel: "Finish Now",
        variant: "warning",
      });
      if (!ok) return;
    }
    void finish(timer);
  };

  const discard = async () => {
    if (!timer) return;
    const confirmed = await confirmDialog({
      title: "Discard Focus Session?",
      message: "Discard this session? It won't be counted.",
      confirmLabel: "Discard",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      await cancelMut.mutateAsync(timer.sessionId);
    } catch {
      // starting a new session abandons it on the server anyway
    }
    updateTimer(null);
    setPhase("setup");
  };

  const toggleDeepFocus = () => {
    const v = !deepFocus;
    setDeepFocus(v);
    if (timer) updateTimer({ ...timer, deepFocus: v });
  };

  const openCheck = async () => {
    if (!result) return;
    try {
      const res = await checkMut.mutateAsync(result.session.id);
      setCheck(res.check);
      setAnswers(res.check.questions.map(() => null));
      setCheckResult(res.result ?? null);
    } catch (e) {
      if (isHandledLimitError(e)) return;
      toast.error(extractWebApiError(e));
    }
  };

  const submitCheck = async () => {
    if (!result || !check) return;
    if (answers.some((a) => a === null)) {
      toast.error("Answer every question first.");
      return;
    }
    try {
      const res = await submitMut.mutateAsync({ id: result.session.id, answers });
      setCheckResult(res.result);
    } catch (e) {
      toast.error(extractWebApiError(e));
    }
  };

  const saveGoal = async () => {
    const n = Math.round(Number(goalText));
    if (!Number.isFinite(n) || n < 10 || n > 600) {
      toast.error("Daily goal must be between 10 and 600 minutes.");
      return;
    }
    try {
      await goalMut.mutateAsync(n);
      setEditingGoal(false);
      toast.success(`Daily goal set to ${fmtMin(n)}.`);
    } catch (e) {
      toast.error(extractWebApiError(e));
    }
  };

  const today = result?.today ?? stats?.today;
  const goal = stats?.dailyGoalMinutes ?? today?.goalMinutes ?? 60;
  const todayMin = today?.minutes ?? 0;
  const suggestions = useMemo(() => (stats?.subjectSuggestions || []).slice(0, 12), [stats?.subjectSuggestions]);
  const checkBadge = badgeTextFor("focus_check");

  const deepFocusRow = (
    <div className="mt-4 flex items-start justify-between gap-3">
      <div>
        <p className="text-xs font-bold text-slate-800 dark:text-slate-100">Deep focus</p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">Hides live notification pop-ups during the session. Keep this tab open.</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={deepFocus}
        onClick={toggleDeepFocus}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${deepFocus ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-700"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${deepFocus ? "left-5" : "left-0.5"}`} />
      </button>
    </div>
  );

  let body: React.ReactNode;
  if (phase === "running" && timer) {
    const pct = Math.min(100, Math.round((focusedSec / plannedSec) * 100));
    body = (
      <div className={card}>
        <p className="truncate text-center text-xs font-bold text-slate-500 dark:text-slate-400">
          {timer.subject || "Focus session"}
          {timer.topic ? ` · ${timer.topic}` : ""}
        </p>
        <p className={`mt-1 text-center text-6xl font-black tabular-nums ${paused ? "text-slate-400" : "text-slate-900 dark:text-white"}`}>
          {clock(remainingSec)}
        </p>
        <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
          {paused ? "Paused" : "Focusing"} · {fmtMin(focusedSec / 60)} of {timer.plannedMinutes}m
        </p>
        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div className={`h-full rounded-full transition-all ${pct >= 60 ? "bg-emerald-500" : "bg-indigo-500"}`} style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" className={ghostBtn} onClick={togglePause}>
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            {paused ? "Resume" : "Pause"}
          </button>
          <button type="button" className={primaryBtn} onClick={confirmFinish} disabled={finishMut.isPending}>
            {finishMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Finish
          </button>
        </div>
        {deepFocusRow}
        {deepFocus && (
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-indigo-600 dark:text-indigo-300">
            <BellOff className="h-3.5 w-3.5" /> Deep focus is on. Notifications wait in your bell until you finish.
          </p>
        )}
        <button type="button" onClick={discard} className="mx-auto mt-3 block text-[11px] text-slate-400 underline">
          Discard session
        </button>
      </div>
    );
  } else if (phase === "finished" && result) {
    body = (
      <div className={card}>
        <div className="flex justify-center">
          {result.summary.completed ? <Trophy className="h-7 w-7 text-amber-500" /> : <Timer className="h-7 w-7 text-indigo-500" />}
        </div>
        <p className="mt-1 text-center text-xl font-black text-slate-900 dark:text-white">{fmtMin(result.summary.minutes)} focused</p>
        <p className="mt-1 text-center text-xs text-slate-500 dark:text-slate-400">{result.summary.message}</p>
        {result.summary.taskCompleted && <p className="mt-1 text-center text-xs font-semibold text-emerald-600">✓ Study plan task marked done</p>}

        {checkResult ? (
          <CheckResultView result={checkResult} />
        ) : check ? (
          <div className="mt-4 space-y-3">
            <p className="text-sm font-black text-slate-900 dark:text-white">Quick check{check.subject ? ` · ${check.subject}` : ""}</p>
            {check.questions.map((q, qi) => (
              <div key={q.itemId} className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3">
                <p className="mb-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {qi + 1}. {q.prompt}
                </p>
                <div className="space-y-1.5">
                  {q.options.map((o, oi) => {
                    const chosen = answers[qi] === oi;
                    return (
                      <button
                        type="button"
                        key={oi}
                        onClick={() => setAnswers((prev) => prev.map((a, i) => (i === qi ? oi : a)))}
                        className={`flex w-full items-start gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                          chosen
                            ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15"
                            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-300"
                        }`}
                      >
                        <span className={`font-black ${chosen ? "text-indigo-600" : "text-slate-400"}`}>{String.fromCharCode(65 + oi)}</span>
                        <span className="text-slate-800 dark:text-slate-100">{o}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <button type="button" className={primaryBtn} onClick={submitCheck} disabled={submitMut.isPending}>
              {submitMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Submit answers
            </button>
          </div>
        ) : result.summary.canCheck ? (
          <div className="mt-4 space-y-1.5">
            <button type="button" className={primaryBtn} onClick={openCheck} disabled={checkMut.isPending}>
              {checkMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <HelpCircle className="h-4 w-4" />}
              {checkMut.isPending ? "Preparing questions…" : "Take the 5-question check"}
            </button>
            {checkBadge && (
              <div className="flex justify-center">
                <PremiumLimitBadge text={checkBadge} />
              </div>
            )}
          </div>
        ) : null}

        <button
          type="button"
          className={`${ghostBtn} mt-3 w-full`}
          onClick={() => {
            setResult(null);
            setCheck(null);
            setCheckResult(null);
            setPhase("setup");
          }}
        >
          <RotateCcw className="h-4 w-4" /> New session
        </button>
      </div>
    );
  } else {
    body = (
      <div className={card}>
        <p className="mb-3 flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
          <Timer className="h-4 w-4 text-indigo-500" /> Focus timer
        </p>
        <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">Subject</label>
        <input className={input} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Chemistry, MTH 101" maxLength={120} />
        {suggestions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {suggestions.map((sug) => {
              const on = sug.toLowerCase() === subject.trim().toLowerCase();
              return (
                <button type="button" key={sug} className={chip(on)} onClick={() => setSubject(on ? "" : sug)}>
                  {sug}
                </button>
              );
            })}
          </div>
        )}
        <label className="mb-1 mt-3 block text-[11px] font-bold text-slate-600 dark:text-slate-300">Topic (optional)</label>
        <input className={input} value={topicText} onChange={(e) => setTopicText(e.target.value)} placeholder="e.g. Mole concept" maxLength={120} />
        <label className="mb-1 mt-3 block text-[11px] font-bold text-slate-600 dark:text-slate-300">Length</label>
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((m) => (
            <button
              type="button"
              key={m}
              className={chip(!customOpen && minutes === m)}
              onClick={() => {
                setMinutes(m);
                setCustomOpen(false);
              }}
            >
              {m} min
            </button>
          ))}
          <button type="button" className={chip(customOpen)} onClick={() => setCustomOpen(true)}>
            Custom
          </button>
          {customOpen && (
            <span className="flex items-center gap-1 text-[11px] text-slate-500">
              <input
                className={`${input} w-16 text-center`}
                value={customText}
                onChange={(e) => setCustomText(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))}
                placeholder="5–90"
                inputMode="numeric"
              />
              min
            </span>
          )}
        </div>
        {deepFocusRow}
        {taskId && <p className="mt-2 text-[11px] text-slate-500">Linked to a study plan task: finishing it marks the task done.</p>}
        <button type="button" className={`${primaryBtn} mt-4`} onClick={start} disabled={startMut.isPending || statsQuery.isLoading}>
          {startMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          Start focusing
        </button>
        <p className="mt-2 text-center text-[10px] text-slate-400">
          Sessions count as completed at 60% of the planned time. Paused time isn&apos;t counted.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {body}

      {/* Today vs goal */}
      <div className={card}>
        <div className="flex items-center justify-between">
          <p className="text-sm font-black text-slate-900 dark:text-white">Today</p>
          {editingGoal ? (
            <div className="flex items-center gap-1.5">
              <input
                className={`${input} w-16 text-center`}
                value={goalText}
                onChange={(e) => setGoalText(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))}
                inputMode="numeric"
                autoFocus
              />
              <span className="text-[11px] text-slate-500">min</span>
              <button type="button" onClick={saveGoal} disabled={goalMut.isPending} className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white">
                {goalMut.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : "Save"}
              </button>
              <button type="button" onClick={() => setEditingGoal(false)} aria-label="Cancel">
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setGoalText(String(goal));
                setEditingGoal(true);
              }}
              className="flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-300"
            >
              Goal {fmtMin(goal)} <Pencil className="h-3 w-3" />
            </button>
          )}
        </div>
        <div className="mt-2 flex items-end justify-between">
          <p className="text-2xl font-black text-slate-900 dark:text-white">
            {fmtMin(todayMin)} <span className="text-xs font-semibold text-slate-400">/ {fmtMin(goal)}</span>
          </p>
          {stats && (
            <p className="flex items-center gap-1 text-[11px] font-bold text-slate-700 dark:text-slate-200">
              <Flame className="h-4 w-4 text-orange-500" /> {stats.streak}-day focus streak
            </p>
          )}
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className={`h-full rounded-full transition-all ${todayMin >= goal ? "bg-emerald-500" : "bg-indigo-500"}`}
            style={{ width: `${Math.min(100, Math.round((todayMin / Math.max(1, goal)) * 100))}%` }}
          />
        </div>
        {todayMin >= goal && <p className="mt-1.5 text-[11px] font-semibold text-emerald-600">Daily goal reached 🎯</p>}
      </div>

      {/* This week */}
      {stats && (
        <div className={card}>
          <div className="flex items-center justify-between">
            <p className="text-sm font-black text-slate-900 dark:text-white">This week</p>
            <p className="text-[11px] text-slate-500">
              {fmtMin(stats.week.totalMinutes)} · {stats.week.sessions} session{stats.week.sessions === 1 ? "" : "s"}
            </p>
          </div>
          <div className="mt-3 flex h-32 items-end justify-between gap-2">
            {stats.week.days.map((d, i) => {
              const max = Math.max(goal, ...stats.week.days.map((x) => x.minutes), 1);
              const h = Math.round((d.minutes / max) * 96);
              const isToday = d.date === stats.today.date;
              return (
                <div key={d.date} className="flex flex-1 flex-col items-center" title={`${d.date}: ${fmtMin(d.minutes)}`}>
                  <span className="h-4 text-[10px] text-slate-400">{d.minutes || ""}</span>
                  <div className="flex h-24 w-full items-end justify-center">
                    <div
                      className={`w-full max-w-[22px] rounded-md ${d.minutes ? (d.goalMet ? "bg-emerald-500" : "bg-indigo-500") : "bg-slate-200 dark:bg-slate-700"}`}
                      style={{ height: Math.max(d.minutes ? 4 : 2, h) }}
                    />
                  </div>
                  <span className={`mt-1 text-[10px] ${isToday ? "font-black text-indigo-600" : "text-slate-500"}`}>{DAY_LETTERS[i]}</span>
                </div>
              );
            })}
          </div>
          {stats.week.bySubject.length > 0 && (
            <div className="mt-3 space-y-1">
              {stats.week.bySubject.slice(0, 4).map((b) => (
                <div key={b.subject} className="flex justify-between text-[11px]">
                  <span className="truncate pr-2 text-slate-700 dark:text-slate-200">{b.subject}</span>
                  <span className="text-slate-500">{fmtMin(b.minutes)}</span>
                </div>
              ))}
            </div>
          )}
          {stats.bestSession && (
            <p className="mt-2 text-[11px] text-slate-500">
              🏆 Best session: {fmtMin(stats.bestSession.minutes)}
              {stats.bestSession.subject ? ` · ${stats.bestSession.subject}` : ""}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function CheckResultView({ result }: { result: FocusCheckResult }) {
  return (
    <div className="mt-4 space-y-2">
      <p className="text-center text-2xl font-black text-slate-900 dark:text-white">
        {result.score}/{result.total}
      </p>
      <p className="text-center text-xs text-slate-500 dark:text-slate-400">{result.message}</p>
      {result.items.map((it, i) => (
        <div key={it.itemId} className={`rounded-2xl border-l-4 bg-slate-50 dark:bg-slate-800/60 p-3 ${it.correct ? "border-emerald-500" : "border-rose-500"}`}>
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            {i + 1}. {it.prompt}
          </p>
          <p className="mt-1 text-[11px] text-emerald-600">✓ {it.options[it.answerIndex]}</p>
          {!it.correct && it.chosenIndex !== null && <p className="text-[11px] text-rose-500">✗ You chose: {it.options[it.chosenIndex]}</p>}
          {it.explanation && <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{it.explanation}</p>}
        </div>
      ))}
    </div>
  );
}
