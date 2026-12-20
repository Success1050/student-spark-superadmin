"use client";

import React, { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { io, type Socket } from "socket.io-client";
import { toast } from "sonner";
import {
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  Search,
  Share2,
  Swords,
  Trophy,
  WifiOff,
  XCircle,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { WEB_WS_BASE_URL } from "@/lib/api/web-client";
import { emitEnforcementEvent } from "@/lib/api/enforcement-events";
import { AntiCheatGuard } from "@/components/security/AntiCheatGuard";
import { UserAvatar } from "@/components/ui/Avatars";
import { SPEED_MATH_TOPIC_OPTIONS, BATTLE_EMOJIS } from "./solo-utils";

type BattleGameType = "QUIZ" | "SPEED_MATH" | "TRUE_FALSE";

const BATTLE_LIMITS = {
  count: { min: 5, max: 20 },
  seconds: { min: 8, max: 60 },
};

function clampInt(val: number, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(max, Math.max(min, n));
}

interface OneVOneBattleArenaProps {
  initialPin?: string;
  initialMode?: "HOST" | "JOIN" | null;
  selectedNoteId?: string;
  focusTopic?: string;
  difficulty?: "EASY" | "MEDIUM" | "HARD";
  readyNotes?: Array<{ id: string; title: string }>;
  topicSuggestions?: string[];
  canPlayGame: () => boolean;
}

export function OneVOneBattleArena({
  initialPin,
  initialMode,
  selectedNoteId,
  focusTopic = "General knowledge",
  difficulty = "MEDIUM",
  readyNotes = [],
  topicSuggestions = ["General knowledge"],
  canPlayGame,
}: OneVOneBattleArenaProps) {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const accessToken = useWebAuthStore((s) => s.accessToken);

  // Personal / 1v1 Duel Settings & Game of Choice
  const [gameType, setGameType] = useState<BattleGameType>("QUIZ");
  const [localDifficulty, setLocalDifficulty] = useState<"EASY" | "MEDIUM" | "HARD">(
    difficulty,
  );
  const [localNoteId, setLocalNoteId] = useState<string>(selectedNoteId || "");
  const [topicText, setTopicText] = useState<string>(focusTopic || "General knowledge");
  const [mathTopics, setMathTopics] = useState<string[]>([
    "ARITHMETIC",
    "PERCENTAGES",
    "ALGEBRA",
  ]);
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [secondsPerQuestion, setSecondsPerQuestion] = useState<number>(15);

  const [joinPin, setJoinPin] = useState(initialPin || "");
  const [battleState, setBattleState] = useState<any>(null);
  const [answeredOpt, setAnsweredOpt] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(15);
  const [opponentAnswered, setOpponentAnswered] = useState(false);
  const [lastReaction, setLastReaction] = useState<{ sender: string; emoji: string } | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const autoJoinedRef = useRef<string>("");

  useEffect(() => {
    return () => {
      socketRef.current?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (battleState?.status !== "LIVE" || !battleState?.currentQuestion) return;
    if (timeLeft <= 0) return;
    const t = window.setInterval(() => setTimeLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [battleState?.status, battleState?.currentQuestion, timeLeft]);

  const connectSocket = (
    mode: "HOST" | "JOIN" | "QUICK",
    roomPin?: string,
  ) => {
    if (!user?.id) return;
    socketRef.current?.disconnect();
    setOpponentAnswered(false);
    setAnsweredOpt(null);

    const socket = io(`${WEB_WS_BASE_URL}/games/quiz-battle`, {
      auth: { token: accessToken },
      query: { userId: user.id },
      transports: ["websocket", "polling"],
    });

    const clampedCount = clampInt(
      questionCount,
      BATTLE_LIMITS.count.min,
      BATTLE_LIMITS.count.max,
      5,
    );
    const clampedSec = clampInt(
      secondsPerQuestion,
      BATTLE_LIMITS.seconds.min,
      BATTLE_LIMITS.seconds.max,
      15,
    );
    const cleanFocus =
      !localNoteId && gameType !== "SPEED_MATH" && topicText.trim()
        ? topicText.trim().slice(0, 80)
        : undefined;

    const fireAction = () => {
      if (mode === "HOST") {
        const pin =
          roomPin || `SPK-${Math.floor(1000 + Math.random() * 9000)}`;
        socket.emit("battle:host", {
          userId: user.id,
          userName: user.fullName || "Scholar",
          avatarUrl: user.avatarUrl,
          noteId: localNoteId || undefined,
          roomPin: pin,
          gameType,
          focus: cleanFocus,
          difficulty: localDifficulty,
          questionCount: clampedCount,
          secondsPerQuestion: clampedSec,
          mathTopics: gameType === "SPEED_MATH" ? mathTopics : undefined,
        });
      } else if (mode === "JOIN" && roomPin) {
        socket.emit("battle:join", {
          roomPin: roomPin.trim().toUpperCase(),
          userId: user.id,
          userName: user.fullName || "Scholar",
          avatarUrl: user.avatarUrl,
        });
      } else if (mode === "QUICK") {
        socket.emit("battle:quick_match", {
          userId: user.id,
          userName: user.fullName || "Scholar",
          avatarUrl: user.avatarUrl,
          noteId: localNoteId || undefined,
          gameType,
          focus: cleanFocus,
          difficulty: localDifficulty,
          questionCount: clampedCount,
          secondsPerQuestion: clampedSec,
          mathTopics: gameType === "SPEED_MATH" ? mathTopics : undefined,
        });
      }
    };

    if (socket.connected) fireAction();
    else socket.on("connect", fireAction);

    socket.on("battle:hosted", (payload: any) => {
      setBattleState({
        ...payload,
        roomPin: payload.roomPin,
        status: "WAITING",
      });
    });

    socket.on("battle:searching", (payload: any) => {
      setBattleState({
        status: "SEARCHING",
        searchingMessage: payload?.message || "Finding an online opponent...",
      });
    });

    socket.on("battle:preparing", (payload: any) => {
      setBattleState((prev: any) => ({
        ...prev,
        status: "PREPARING",
        preparingMessage: payload?.message || "Preparing duel questions...",
      }));
    });

    socket.on("battle:ready", (payload: any) => {
      setBattleState((prev: any) => ({
        ...prev,
        ...payload,
        status: "COUNTDOWN",
        countdown: 3,
      }));
    });

    socket.on("battle:countdown", (payload: any) => {
      setBattleState((prev: any) => ({
        ...prev,
        status: "COUNTDOWN",
        countdown: payload?.count ?? 0,
      }));
    });

    socket.on("battle:question", (payload: any) => {
      setAnsweredOpt(null);
      setOpponentAnswered(false);
      setTimeLeft(payload?.durationSeconds ?? 15);
      setBattleState((prev: any) => ({
        ...prev,
        status: "LIVE",
        roundResult: null,
        currentQuestion: payload,
        hostScore: payload?.hostScore ?? prev?.hostScore ?? 0,
        opponentScore: payload?.opponentScore ?? prev?.opponentScore ?? 0,
      }));
    });

    socket.on("battle:opponent_answered", () => {
      setOpponentAnswered(true);
    });

    socket.on("battle:round_result", (payload: any) => {
      setBattleState((prev: any) => ({
        ...prev,
        roundResult: payload,
        hostScore: payload?.hostScore ?? prev?.hostScore ?? 0,
        opponentScore: payload?.opponentScore ?? prev?.opponentScore ?? 0,
      }));
    });

    socket.on("battle:completed", (payload: any) => {
      setBattleState((prev: any) => ({
        ...prev,
        status: "COMPLETED",
        result: payload,
        hostScore: payload?.hostScore ?? prev?.hostScore ?? 0,
        opponentScore: payload?.opponentScore ?? prev?.opponentScore ?? 0,
      }));
      void import("canvas-confetti").then(({ default: confetti }) => confetti({ particleCount: 70, spread: 65 }));
      void queryClient.invalidateQueries({ queryKey: ["web", "arcade"] });
      void queryClient.invalidateQueries({ queryKey: ["web", "games"] });
    });

    socket.on("battle:reaction_received", (payload: any) => {
      setLastReaction({
        sender: payload?.senderName || payload?.userName || "Opponent",
        emoji: payload?.emoji || "🔥",
      });
      window.setTimeout(() => setLastReaction(null), 2400);
    });

    socket.on("battle:opponent_disconnected", (payload: any) => {
      setBattleState((prev: any) => ({
        ...prev,
        status: "DISCONNECTED",
        disconnectMessage:
          payload?.message || "Your opponent disconnected from the duel.",
      }));
    });

    socket.on("battle:error", (err: any) => {
      const code = String(err?.code || "").toUpperCase();
      if (code === "GAME_LOCKED" || code === "GAME_DISABLED" || code === "SUBSCRIPTION_REQUIRED") {
        setBattleState(null);
        socket.disconnect();
        emitEnforcementEvent({
          kind: "CREDIT_PROMPT",
          code: code === "GAME_DISABLED" ? "GAME_DISABLED" : "GAME_LOCKED",
          title: code === "GAME_DISABLED" ? "1v1 Battle Unavailable" : "1v1 Battle Locked",
          message: err?.message || "Upgrade your plan or use Spark Credits to unlock 1v1 Battles.",
          action: "game_play",
          canBuyCredits: code !== "GAME_DISABLED",
        });
        return;
      }
      toast.error(err?.message || "Battle connection error");
      setBattleState((prev: any) =>
        prev?.status === "JOINING" || prev?.status === "SEARCHING" ? null : prev,
      );
    });

    socketRef.current = socket;
  };

  useEffect(() => {
    if (!initialPin || !user?.id || !accessToken) return;
    const key = `${initialMode || "JOIN"}:${initialPin}`;
    if (autoJoinedRef.current === key) return;
    autoJoinedRef.current = key;
    setJoinPin(initialPin);
    connectSocket(initialMode === "HOST" ? "HOST" : "JOIN", initialPin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPin, initialMode, user?.id, accessToken]);

  const handleHost = () => {
    if (!canPlayGame()) return;
    const pin = `SPK-${Math.floor(1000 + Math.random() * 9000)}`;
    setBattleState({ roomPin: pin, status: "PREPARING" });
    connectSocket("HOST", pin);
  };

  const handleQuickMatch = () => {
    if (!canPlayGame()) return;
    setBattleState({ status: "SEARCHING", searchingMessage: "Searching for opponent..." });
    connectSocket("QUICK");
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinPin.trim() || !canPlayGame()) return;
    const pin = joinPin.trim().toUpperCase();
    setBattleState({ roomPin: pin, status: "JOINING" });
    connectSocket("JOIN", pin);
  };

  const handleReset = () => {
    socketRef.current?.disconnect();
    setBattleState(null);
    setAnsweredOpt(null);
    setOpponentAnswered(false);
  };

  const copyInvite = () => {
    const pin = battleState?.roomPin;
    if (!pin) return;
    void navigator.clipboard.writeText(pin);
    toast.success(`Battle PIN copied: ${pin}`);
  };

  const shareInvite = async () => {
    const pin = battleState?.roomPin;
    if (!pin) return;
    const shareUrl = `${window.location.origin}/app/arcade?tab=BATTLE&pin=${encodeURIComponent(pin)}`;
    if (navigator.share) {
      await navigator
        .share({
          title: "1v1 StudentSpark Quiz Duel",
          text: `Challenge me in a live 1v1 Quiz Battle on StudentSpark! PIN: ${pin}`,
          url: shareUrl,
        })
        .catch(() => undefined);
    } else {
      void navigator.clipboard.writeText(shareUrl);
      toast.success("Duel link copied to clipboard!");
    }
  };

  const isHostUser = battleState?.host?.userId === user?.id;
  const myXpAwarded = battleState?.result
    ? isHostUser
      ? battleState.result.host?.xpAwarded
      : battleState.result.opponent?.xpAwarded
    : null;
  const didIWin =
    battleState?.result &&
    !battleState.result.isTie &&
    battleState.result.winnerId === user?.id;

  return (
    <div className="space-y-4">
      <AntiCheatGuard
        active={battleState?.status === "LIVE"}
        label="1v1 Quiz Battle"
        maxViolations={3}
      />

      {!battleState ? (
        <div className="space-y-5">
          {/* Personal / 1v1 Game Settings & Game of Choice */}
          <div data-tour="battle-settings" className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  1v1 Duel Settings &amp; Game of Choice
                </h2>
                <p className="text-[11px] text-slate-500">
                  Pick your preferred 1v1 game format, topic / general knowledge, difficulty, rounds, and timer before hosting or quick-matching.
                </p>
              </div>
              <span className="rounded-full bg-indigo-500/10 px-3 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-300">
                {gameType === "SPEED_MATH"
                  ? "Speed Math"
                  : gameType === "TRUE_FALSE"
                    ? "True / False"
                    : "Quick Quiz"}{" "}
                · {localDifficulty} · {questionCount} Qs · {secondsPerQuestion}s/Q
              </span>
            </div>

            {/* Game of Choice */}
            <div className="space-y-1.5">
              <label className="font-bold text-slate-600 dark:text-slate-300 block">
                Game of Choice
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "QUIZ", label: "Quick Quiz (4 Options)" },
                    { id: "SPEED_MATH", label: "Speed Math" },
                    { id: "TRUE_FALSE", label: "True / False Blitz" },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGameType(g.id)}
                    className={`rounded-xl px-3.5 py-1.5 font-bold cursor-pointer transition ${
                      gameType === g.id
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {/* Source / Note Picker */}
              <div className="md:col-span-4 space-y-1">
                <label className="font-bold text-slate-600 dark:text-slate-300 block">
                  Question Source
                </label>
                <select
                  value={localNoteId}
                  onChange={(e) => setLocalNoteId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
                >
                  <option value="">Topic / General Knowledge</option>
                  {readyNotes.map((n) => (
                    <option key={n.id} value={n.id}>
                      📚 Note: {n.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* Topic / Area of Concentration */}
              {gameType !== "SPEED_MATH" ? (
                <div className="md:col-span-5 space-y-1">
                  <label className="font-bold text-slate-600 dark:text-slate-300 block">
                    Topic / Area of Concentration
                  </label>
                  <input
                    disabled={Boolean(localNoteId)}
                    value={topicText}
                    maxLength={80}
                    onChange={(e) => setTopicText(e.target.value)}
                    placeholder="e.g. General knowledge, Organic chemistry, WAEC English"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 disabled:opacity-50"
                  />
                </div>
              ) : (
                <div className="md:col-span-5 space-y-1">
                  <label className="font-bold text-slate-600 dark:text-slate-300 block">
                    Math Topics
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {SPEED_MATH_TOPIC_OPTIONS.map((t) => {
                      const active = mathTopics.includes(t.key);
                      return (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() =>
                            setMathTopics((prev) =>
                              active && prev.length > 1
                                ? prev.filter((x) => x !== t.key)
                                : active
                                  ? prev
                                  : [...prev, t.key],
                            )
                          }
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                            active
                              ? "bg-cyan-600 text-white"
                              : "border border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Difficulty */}
              <div className="md:col-span-3 space-y-1">
                <label className="font-bold text-slate-600 dark:text-slate-300 block">
                  Difficulty
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["EASY", "MEDIUM", "HARD"] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setLocalDifficulty(d)}
                      className={`rounded-xl py-2 font-bold cursor-pointer ${
                        localDifficulty === d
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {d.charAt(0) + d.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Topic suggestion chips */}
            {!localNoteId && gameType !== "SPEED_MATH" && topicSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-400 mr-1">
                  Quick topics:
                </span>
                {topicSuggestions.map((sug) => {
                  const selected =
                    topicText.trim().toLowerCase() === sug.trim().toLowerCase();
                  return (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => setTopicText(selected ? "" : sug)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                        selected
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {sug}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Questions & Timer per Question */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <label className="font-bold text-slate-600 dark:text-slate-300 block">
                  Questions ({BATTLE_LIMITS.count.min}–{BATTLE_LIMITS.count.max})
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[5, 8, 10, 15].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setQuestionCount(cnt)}
                      className={`rounded-xl border px-3 py-1.5 font-bold cursor-pointer ${
                        questionCount === cnt
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={BATTLE_LIMITS.count.min}
                    max={BATTLE_LIMITS.count.max}
                    value={questionCount}
                    onChange={(e) =>
                      setQuestionCount(Math.max(1, Number(e.target.value) || 5))
                    }
                    className="w-16 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-center font-bold"
                    title="Custom question count"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-600 dark:text-slate-300 block">
                  Time per Question ({BATTLE_LIMITS.seconds.min}–{BATTLE_LIMITS.seconds.max}s)
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[10, 15, 20, 30].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setSecondsPerQuestion(sec)}
                      className={`rounded-xl border px-3 py-1.5 font-bold cursor-pointer ${
                        secondsPerQuestion === sec
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                  <input
                    type="number"
                    min={BATTLE_LIMITS.seconds.min}
                    max={BATTLE_LIMITS.seconds.max}
                    value={secondsPerQuestion}
                    onChange={(e) =>
                      setSecondsPerQuestion(Math.max(1, Number(e.target.value) || 15))
                    }
                    className="w-16 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-center font-bold"
                    title="Custom seconds per question"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
            {/* Quick Match */}
            <div data-tour="battle-quick-match" className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-600">
                  <Search className="h-5 w-5" />
                </div>
                <h2 className="text-base font-extrabold">Quick Match Arena</h2>
                <p className="text-slate-500 leading-relaxed">
                  Match automatically with live students on Web or Mobile (or AI Scholar in 4 seconds if no challenger is online).
                </p>
              </div>
              <button
                type="button"
                onClick={handleQuickMatch}
                className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-500 py-2.5 font-bold text-white cursor-pointer"
              >
                Find Opponent Now
              </button>
            </div>

            {/* Host Private PIN */}
            <div data-tour="battle-host" className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-pink-500/15 text-pink-600">
                  <Swords className="h-5 w-5" />
                </div>
                <h2 className="text-base font-extrabold">Host Private 1v1 Duel</h2>
                <p className="text-slate-500 leading-relaxed">
                  Generate a cross-platform PIN works on both Android/iOS Mobile App and Web Browser.
                </p>
              </div>
              <button
                type="button"
                onClick={handleHost}
                className="w-full rounded-xl bg-pink-600 hover:bg-pink-500 py-2.5 font-bold text-white cursor-pointer"
              >
                Generate Battle PIN
              </button>
            </div>

            {/* Join by PIN */}
            <form
              onSubmit={handleJoin}
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <h2 className="text-base font-extrabold">Join Duel by PIN</h2>
                <p className="text-slate-500">Enter a friend&apos;s `SPK-XXXX` battle code.</p>
                <input
                  value={joinPin}
                  onChange={(e) => setJoinPin(e.target.value.toUpperCase())}
                  placeholder="e.g. SPK-4921"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 font-mono text-sm uppercase"
                />
              </div>
              <button
                type="submit"
                disabled={!joinPin.trim()}
                className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                Enter Arena
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5 text-xs">
          {/* Room Header & PIN Share */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              {battleState.roomPin && (
                <>
                  <span className="font-mono text-base font-extrabold text-indigo-600 dark:text-indigo-400">
                    PIN: {battleState.roomPin}
                  </span>
                  <button
                    type="button"
                    onClick={copyInvite}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="h-3 w-3" /> Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => void shareInvite()}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Share2 className="h-3 w-3" /> Share
                  </button>
                </>
              )}
              {(battleState.gameType || battleState.focus) && (
                <span className="rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                  {battleState.gameType === "SPEED_MATH"
                    ? "Speed Math"
                    : battleState.gameType === "TRUE_FALSE"
                      ? "True / False"
                      : "Quick Quiz"}
                  {battleState.focus ? ` · ${battleState.focus}` : ""}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 font-bold text-slate-600 dark:text-slate-300 hover:text-rose-600 cursor-pointer"
            >
              Exit Arena
            </button>
          </div>

          {/* Players Scoreboard */}
          {(battleState.host || battleState.opponent) && (
            <div className="grid grid-cols-3 items-center gap-2 rounded-2xl bg-slate-50 dark:bg-slate-950 p-3.5 border border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                <UserAvatar
                  avatarUrl={battleState.host?.avatarUrl}
                  name={battleState.host?.userName || "Host"}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="font-bold truncate">
                    {battleState.host?.userName || "Host"}
                  </p>
                  <p className="font-mono font-extrabold text-indigo-600 dark:text-indigo-400">
                    {battleState.hostScore ?? 0} pts
                  </p>
                </div>
              </div>
              <div className="text-center font-extrabold text-slate-400">VS</div>
              <div className="flex items-center justify-end gap-2 min-w-0 text-right">
                <div className="min-w-0">
                  <p className="font-bold truncate">
                    {battleState.opponent?.userName || "Waiting..."}
                  </p>
                  <p className="font-mono font-extrabold text-pink-600 dark:text-pink-400">
                    {battleState.opponentScore ?? 0} pts
                  </p>
                </div>
                <UserAvatar
                  avatarUrl={battleState.opponent?.avatarUrl}
                  name={battleState.opponent?.userName || "?"}
                  size="sm"
                />
              </div>
            </div>
          )}

          {lastReaction && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3 py-2 text-center font-bold">
              {lastReaction.sender} reacted {lastReaction.emoji}
            </div>
          )}

          {(battleState.status === "WAITING" ||
            battleState.status === "SEARCHING" ||
            battleState.status === "PREPARING" ||
            battleState.status === "JOINING") && (
            <div className="py-6 text-center space-y-2">
              <Loader2 className="mx-auto h-7 w-7 animate-spin text-indigo-600" />
              <p className="font-bold text-sm">
                {battleState.status === "WAITING"
                  ? "Waiting for opponent to enter your PIN on Web or Mobile App..."
                  : battleState.searchingMessage ||
                    battleState.preparingMessage ||
                    "Connecting to duel arena..."}
              </p>
            </div>
          )}

          {battleState.status === "COUNTDOWN" && (
            <div className="py-8 text-center space-y-2">
              <p className="text-4xl font-extrabold text-pink-600">
                {battleState.countdown ?? 3}
              </p>
              <p className="font-bold text-slate-500">Get ready! Duel starting...</p>
            </div>
          )}

          {battleState.status === "LIVE" && battleState.currentQuestion?.question && (
            <div className="space-y-4">
              <div className="flex items-center justify-between font-bold">
                <span className="text-slate-500">
                  Question {(battleState.currentQuestion.questionIndex ?? 0) + 1} /{" "}
                  {battleState.currentQuestion.totalQuestions ?? 5}
                </span>
                <div className="flex items-center gap-2">
                  {opponentAnswered && (
                    <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      Opponent locked in!
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-mono ${
                      timeLeft <= 5
                        ? "bg-rose-500/15 text-rose-600"
                        : "bg-indigo-500/15 text-indigo-600"
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {timeLeft}s
                  </span>
                </div>
              </div>

              <p className="text-base font-extrabold text-slate-900 dark:text-white">
                {battleState.currentQuestion.question.question}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(battleState.currentQuestion.question.options || []).map(
                  (opt: string, idx: number) => {
                    const isChosen = answeredOpt === idx;
                    const reveal = battleState.roundResult;
                    const isCorrectOpt = reveal && reveal.correctIndex === idx;
                    const isWrongChosen = reveal && isChosen && !isCorrectOpt;
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={answeredOpt !== null || Boolean(reveal)}
                        onClick={() => {
                          setAnsweredOpt(idx);
                          socketRef.current?.emit("battle:submit_answer", {
                            roomPin: battleState.roomPin,
                            questionIndex: battleState.currentQuestion.questionIndex,
                            selectedOption: idx,
                            timeRemaining: timeLeft,
                          });
                        }}
                        className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left font-semibold transition cursor-pointer ${
                          isCorrectOpt
                            ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                            : isWrongChosen
                              ? "border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300"
                              : isChosen
                                ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40"
                                : "border-slate-200 dark:border-slate-700 hover:border-indigo-400"
                        }`}
                      >
                        <span>
                          {String.fromCharCode(65 + idx)}. {opt}
                        </span>
                        {isCorrectOpt && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                        {isWrongChosen && <XCircle className="h-4 w-4 text-rose-600 shrink-0" />}
                      </button>
                    );
                  },
                )}
              </div>

              {battleState.roundResult?.explanation && (
                <p className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-slate-600 dark:text-slate-300">
                  <strong>Explanation:</strong> {battleState.roundResult.explanation}
                </p>
              )}

              {/* Live Reactions Bar */}
              <div className="flex items-center justify-center gap-2 pt-1">
                {BATTLE_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() =>
                      socketRef.current?.emit("battle:reaction", {
                        roomPin: battleState.roomPin,
                        userId: user?.id,
                        emoji: em,
                      })
                    }
                    className="rounded-full border border-slate-200 dark:border-slate-700 px-3 py-1 text-base hover:scale-110 transition cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          )}

          {battleState.status === "DISCONNECTED" && (
            <div className="py-6 text-center space-y-3">
              <WifiOff className="mx-auto h-8 w-8 text-amber-500" />
              <p className="font-extrabold text-sm">Opponent Disconnected</p>
              <p className="text-slate-500">{battleState.disconnectMessage}</p>
              <button
                type="button"
                onClick={handleReset}
                className="rounded-xl bg-indigo-600 px-5 py-2.5 font-bold text-white cursor-pointer"
              >
                Return to 1v1 Lobby
              </button>
            </div>
          )}

          {battleState.status === "COMPLETED" && battleState.result && (
            <div
              className={`rounded-2xl p-6 text-center space-y-3 ${
                battleState.result.isTie
                  ? "bg-indigo-600 text-white"
                  : didIWin
                    ? "bg-gradient-to-br from-emerald-600 to-teal-700 text-white"
                    : "bg-gradient-to-br from-slate-800 to-slate-900 text-white"
              }`}
            >
              <Trophy className="mx-auto h-10 w-10 text-amber-300" />
              <h3 className="text-xl font-extrabold">
                {battleState.result.isTie
                  ? "Stalemate! Draw Match 🤝"
                  : didIWin
                    ? "Victory! You Won the Duel 🏆"
                    : "Defeat — Good Fight! 💪"}
              </h3>
              <p className="text-sm opacity-90">{battleState.result.summary}</p>
              <p className="font-mono font-extrabold text-amber-300">
                {myXpAwarded ? `+${myXpAwarded} Spark XP Credited` : "Match Completed"}
              </p>
              <button
                type="button"
                onClick={handleReset}
                className="rounded-xl bg-white px-5 py-2.5 font-extrabold text-slate-900 cursor-pointer"
              >
                Play Another Duel
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
