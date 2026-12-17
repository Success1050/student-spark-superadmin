"use client";

import React, { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { io, type Socket } from "socket.io-client";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  Copy,
  Crown,
  Loader2,
  Share2,
  Sparkles,
  Trophy,
  UserMinus,
  Users,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { WEB_WS_BASE_URL } from "@/lib/api/web-client";
import { emitEnforcementEvent } from "@/lib/api/enforcement-events";
import { AntiCheatGuard } from "@/components/security/AntiCheatGuard";
import { UserAvatar } from "@/components/ui/Avatars";
import { GROUP_EMOJIS, SPEED_MATH_TOPIC_OPTIONS } from "./solo-utils";

type GroupGameType = "QUIZ" | "SPEED_MATH" | "SCRAMBLE" | "ORDER_IT" | "TRUE_FALSE";

const GROUP_GAME_LIMITS: Record<
  GroupGameType,
  {
    noun: string;
    count: { min: number; max: number; presets: number[]; def: number };
    seconds: { min: number; max: number; presets: number[]; def: number; label: string };
  }
> = {
  QUIZ: {
    noun: "Questions",
    count: { min: 5, max: 20, presets: [5, 10, 15], def: 10 },
    seconds: { min: 8, max: 60, presets: [10, 15, 20, 30], def: 15, label: "Time per question" },
  },
  SPEED_MATH: {
    noun: "Questions",
    count: { min: 5, max: 20, presets: [5, 10, 15], def: 10 },
    seconds: { min: 5, max: 60, presets: [10, 15, 20, 30], def: 15, label: "Time per question" },
  },
  SCRAMBLE: {
    noun: "Words",
    count: { min: 3, max: 10, presets: [5, 8, 10], def: 8 },
    seconds: { min: 20, max: 60, presets: [30, 45, 60], def: 45, label: "Time per word" },
  },
  ORDER_IT: {
    noun: "Puzzles",
    count: { min: 3, max: 8, presets: [3, 5, 8], def: 5 },
    seconds: { min: 20, max: 60, presets: [30, 45, 60], def: 45, label: "Time per puzzle" },
  },
  TRUE_FALSE: {
    noun: "Statements",
    count: { min: 10, max: 30, presets: [10, 15, 20], def: 15 },
    seconds: { min: 4, max: 60, presets: [5, 8, 10], def: 8, label: "Time per statement" },
  },
};

function clampRange(val: number, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(max, Math.max(min, n));
}

interface GroupBattleArenaProps {
  focusTopic: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  selectedNoteId?: string;
  readyNotes?: Array<{ id: string; title: string }>;
  topicSuggestions?: string[];
  groupPolicy?: any;
  canPlayGame: () => boolean;
}

export function GroupBattleArena({
  focusTopic,
  difficulty,
  selectedNoteId,
  readyNotes = [],
  topicSuggestions = ["General knowledge"],
  groupPolicy,
  canPlayGame,
}: GroupBattleArenaProps) {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const accessToken = useWebAuthStore((s) => s.accessToken);

  // Host settings matching mobile groupBattle.tsx
  const [gameType, setGameType] = useState<GroupGameType>("QUIZ");
  const [localDifficulty, setLocalDifficulty] = useState<"EASY" | "MEDIUM" | "HARD">(difficulty);
  const [localNoteId, setLocalNoteId] = useState<string>(selectedNoteId || "");
  const [localFocus, setLocalFocus] = useState<string>(focusTopic || "General knowledge");
  const [scoring, setScoring] = useState<"SPEED" | "ACCURACY">("SPEED");
  const [questionCount, setQuestionCount] = useState(10);
  const [secondsPerQuestion, setSecondsPerQuestion] = useState(15);
  const [hostPlays, setHostPlays] = useState(true);
  const [showExplanations, setShowExplanations] = useState(true);
  const [doubleFinal, setDoubleFinal] = useState(false);
  const [mathTopics, setMathTopics] = useState<string[]>(["ARITHMETIC", "PERCENTAGES", "ALGEBRA"]);

  const handleSelectGameType = (nextType: GroupGameType) => {
    setGameType(nextType);
    const lim = GROUP_GAME_LIMITS[nextType];
    setQuestionCount(lim.count.def);
    setSecondsPerQuestion(lim.seconds.def);
  };

  const [pinInput, setPinInput] = useState("");
  const [preparingMsg, setPreparingMsg] = useState<string | null>(null);
  const [lobby, setLobby] = useState<any>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [questionData, setQuestionData] = useState<any>(null);
  const [roundResult, setRoundResult] = useState<any>(null);
  const [completed, setCompleted] = useState<any>(null);

  const [answeredOpt, setAnsweredOpt] = useState<number | null>(null);
  const [wordGuess, setWordGuess] = useState("");
  const [wordFeedback, setWordFeedback] = useState<string | null>(null);
  const [revealedHints, setRevealedHints] = useState<string[]>([]);
  const [orderItems, setOrderItems] = useState<Array<{ id: string; text: string }>>([]);
  const [orderSubmitted, setOrderSubmitted] = useState(false);
  const [answeredCounter, setAnsweredCounter] = useState<{ answered: number; total: number } | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [reactionToast, setReactionToast] = useState<{ name: string; emoji: string } | null>(null);

  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    return () => {
      socketRef.current?.disconnect();
    };
  }, []);

  // Server-synced countdown timer from questionData.endsAt
  useEffect(() => {
    if (!questionData?.endsAt || roundResult || completed) return;
    const updateClock = () => {
      const rem = Math.max(0, Math.ceil((questionData.endsAt - Date.now()) / 1000));
      setTimeLeft(rem);
    };
    updateClock();
    const id = window.setInterval(updateClock, 250);
    return () => window.clearInterval(id);
  }, [questionData?.endsAt, roundResult, completed]);

  const ensureSocket = (): Socket => {
    if (socketRef.current?.connected) return socketRef.current;
    socketRef.current?.disconnect();

    const socket = io(`${WEB_WS_BASE_URL}/games/group-battle`, {
      auth: { token: accessToken },
      transports: ["websocket", "polling"],
    });

    socket.on("group:preparing", (payload: any) => {
      setPreparingMsg(payload?.message || "Preparing multiplayer arena...");
    });

    socket.on("group:credit_notice", (payload: any) => {
      if (payload?.message) toast.info(payload.message);
    });

    socket.on("group:lobby", (data: any) => {
      setPreparingMsg(null);
      setLobby(data);
      setCompleted(null);
      setCountdown(null);
    });

    socket.on("group:countdown", (payload: any) => {
      setCountdown(payload?.count ?? 3);
      setQuestionData(null);
      setRoundResult(null);
    });

    socket.on("group:question", (q: any) => {
      setCountdown(null);
      setRoundResult(null);
      setQuestionData(q);
      setAnsweredOpt(null);
      setWordGuess("");
      setWordFeedback(null);
      setRevealedHints(Array.isArray(q?.word?.hints) ? q.word.hints : []);
      setOrderSubmitted(false);
      setOrderItems(Array.isArray(q?.order?.items) ? q.order.items : []);
      setAnsweredCounter(
        typeof q?.answered === "number"
          ? { answered: q.answered, total: q.total ?? 1 }
          : null,
      );
    });

    socket.on("group:hint", (payload: any) => {
      if (payload?.hint) {
        setRevealedHints((prev) =>
          prev.includes(payload.hint) ? prev : [...prev, payload.hint],
        );
      }
    });

    socket.on("group:guess_result", (payload: any) => {
      if (payload && !payload.correct) {
        setWordFeedback(
          payload.guessesLeft > 0
            ? `Not quite! ${payload.guessesLeft} guess${payload.guessesLeft === 1 ? "" : "es"} left`
            : "Out of guesses for this round.",
        );
      }
    });

    socket.on("group:answer_ack", (payload: any) => {
      if (payload?.correct === true) {
        setWordFeedback("Correct! Locked in.");
        setOrderSubmitted(true);
      }
    });

    socket.on("group:answered_count", (payload: any) => {
      setAnsweredCounter({
        answered: payload?.answered ?? 0,
        total: payload?.total ?? 0,
      });
    });

    socket.on("group:round_result", (res: any) => {
      setRoundResult(res);
      if (res?.leaderboard) {
        setLobby((prev: any) =>
          prev ? { ...prev, players: res.leaderboard } : prev,
        );
      }
    });

    socket.on("group:completed", (summary: any) => {
      setCompleted(summary);
      setQuestionData(null);
      setRoundResult(null);
      setCountdown(null);
      void import("canvas-confetti").then(({ default: confetti }) => confetti({ particleCount: 75, spread: 65 }));
      void queryClient.invalidateQueries({ queryKey: ["web", "arcade"] });
      void queryClient.invalidateQueries({ queryKey: ["web", "games"] });
    });

    socket.on("group:reaction", (payload: any) => {
      setReactionToast({
        name: payload?.name || "Player",
        emoji: payload?.emoji || "🔥",
      });
      window.setTimeout(() => setReactionToast(null), 2200);
    });

    socket.on("group:kicked", (payload: any) => {
      toast.error(payload?.message || "Removed from group battle.");
      setLobby(null);
      setQuestionData(null);
      setCompleted(null);
    });

    socket.on("group:closed", (payload: any) => {
      toast.info(payload?.message || "Group battle ended.");
      setLobby(null);
      setQuestionData(null);
      setCompleted(null);
    });

    socket.on("group:left", () => {
      setLobby(null);
      setQuestionData(null);
      setCompleted(null);
    });

    socket.on("group:error", (err: any) => {
      setPreparingMsg(null);
      const code = String(err?.code || "").toUpperCase();
      if (
        code === "SUBSCRIPTION_REQUIRED" ||
        code === "DAILY_LIMIT" ||
        code === "DAILY_PLAY_LIMIT" ||
        code === "DISABLED"
      ) {
        emitEnforcementEvent({
          kind: "CREDIT_PROMPT",
          code: code === "DISABLED" ? "GAME_DISABLED" : "GAME_LOCKED",
          title: code === "DISABLED" ? "Group Battle Disabled" : "Group Battle Limit Reached",
          message: err?.message || "Upgrade your plan or use Spark Credits to join/host Group Battles.",
          action: "group_host",
          canBuyCredits: code !== "DISABLED",
        });
        return;
      }
      toast.error(err?.message || "Group battle error");
    });

    socketRef.current = socket;
    return socket;
  };

  const handleHostGroup = () => {
    if (!canPlayGame()) return;
    if (groupPolicy?.enabled === false) {
      toast.error("Group Battles are currently disabled by platform admin.");
      return;
    }
    const lim = GROUP_GAME_LIMITS[gameType];
    const clampedCount = clampRange(questionCount, lim.count.min, lim.count.max, lim.count.def);
    const clampedSec = clampRange(secondsPerQuestion, lim.seconds.min, lim.seconds.max, lim.seconds.def);
    const cleanFocus = localFocus.trim().slice(0, 80);

    const sock = ensureSocket();
    const payload = {
      gameType,
      noteId: localNoteId || undefined,
      focus: gameType !== "SPEED_MATH" && !localNoteId && cleanFocus ? cleanFocus : null,
      difficulty: localDifficulty,
      mathTopics: gameType === "SPEED_MATH" ? mathTopics : undefined,
      questionCount: clampedCount,
      secondsPerQuestion: clampedSec,
      scoring,
      hostPlays,
      showExplanations,
      doubleFinal,
    };
    if (sock.connected) sock.emit("group:host", payload);
    else sock.once("connect", () => sock.emit("group:host", payload));
  };

  const handleJoinGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim() || !canPlayGame()) return;
    const sock = ensureSocket();
    const payload = { pin: pinInput.trim().toUpperCase() };
    if (sock.connected) sock.emit("group:join", payload);
    else sock.once("connect", () => sock.emit("group:join", payload));
  };

  const resetAll = () => {
    if (lobby?.pin) socketRef.current?.emit("group:leave", { pin: lobby.pin });
    setLobby(null);
    setQuestionData(null);
    setRoundResult(null);
    setCompleted(null);
    setCountdown(null);
  };

  const isHost = lobby?.hostUserId === user?.id;
  const competitorCount = Number(
    lobby?.playerCount ??
    (lobby?.players || []).filter((p: any) => !p.isSpectator).length,
  );
  const minPlayers = Number(lobby?.minPlayers ?? 2);
  const canStart = isHost && competitorCount >= minPlayers;

  const myPlayerRow = (completed?.leaderboard || lobby?.players || []).find(
    (p: any) => p.userId === user?.id,
  );

  return (
    <div className="space-y-4">
      <AntiCheatGuard
        active={Boolean(questionData && !completed && !roundResult)}
        label="Live Group Battle"
        maxViolations={3}
      />

      {!lobby ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          {/* Host Group Card (matches mobile groupBattle.tsx) */}
          <div className="lg:col-span-7 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Trophy className="h-6 w-6 text-indigo-500" />
                <div>
                  <h2 className="text-base font-extrabold">Host Multiplayer Group Battle</h2>
                  <p className="text-slate-500">
                    {localNoteId
                      ? "From Selected Note"
                      : localFocus.trim()
                        ? `Topic: ${localFocus.trim()}`
                        : "Your Own Courses"}{" "}
                    · {localDifficulty}
                  </p>
                </div>
              </div>
              {groupPolicy && (
                <span className="rounded-full bg-indigo-500/10 px-2.5 py-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                  Max {groupPolicy.maxPlayers || 15} players
                </span>
              )}
            </div>

            <div className="space-y-2">
              <label className="font-bold text-slate-600 dark:text-slate-300">Game Format</label>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "QUIZ", label: "Quick Quiz" },
                    { id: "SPEED_MATH", label: "Speed Math" },
                    { id: "SCRAMBLE", label: "Word Scramble" },
                    { id: "ORDER_IT", label: "Order It" },
                    { id: "TRUE_FALSE", label: "True or False" },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => handleSelectGameType(g.id)}
                    className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer ${gameType === g.id
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 dark:border-slate-700"
                      }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Difficulty + Source + Topic / Area of Concentration */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="font-bold text-slate-600 dark:text-slate-300 block">
                  Difficulty
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["EASY", "MEDIUM", "HARD"] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setLocalDifficulty(d)}
                      className={`rounded-xl py-2 font-bold cursor-pointer ${localDifficulty === d
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-200 dark:border-slate-700"
                        }`}
                    >
                      {d.charAt(0) + d.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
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
            </div>

            {!localNoteId && gameType !== "SPEED_MATH" && (
              <div className="space-y-2">
                <div>
                  <label className="font-bold text-slate-600 dark:text-slate-300 block">
                    Topic / Area of Concentration
                  </label>
                  <p className="text-[11px] text-slate-400">
                    Leave empty to use your own courses.
                  </p>
                </div>
                <input
                  value={localFocus}
                  maxLength={80}
                  onChange={(e) => setLocalFocus(e.target.value)}
                  placeholder="e.g. General knowledge, Organic chemistry, WAEC English"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
                {topicSuggestions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {topicSuggestions.map((sug) => {
                      const selected =
                        localFocus.trim().toLowerCase() === sug.trim().toLowerCase();
                      return (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => setLocalFocus(selected ? "" : sug)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${selected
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
              </div>
            )}

            {gameType === "SPEED_MATH" && (
              <div className="space-y-1.5">
                <label className="font-bold text-slate-600 dark:text-slate-300">Maths Topics</label>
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
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${active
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

            {/* Dynamic Presets + Custom Inputs matching mobile GROUP_LIMITS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="font-bold text-slate-500 block">
                  {GROUP_GAME_LIMITS[gameType].noun} ({GROUP_GAME_LIMITS[gameType].count.min}–{GROUP_GAME_LIMITS[gameType].count.max})
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {GROUP_GAME_LIMITS[gameType].count.presets.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setQuestionCount(n)}
                      className={`rounded-xl border px-3 py-1.5 font-bold cursor-pointer ${questionCount === n
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-200 dark:border-slate-700"
                        }`}
                    >
                      {n}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={GROUP_GAME_LIMITS[gameType].count.min}
                    max={GROUP_GAME_LIMITS[gameType].count.max}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-16 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-center font-bold"
                    title="Custom count"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-500 block">
                  {GROUP_GAME_LIMITS[gameType].seconds.label} ({GROUP_GAME_LIMITS[gameType].seconds.min}–{GROUP_GAME_LIMITS[gameType].seconds.max}s)
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {GROUP_GAME_LIMITS[gameType].seconds.presets.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSecondsPerQuestion(s)}
                      className={`rounded-xl border px-3 py-1.5 font-bold cursor-pointer ${secondsPerQuestion === s
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-200 dark:border-slate-700"
                        }`}
                    >
                      {s}s
                    </button>
                  ))}
                  <input
                    type="number"
                    min={GROUP_GAME_LIMITS[gameType].seconds.min}
                    max={GROUP_GAME_LIMITS[gameType].seconds.max}
                    value={secondsPerQuestion}
                    onChange={(e) => setSecondsPerQuestion(Math.max(1, Number(e.target.value) || 1))}
                    className="w-16 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-center font-bold"
                    title="Custom seconds"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-500 block mb-1">Scoring</label>
                <select
                  value={scoring}
                  onChange={(e) => setScoring(e.target.value as "SPEED" | "ACCURACY")}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 font-bold"
                >
                  <option value="SPEED">Speed bonus</option>
                  <option value="ACCURACY">Accuracy only</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-500 block mb-1">Your Role</label>
                <select
                  value={hostPlays ? "PLAY" : "HOST_ONLY"}
                  onChange={(e) => setHostPlays(e.target.value === "PLAY")}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 font-bold"
                >
                  <option value="PLAY">Play along</option>
                  <option value="HOST_ONLY">Just host (Quizmaster)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={showExplanations}
                  onChange={(e) => setShowExplanations(e.target.checked)}
                />
                Show Answer Explanations
              </label>
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={doubleFinal}
                  onChange={(e) => setDoubleFinal(e.target.checked)}
                />
                2× Final Question Points
              </label>
            </div>

            <button
              type="button"
              disabled={Boolean(preparingMsg)}
              onClick={handleHostGroup}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-5 py-2.5 font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              {preparingMsg ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}
              {preparingMsg || "Create Group Lobby"}
            </button>
          </div>

          {/* Join by PIN */}
          <form
            onSubmit={handleJoinGroup}
            className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 self-start shadow-xs"
          >
            <h2 className="text-base font-extrabold">Join Group Battle by PIN</h2>
            <p className="text-slate-500">
              Enter a lobby PIN hosted on either Web or Mobile App to play live together!
            </p>
            <input
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.toUpperCase())}
              placeholder="Enter Group PIN (e.g. GRP-1234)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-3 font-mono text-sm uppercase"
            />
            <button
              type="submit"
              disabled={!pinInput.trim()}
              className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              Join Lobby
            </button>
          </form>
        </div>
      ) : completed ? (
        <div className="mx-auto max-w-2xl rounded-3xl bg-gradient-to-br from-indigo-700 to-purple-800 p-7 text-center text-white space-y-5 shadow-xl">
          <Trophy className="mx-auto h-11 w-11 text-amber-300" />
          <div>
            <h2 className="text-2xl font-extrabold">Group Battle Podium</h2>
            {myPlayerRow && (
              <p className="mt-1 text-sm text-indigo-100">
                You placed #{myPlayerRow.rank} with {myPlayerRow.score} pts
                {myPlayerRow.bestStreak >= 2 ? ` · 🔥 ${myPlayerRow.bestStreak} best streak` : ""}
                {myPlayerRow.xpAwarded ? ` · +${myPlayerRow.xpAwarded} Spark XP` : ""}
              </p>
            )}
          </div>
          <div className="space-y-2 text-xs text-left">
            {(completed.leaderboard || []).map((p: any, idx: number) => (
              <div
                key={p.userId || idx}
                className={`flex items-center justify-between rounded-2xl px-4 py-3 font-bold ${p.userId === user?.id ? "bg-white/25 ring-1 ring-amber-300" : "bg-white/15"
                  }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-base">
                    {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${p.rank}`}
                  </span>
                  <UserAvatar avatarUrl={p.avatarUrl} name={p.name} size="xs" />
                  <span className="flex flex-col leading-tight">
                    <span>
                      {p.name}
                      {p.userId === user?.id ? " (You)" : ""}
                    </span>
                    {(p.bestStreak >= 2 || typeof p.correctCount === "number") && (
                      <span className="text-[10px] font-semibold opacity-80">
                        {p.bestStreak >= 2 ? `🔥 ${p.bestStreak} best streak · ` : ""}
                        {typeof p.correctCount === "number" ? `${p.correctCount} correct` : ""}
                      </span>
                    )}
                  </span>
                </div>
                <div className="text-right">
                  <span>{p.score} pts</span>
                  {p.xpAwarded > 0 && (
                    <span className="ml-2 text-amber-300">+{p.xpAwarded} XP</span>
                  )}
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={resetAll}
            className="rounded-xl bg-white px-5 py-2.5 text-xs font-extrabold text-indigo-700 cursor-pointer"
          >
            Back to Group Hub
          </button>
        </div>
      ) : countdown !== null ? (
        <div className="mx-auto max-w-md rounded-3xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <p className="text-5xl font-extrabold text-indigo-600">{countdown}</p>
          <p className="text-xs font-bold text-slate-500">Group Battle Starting...</p>
        </div>
      ) : questionData ? (
        <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-xs shadow-sm">
          {/* HUD */}
          <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-indigo-500/15 px-2.5 py-1 font-mono text-indigo-600 dark:text-indigo-300">
                {lobby.pin}
              </span>
              <span className="text-slate-500">
                Round {(questionData.questionIndex ?? 0) + 1} / {questionData.totalQuestions ?? "?"}
              </span>
              {questionData.doublePoints && (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                  2× FINAL
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {answeredCounter && (
                <span className="text-slate-500">
                  {answeredCounter.answered}/{answeredCounter.total} answered
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-mono ${timeLeft <= 5
                  ? "bg-rose-500/15 text-rose-600"
                  : "bg-indigo-500/15 text-indigo-600"
                  }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {timeLeft}s
              </span>
            </div>
          </div>

          {reactionToast && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 px-3 py-1.5 text-center font-bold">
              {reactionToast.name} {reactionToast.emoji}
            </div>
          )}

          {/* Question Stem */}
          <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
            {questionData.question?.question || questionData.order?.title || questionData.word?.clue}
          </p>

          {/* Quizmaster notice */}
          {!hostPlays && isHost && (
            <div className="rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 px-3 py-2 font-bold text-purple-700 dark:text-purple-300">
              Quizmaster Mode: Players are answering live.
            </div>
          )}

          {/* Game Type Body */}
          {(questionData.gameType === "QUIZ" ||
            questionData.gameType === "SPEED_MATH" ||
            questionData.gameType === "TRUE_FALSE") && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(questionData.question?.options || []).map((opt: string, idx: number) => {
                  const isSelected = answeredOpt === idx;
                  const isCorrect = roundResult && roundResult.correctIndex === idx;
                  const voteCount = roundResult?.optionCounts?.[idx];
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={answeredOpt !== null || Boolean(roundResult) || (!hostPlays && isHost)}
                      onClick={() => {
                        setAnsweredOpt(idx);
                        socketRef.current?.emit("group:answer", {
                          questionIndex: questionData.questionIndex,
                          selectedOption: idx,
                        });
                      }}
                      className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left font-semibold transition cursor-pointer ${isCorrect
                        ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                        : isSelected
                          ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 font-bold"
                          : "border-slate-200 dark:border-slate-800 hover:border-indigo-400"
                        }`}
                    >
                      <span>{opt}</span>
                      {typeof voteCount === "number" && (
                        <span className="rounded-full bg-black/10 dark:bg-white/10 px-2 py-0.5 text-[10px] font-mono">
                          {voteCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

          {questionData.gameType === "SCRAMBLE" && questionData.word && (
            <div className="space-y-3 text-center">
              <div className="flex flex-wrap justify-center gap-1.5">
                {(questionData.word.letters || []).map((ch: string, i: number) => (
                  <button
                    key={`${ch}-${i}`}
                    type="button"
                    disabled={Boolean(roundResult) || (!hostPlays && isHost)}
                    onClick={() => setWordGuess((prev) => `${prev}${ch}`)}
                    className="h-10 w-10 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 font-mono text-base font-extrabold text-indigo-700 dark:text-indigo-200 cursor-pointer"
                  >
                    {ch}
                  </button>
                ))}
              </div>
              {revealedHints.length > 0 && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 p-2.5 text-[11px] text-amber-800 dark:text-amber-200">
                  <strong>Hints:</strong> {revealedHints.join(" · ")}
                </div>
              )}
              <div className="flex gap-2 max-w-sm mx-auto">
                <input
                  value={wordGuess}
                  onChange={(e) => setWordGuess(e.target.value.toUpperCase())}
                  placeholder="Type answer..."
                  disabled={Boolean(roundResult) || (!hostPlays && isHost)}
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-center font-mono font-bold uppercase"
                />
                <button
                  type="button"
                  disabled={!wordGuess.trim() || Boolean(roundResult) || (!hostPlays && isHost)}
                  onClick={() => {
                    socketRef.current?.emit("group:answer", {
                      questionIndex: questionData.questionIndex,
                      text: wordGuess.trim(),
                    });
                  }}
                  className="rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white cursor-pointer"
                >
                  Guess
                </button>
              </div>
              {wordFeedback && (
                <p className="font-bold text-indigo-600 dark:text-indigo-300">{wordFeedback}</p>
              )}
            </div>
          )}

          {questionData.gameType === "ORDER_IT" && (
            <div className="space-y-3">
              <div className="space-y-2">
                {orderItems.map((it, idx) => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 font-semibold"
                  >
                    <span>
                      {idx + 1}. {it.text}
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        disabled={orderSubmitted || Boolean(roundResult)}
                        onClick={() => {
                          if (idx === 0) return;
                          const copy = [...orderItems];
                          [copy[idx], copy[idx - 1]] = [copy[idx - 1], copy[idx]];
                          setOrderItems(copy);
                        }}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 p-1 cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={orderSubmitted || Boolean(roundResult)}
                        onClick={() => {
                          if (idx === orderItems.length - 1) return;
                          const copy = [...orderItems];
                          [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
                          setOrderItems(copy);
                        }}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 p-1 cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                disabled={orderSubmitted || Boolean(roundResult) || (!hostPlays && isHost)}
                onClick={() => {
                  setOrderSubmitted(true);
                  socketRef.current?.emit("group:answer", {
                    questionIndex: questionData.questionIndex,
                    order: orderItems.map((i) => i.id),
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                <Check className="h-4 w-4" />
                {orderSubmitted ? "Sequence Submitted" : "Lock In Sequence"}
              </button>
            </div>
          )}

          {/* Round Result Reveal */}
          {roundResult && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-2">
              {roundResult.answerText && (
                <p className="font-extrabold text-emerald-700 dark:text-emerald-300">
                  Correct Word: {roundResult.answerText}
                </p>
              )}
              {Array.isArray(roundResult.answerOrder) && (
                <p className="font-bold text-emerald-700 dark:text-emerald-300">
                  Correct Order: {roundResult.answerOrder.join(" → ")}
                </p>
              )}
              {roundResult.explanation && (
                <p className="text-slate-700 dark:text-slate-300">{roundResult.explanation}</p>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                {(roundResult.leaderboard || []).slice(0, 5).map((r: any) => (
                  <span
                    key={r.userId}
                    className="rounded-lg bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-bold"
                  >
                    #{r.rank} {r.name}: {r.score} {r.roundPoints > 0 ? `(+${r.roundPoints})` : ""}
                    {r.streak >= 2 ? <span className="ml-1 text-orange-500">🔥{r.streak}</span> : null}
                  </span>
                ))}
              </div>
              {(() => {
                const me = (roundResult.leaderboard || []).find((r: { userId: string }) => r.userId === user?.id);
                if (!me) return null;
                return (
                  <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    You: rank #{me.rank} · {me.score} pts
                    {me.streak >= 2 ? <span className="text-orange-500"> · 🔥 {me.streak} streak</span> : null}
                  </p>
                );
              })()}
            </div>
          )}

          {/* Emoji Reactions */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
            {GROUP_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => socketRef.current?.emit("group:reaction", { emoji: em })}
                className="rounded-full border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-sm hover:scale-110 transition cursor-pointer"
              >
                {em}
              </button>
            ))}
          </div>
        </div>
      ) : (
        /* Pre-Game Lobby */
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-xs shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-slate-500">Group Battle Lobby PIN</p>
              <div className="flex items-center gap-2 mt-0.5">
                <p className="font-mono text-2xl font-extrabold text-indigo-600">{lobby.pin}</p>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(lobby.pin);
                    toast.success(`Group PIN copied: ${lobby.pin}`);
                  }}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="h-3 w-3" /> Copy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (navigator.share) {
                      void navigator.share({
                        title: "Join my StudentSpark Group Battle!",
                        text: `Join live quiz room ${lobby.pin} on StudentSpark!`,
                      }).catch(() => undefined);
                    } else {
                      void navigator.clipboard.writeText(lobby.pin);
                      toast.success("Lobby PIN copied!");
                    }
                  }}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Share2 className="h-3 w-3" /> Invite
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                {lobby.settings?.gameType || "QUIZ"} · {lobby.settings?.questionCount || 8} rounds ·{" "}
                {lobby.settings?.secondsPerQuestion || 20}s/round ·{" "}
                {competitorCount}/{lobby.maxPlayers || 15} players
              </p>
            </div>
            <div className="flex gap-2">
              {isHost && (
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={() => socketRef.current?.emit("group:start", { pin: lobby.pin })}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 font-bold text-white disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  {canStart
                    ? "Start Battle"
                    : `Need ${minPlayers} Players (${competitorCount}/${minPlayers})`}
                </button>
              )}
              <button
                type="button"
                onClick={resetAll}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
              >
                Leave
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(lobby.players || []).map((p: any) => (
              <div
                key={p.userId}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 px-3 py-2.5 font-semibold"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <UserAvatar avatarUrl={p.avatarUrl} name={p.name} size="xs" />
                  <span className="truncate">
                    {p.name} {p.isHost && <Crown className="inline h-3.5 w-3.5 text-amber-500" />}
                    {p.isSpectator ? " (Quizmaster)" : ""}
                  </span>
                </div>
                {isHost && p.userId !== user?.id && (
                  <button
                    type="button"
                    title="Remove player"
                    onClick={() => socketRef.current?.emit("group:kick", { userId: p.userId })}
                    className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
