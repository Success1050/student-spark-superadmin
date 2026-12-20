"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  Award,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Flame,
  Gamepad2,
  Grid,
  HelpCircle,
  Lightbulb,
  Lock,
  Settings2,
  SkipForward,
  Sparkles,
  Trophy,
  XCircle,
  Zap,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { arcadeApi, gameHintsApi } from "@/lib/api/student-social-campus.api";
import { studentNotesApi } from "@/lib/api/student-core.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { useGameAccess, useModuleGate } from "@/hooks/useEntitlements";
import { UserAvatar } from "@/components/ui/Avatars";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { OneVOneBattleArena } from "@/components/arcade/OneVOneBattleArena";
import { GroupBattleArena } from "@/components/arcade/GroupBattleArena";
import {
  SPEED_MATH_TOPIC_OPTIONS,
  scrambleWordLetters,
  shuffleOrderItems,
} from "@/components/arcade/solo-utils";

type SoloMode =
  | "QUIZ"
  | "SPEED_MATH"
  | "MEMORY_MATCH"
  | "CONCEPT_SCRAMBLE"
  | "ORDER_IT"
  | "TRUE_FALSE";

const GAME_CARDS: Array<{
  mode: SoloMode;
  title: string;
  desc: string;
  accent: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    mode: "QUIZ",
    title: "Quick Quiz",
    desc: "Timed 4-option rapid knowledge challenge",
    accent: "from-indigo-600 to-violet-600",
    icon: HelpCircle,
  },
  {
    mode: "SPEED_MATH",
    title: "Speed Math",
    desc: "Combo-based mental math & formula sprint",
    accent: "from-cyan-500 to-blue-600",
    icon: Zap,
  },
  {
    mode: "MEMORY_MATCH",
    title: "Memory Match",
    desc: "Pair academic concepts & definitions",
    accent: "from-emerald-500 to-teal-600",
    icon: Grid,
  },
  {
    mode: "CONCEPT_SCRAMBLE",
    title: "Concept Scramble",
    desc: "Unscramble letters with interactive hints",
    accent: "from-amber-500 to-orange-600",
    icon: Sparkles,
  },
  {
    mode: "ORDER_IT",
    title: "Order It",
    desc: "Sequence historical & scientific steps",
    accent: "from-violet-600 to-purple-600",
    icon: ArrowUp,
  },
  {
    mode: "TRUE_FALSE",
    title: "True / False Blitz",
    desc: "Rapid-fire fact checking with streak bonus",
    accent: "from-pink-500 to-rose-600",
    icon: Flame,
  },
];

function GamesArcadeContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const accessToken = useWebAuthStore((s) => s.accessToken);
  const deepLinkedRef = useRef<string>("");

  const [tab, setTab] = useState<
    "ARCADE" | "BATTLE" | "GROUP" | "STATS" | "LADDER" | "LEADERBOARD"
  >("ARCADE");
  const [difficulty, setDifficulty] = useState<"EASY" | "MEDIUM" | "HARD">("MEDIUM");
  const [focusTopic, setFocusTopic] = useState("General knowledge");
  const [selectedNoteId, setSelectedNoteId] = useState<string>("");

  // Customizable solo launch config modal
  const [configMode, setConfigMode] = useState<SoloMode | null>(null);
  const [quizCount, setQuizCount] = useState(10);
  const [quizSecPerQ, setQuizSecPerQ] = useState(20);
  const [mathCount, setMathCount] = useState(20);
  const [mathDuration, setMathDuration] = useState(60);
  const [mathTopics, setMathTopics] = useState<string[]>([
    "ARITHMETIC",
    "PERCENTAGES",
    "FRACTIONS",
    "ALGEBRA",
  ]);
  const [pairCount, setPairCount] = useState(6);
  const [memoryDuration, setMemoryDuration] = useState(90);
  const [scrambleRounds, setScrambleRounds] = useState(5);
  const [scrambleSecPerRound, setScrambleSecPerRound] = useState(45);
  const [orderRounds, setOrderRounds] = useState(5);
  const [orderSecPerRound, setOrderSecPerRound] = useState(45);
  const [tfCount, setTfCount] = useState(15);
  const [tfDuration, setTfDuration] = useState(60);

  const [launchingMode, setLaunchingMode] = useState<SoloMode | null>(null);

  // Active Solo Game Runner State
  const [activeGame, setActiveGame] = useState<any>(null);
  const [gameMode, setGameMode] = useState<SoloMode | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [points, setPoints] = useState(0);
  const [correctHits, setCorrectHits] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(60);
  const [totalRoundSeconds, setTotalRoundSeconds] = useState<number>(60);
  const [startedAt, setStartedAt] = useState(0);
  const [submitResult, setSubmitResult] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);

  // Per-mode interactive states
  const [quizFeedback, setQuizFeedback] = useState<{
    chosenIdx: number;
    correctIndex: number;
    explanation?: string;
  } | null>(null);

  const [flippedCardIds, setFlippedCardIds] = useState<string[]>([]);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [memoryMoves, setMemoryMoves] = useState(0);
  const [lastRevealedCard, setLastRevealedCard] = useState<any>(null);

  const [scrambleInput, setScrambleInput] = useState("");
  const [shuffledTiles, setShuffledTiles] = useState<string[]>([]);
  const [freeHintsLeft, setFreeHintsLeft] = useState(3);
  const [revealedLettersCount, setRevealedLettersCount] = useState(0);
  const [hintBanner, setHintBanner] = useState<string | null>(null);

  const [orderList, setOrderList] = useState<string[]>([]);
  const [orderFeedback, setOrderFeedback] = useState<{
    isPerfect: boolean;
    positionsCorrect: number;
    correctItems: string[];
    explanation?: string;
  } | null>(null);
  const [orderPositionsCorrectTotal, setOrderPositionsCorrectTotal] = useState(0);
  const [orderPositionsTotal, setOrderPositionsTotal] = useState(0);

  const [tfMissedReviews, setTfMissedReviews] = useState<
    Array<{ statement: string; isTrue: boolean; explanation?: string }>
  >([]);

  const { guardModule } = useModuleGate();
  const { accessByKey, groupPolicy, guardGamePlay, refetchAccess } = useGameAccess();

  const { data: overview } = useQuery({
    queryKey: ["web", "arcade", "overview"],
    queryFn: () => arcadeApi.overview(),
  });

  const { data: studyProfile } = useQuery({
    queryKey: ["web", "arcade", "study-profile"],
    queryFn: () => arcadeApi.studyProfile(),
  });

  const { data: userNotes = [] } = useQuery({
    queryKey: ["web", "notes", user?.id],
    queryFn: () => studentNotesApi.list(user!.id),
    enabled: Boolean(user?.id),
  });

  const { data: hintWallet, refetch: refetchHintWallet } = useQuery({
    queryKey: ["web", "games", "hints-wallet"],
    queryFn: () => gameHintsApi.wallet(),
    enabled: Boolean(user?.id),
  });

  const { data: statsRes } = useQuery({
    queryKey: ["web", "arcade", "stats"],
    queryFn: () => arcadeApi.stats(),
    enabled: tab === "STATS",
  });

  const { data: ladderRes } = useQuery({
    queryKey: ["web", "arcade", "ladder"],
    queryFn: () => arcadeApi.ladder(),
    enabled: tab === "LADDER",
  });

  const { data: leaderboardRes } = useQuery({
    queryKey: ["web", "arcade", "leaderboard"],
    queryFn: () => arcadeApi.leaderboard(),
    enabled: tab === "LEADERBOARD",
  });

  const readyNotes = useMemo(
    () => (Array.isArray(userNotes) ? userNotes.filter((n: any) => n.status === "READY") : []),
    [userNotes],
  );

  const topicSuggestions = useMemo(() => {
    const raw = Array.isArray(studyProfile?.suggestions)
      ? studyProfile.suggestions.filter((s: unknown) => typeof s === "string" && s.trim())
      : [];
    const unique: string[] = ["General knowledge"];
    for (const s of raw) {
      const trimmed = String(s).trim();
      if (!unique.some((u) => u.toLowerCase() === trimmed.toLowerCase())) {
        unique.push(trimmed);
      }
    }
    return unique.slice(0, 10);
  }, [studyProfile?.suggestions]);

  // Per-question vs whole-game countdown timer
  useEffect(() => {
    if (!activeGame || submitResult || quizFeedback || orderFeedback) return;
    if (secondsLeft <= 0) {
      if (gameMode === "QUIZ") {
        const list = activeGame.questions || [];
        const q = list[stepIdx];
        if (q) {
          setAnsweredCount((c) => c + 1);
          setStreak(0);
          setQuizFeedback({
            chosenIdx: -1,
            correctIndex: q.correctIndex,
            explanation: q.explanation || "Time expired!",
          });
          window.setTimeout(() => {
            setQuizFeedback(null);
            if (stepIdx + 1 < list.length) {
              setStepIdx((s) => s + 1);
              setSecondsLeft(activeGame.secondsPerQuestion || quizSecPerQ);
            } else {
              void finishSoloGame(correctHits, answeredCount + 1, points);
            }
          }, 1400);
          return;
        }
      } else if (gameMode === "CONCEPT_SCRAMBLE") {
        const rounds = activeGame.rounds || [];
        if (stepIdx + 1 < rounds.length) {
          toast.info(`Time's up! Word was ${rounds[stepIdx]?.word}`);
          const nextIdx = stepIdx + 1;
          setStepIdx(nextIdx);
          setAnsweredCount((c) => c + 1);
          setStreak(0);
          setScrambleInput("");
          setRevealedLettersCount(0);
          setHintBanner(null);
          setShuffledTiles(scrambleWordLetters(rounds[nextIdx]?.word || ""));
          setSecondsLeft(activeGame.roundTimeSeconds || scrambleSecPerRound);
          return;
        }
      } else if (gameMode === "ORDER_IT") {
        const rounds = activeGame.rounds || [];
        if (stepIdx + 1 < rounds.length) {
          toast.info("Round time expired!");
          const nextIdx = stepIdx + 1;
          const nextItems = rounds[nextIdx]?.items || [];
          setStepIdx(nextIdx);
          setAnsweredCount((c) => c + 1);
          setStreak(0);
          setOrderPositionsTotal((t) => t + (rounds[stepIdx]?.items?.length || 0));
          setOrderList(shuffleOrderItems(nextItems));
          setSecondsLeft(activeGame.secondsPerRound || orderSecPerRound);
          return;
        }
      }
      void finishSoloGame(correctHits, Math.max(1, answeredCount), points);
      return;
    }
    const id = window.setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGame, secondsLeft, submitResult, quizFeedback, orderFeedback]);

  useEffect(() => {
    const paramTab = searchParams.get("tab");
    const paramGame = searchParams.get("game") as SoloMode | null;
    const paramMode = searchParams.get("mode");
    const paramPin = searchParams.get("pin");
    const signature = `${paramTab || ""}:${paramGame || ""}:${paramMode || ""}:${paramPin || ""}`;
    if (!signature.replace(/:/g, "") || deepLinkedRef.current === signature) return;
    if (!accessToken || !user?.id) return;

    deepLinkedRef.current = signature;
    if (paramTab === "BATTLE") {
      setTab("BATTLE");
      return;
    }
    if (paramTab === "GROUP") {
      setTab("GROUP");
      return;
    }
    if (
      paramGame &&
      (["QUIZ", "SPEED_MATH", "MEMORY_MATCH", "CONCEPT_SCRAMBLE", "ORDER_IT", "TRUE_FALSE"] as string[]).includes(
        paramGame,
      )
    ) {
      setTab("ARCADE");
      void launchSoloGame(paramGame);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, accessToken, user?.id]);

  const launchSoloGame = async (mode: SoloMode) => {
    if (!guardModule("GAMES_ARCADE", "Games Arcade")) return;
    if (!guardGamePlay(mode)) return;
    setLaunchingMode(mode);
    setConfigMode(null);
    setSubmitResult(null);
    setQuizFeedback(null);
    setOrderFeedback(null);
    try {
      const cleanFocus = focusTopic.trim().slice(0, 80);
      const payload: any = {
        mode,
        difficulty,
        noteId: selectedNoteId || undefined,
        focus: selectedNoteId || !cleanFocus ? undefined : cleanFocus,
      };
      if (mode === "QUIZ") {
        payload.questionCount = Math.min(20, Math.max(5, Math.round(quizCount) || 10));
        payload.timeLimitSeconds = Math.min(60, Math.max(8, Math.round(quizSecPerQ) || 20));
      } else if (mode === "SPEED_MATH") {
        payload.questionCount = Math.min(40, Math.max(10, Math.round(mathCount) || 20));
        payload.timeLimitSeconds = Math.min(300, Math.max(30, Math.round(mathDuration) || 60));
        payload.topics = selectedNoteId ? [...mathTopics, "NOTE"] : mathTopics;
      } else if (mode === "MEMORY_MATCH") {
        payload.pairCount = Math.min(8, Math.max(4, Math.round(pairCount) || 6));
        payload.timeLimitSeconds = Math.min(300, Math.max(45, Math.round(memoryDuration) || 90));
      } else if (mode === "CONCEPT_SCRAMBLE") {
        payload.rounds = Math.min(10, Math.max(3, Math.round(scrambleRounds) || 5));
        payload.timeLimitSeconds = Math.min(60, Math.max(20, Math.round(scrambleSecPerRound) || 45));
      } else if (mode === "ORDER_IT") {
        payload.rounds = Math.min(8, Math.max(3, Math.round(orderRounds) || 5));
        payload.timeLimitSeconds = Math.min(60, Math.max(20, Math.round(orderSecPerRound) || 45));
      } else if (mode === "TRUE_FALSE") {
        payload.questionCount = Math.min(30, Math.max(10, Math.round(tfCount) || 15));
        payload.timeLimitSeconds = Math.min(180, Math.max(30, Math.round(tfDuration) || 60));
      }

      const data = await arcadeApi.generateSolo(payload);
      setGameMode(mode);
      setActiveGame(data);
      setStepIdx(0);
      setPoints(0);
      setCorrectHits(0);
      setAnsweredCount(0);
      setStreak(0);
      setBestStreak(0);
      setMatchedPairIds([]);
      setFlippedCardIds([]);
      setMemoryMoves(0);
      setLastRevealedCard(null);
      setScrambleInput("");
      setFreeHintsLeft(3);
      setRevealedLettersCount(0);
      setHintBanner(null);
      setOrderPositionsCorrectTotal(0);
      setOrderPositionsTotal(0);
      setTfMissedReviews([]);
      setStartedAt(Date.now());

      const initialSec =
        mode === "QUIZ"
          ? data.secondsPerQuestion || quizSecPerQ
          : mode === "CONCEPT_SCRAMBLE"
            ? data.roundTimeSeconds || scrambleSecPerRound
            : mode === "ORDER_IT"
              ? data.secondsPerRound || orderSecPerRound
              : data.timeLimitSeconds || 60;
      setSecondsLeft(initialSec);
      setTotalRoundSeconds(initialSec);

      if (mode === "CONCEPT_SCRAMBLE" && data.rounds?.[0]?.word) {
        setShuffledTiles(scrambleWordLetters(data.rounds[0].word));
      }
      if (mode === "ORDER_IT" && data.rounds?.[0]?.items) {
        setOrderList(shuffleOrderItems(data.rounds[0].items));
      }
      void refetchAccess();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setLaunchingMode(null);
    }
  };

  const finishSoloGame = async (
    finalHits: number,
    finalAnswered: number,
    finalPoints: number,
    overrides?: {
      score?: number;
      accuracy?: number;
      total?: number;
    },
  ) => {
    if (!gameMode || !activeGame || submitResult || submitting) return;
    if (!guardModule("GAMES_ARCADE", "Games Arcade")) return;
    setSubmitting(true);

    const totalItems =
      overrides?.total ??
      (activeGame.totalQuestions ||
        activeGame.totalPairs ||
        activeGame.totalRounds ||
        activeGame.questions?.length ||
        activeGame.statements?.length ||
        activeGame.rounds?.length ||
        1);

    let accuracy = overrides?.accuracy;
    if (accuracy === undefined) {
      if (gameMode === "QUIZ" || gameMode === "CONCEPT_SCRAMBLE") {
        accuracy = Math.round((finalHits / Math.max(1, totalItems)) * 100);
      } else if (gameMode === "ORDER_IT") {
        accuracy =
          orderPositionsTotal > 0
            ? Math.round((orderPositionsCorrectTotal / orderPositionsTotal) * 100)
            : Math.round((finalHits / Math.max(1, totalItems)) * 100);
      } else {
        accuracy = Math.round((finalHits / Math.max(1, finalAnswered)) * 100);
      }
    }
    accuracy = Math.min(100, Math.max(0, accuracy));

    // Match Mobile submitSolo payload strictly: pass count (or 0-100% score for Memory Match), put points in details!
    const scoreToSubmit = overrides?.score !== undefined ? overrides.score : finalHits;
    const timeSpentSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));

    try {
      const res = await arcadeApi.submitSolo({
        mode: gameMode,
        score: scoreToSubmit,
        accuracy,
        timeSpentSeconds,
        noteId: selectedNoteId || undefined,
        details: {
          points: finalPoints,
          correct: finalHits,
          total: totalItems,
          answered: finalAnswered,
          bestStreak,
        },
      });
      setSubmitResult({
        ...res,
        displayCorrect: finalHits,
        displayTotal: totalItems,
        displayAccuracy: accuracy,
        displayPoints: finalPoints,
        timeSpentSeconds,
      });
      void import("canvas-confetti").then(({ default: confetti }) => confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 } }));
      void queryClient.invalidateQueries({ queryKey: ["web", "arcade"] });
      void queryClient.invalidateQueries({ queryKey: ["web", "games"] });
    } catch (err) {
      toast.error(extractWebApiError(err));
      setSubmitResult({
        xpAwarded: 0,
        summary: "Completed run!",
        displayCorrect: finalHits,
        displayTotal: totalItems,
        displayAccuracy: accuracy,
        displayPoints: finalPoints,
        timeSpentSeconds,
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Memory Match handler matching mobile
  const handleCardFlip = (card: any) => {
    if (
      flippedCardIds.includes(card.id) ||
      matchedPairIds.includes(card.pairId) ||
      flippedCardIds.length >= 2
    ) {
      return;
    }
    setLastRevealedCard(card);
    const nextFlipped = [...flippedCardIds, card.id];
    setFlippedCardIds(nextFlipped);

    if (nextFlipped.length === 2) {
      const nextMoves = memoryMoves + 1;
      setMemoryMoves(nextMoves);
      const c1 = activeGame.cards.find((c: any) => c.id === nextFlipped[0]);
      const c2 = activeGame.cards.find((c: any) => c.id === nextFlipped[1]);
      if (c1 && c2 && c1.pairId === c2.pairId) {
        const nextMatched = [...matchedPairIds, c1.pairId];
        const nextHits = correctHits + 1;
        const nextStreak = streak + 1;
        const nextBest = Math.max(bestStreak, nextStreak);
        const nextPoints = points + 100 + Math.min(nextStreak - 1, 5) * 25;
        setMatchedPairIds(nextMatched);
        setCorrectHits(nextHits);
        setAnsweredCount(nextMoves);
        setStreak(nextStreak);
        setBestStreak(nextBest);
        setPoints(nextPoints);
        setFlippedCardIds([]);

        const totalPairs = activeGame.totalPairs || activeGame.cards.length / 2;
        if (nextMatched.length >= totalPairs) {
          const acc = Math.round((nextHits / Math.max(1, nextMoves)) * 100);
          void finishSoloGame(nextHits, nextMoves, nextPoints, {
            score: 100,
            accuracy: acc,
            total: totalPairs,
          });
        }
      } else {
        setStreak(0);
        setAnsweredCount(nextMoves);
        window.setTimeout(() => setFlippedCardIds([]), 700);
      }
    }
  };

  // Active Solo Game Runner Screen
  if (activeGame && gameMode) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
          <button
            type="button"
            onClick={() => {
              setActiveGame(null);
              setGameMode(null);
              setSubmitResult(null);
            }}
            className="text-xs font-bold text-slate-500 hover:text-indigo-600 cursor-pointer"
          >
            ← Back to Arcade
          </button>
          <div className="flex items-center gap-3 font-mono text-xs font-bold">
            <span className="text-emerald-600 dark:text-emerald-400">
              {correctHits} correct
            </span>
            <span className="text-indigo-600 dark:text-indigo-400">
              {points.toLocaleString()} pts
            </span>
            {streak > 1 && (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-amber-600">
                🔥 {streak}x
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 ${
                secondsLeft <= 5
                  ? "bg-rose-500/15 text-rose-600 animate-pulse"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {secondsLeft}s
            </span>
          </div>
        </div>

        {submitResult ? (
          <div className="space-y-5">
            <div className="rounded-3xl bg-gradient-to-br from-[#4f46e5] to-[#7c3aed] p-8 text-center text-white shadow-xl space-y-5">
              <Trophy className="mx-auto h-12 w-12 text-amber-300" />
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold">
                  {submitResult.displayAccuracy >= 70 ? "Brilliant Run!" : "Round Complete!"}
                </h2>
                <p className="mt-1 text-sm text-indigo-100">
                  {submitResult.summary}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-2xl bg-white/15 p-3">
                  <p className="text-indigo-200">Correct</p>
                  <p className="mt-1 text-lg font-extrabold">
                    {submitResult.displayCorrect} / {submitResult.displayTotal}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/15 p-3">
                  <p className="text-indigo-200">Accuracy</p>
                  <p className="mt-1 text-lg font-extrabold">
                    {submitResult.displayAccuracy}%
                  </p>
                </div>
                <div className="rounded-2xl bg-white/15 p-3">
                  <p className="text-indigo-200">XP Earned</p>
                  <p className="mt-1 text-lg font-extrabold text-amber-300">
                    +{submitResult.xpAwarded ?? 0} XP
                  </p>
                </div>
                <div className="rounded-2xl bg-white/15 p-3">
                  <p className="text-indigo-200">Time</p>
                  <p className="mt-1 text-lg font-extrabold">
                    {submitResult.timeSpentSeconds}s
                  </p>
                </div>
              </div>

              {submitResult.rank && (
                <p className="text-xs text-indigo-100 font-semibold">
                  Rank: {submitResult.rank.rankName} (Lv {submitResult.rank.rankLevel}) · Total XP:{" "}
                  {(submitResult.totalXp ?? 0).toLocaleString()} · Streak: 🔥 {submitResult.streak ?? 1}d
                </p>
              )}

              <div className="flex justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => void launchSoloGame(gameMode)}
                  className="rounded-xl bg-white px-5 py-2.5 text-xs font-extrabold text-indigo-700 cursor-pointer"
                >
                  Play Again
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveGame(null);
                    setGameMode(null);
                    setSubmitResult(null);
                  }}
                  className="rounded-xl border border-white/30 bg-white/10 px-5 py-2.5 text-xs font-bold cursor-pointer"
                >
                  All Games
                </button>
              </div>
            </div>

            {tfMissedReviews.length > 0 && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5 text-xs">
                <p className="font-extrabold text-sm">Statements to Review</p>
                {tfMissedReviews.map((m, idx) => (
                  <div key={idx} className="rounded-xl bg-rose-50/70 dark:bg-rose-950/20 p-3 space-y-1">
                    <p className="font-bold">{m.statement}</p>
                    <p className="text-emerald-700 dark:text-emerald-300 font-bold">
                      Correct Answer: {m.isTrue ? "TRUE" : "FALSE"}
                    </p>
                    {m.explanation && <p className="text-slate-600 dark:text-slate-300">{m.explanation}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-sm space-y-5">
            {gameMode === "QUIZ" &&
              (() => {
                const list = activeGame.questions || [];
                const q = list[stepIdx];
                if (!q) return null;
                return (
                  <div className="space-y-4">
                    <p className="font-mono text-xs font-bold text-slate-400">
                      Question {stepIdx + 1} / {list.length} · {q.category || "Quiz"}
                    </p>
                    <p className="text-base sm:text-lg font-bold">{q.question}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(q.options || []).map((opt: string, idx: number) => {
                        const isChosen = quizFeedback?.chosenIdx === idx;
                        const isCorrectOpt = quizFeedback?.correctIndex === idx;
                        const isWrongChosen = quizFeedback && isChosen && !isCorrectOpt;
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={Boolean(quizFeedback)}
                            onClick={() => {
                              const ok = idx === q.correctIndex;
                              const nextStreak = ok ? streak + 1 : 0;
                              const nextBest = Math.max(bestStreak, nextStreak);
                              const frac = secondsLeft / Math.max(1, totalRoundSeconds);
                              const gained = ok
                                ? 500 + Math.round(500 * frac) + Math.min(nextStreak - 1, 5) * 50
                                : 0;
                              const nextPoints = points + gained;
                              const nextHits = ok ? correctHits + 1 : correctHits;
                              const nextAns = answeredCount + 1;

                              setPoints(nextPoints);
                              setCorrectHits(nextHits);
                              setAnsweredCount(nextAns);
                              setStreak(nextStreak);
                              setBestStreak(nextBest);
                              setQuizFeedback({
                                chosenIdx: idx,
                                correctIndex: q.correctIndex,
                                explanation: q.explanation,
                              });

                              window.setTimeout(() => {
                                setQuizFeedback(null);
                                if (stepIdx + 1 < list.length) {
                                  setStepIdx(stepIdx + 1);
                                  setSecondsLeft(activeGame.secondsPerQuestion || quizSecPerQ);
                                } else {
                                  void finishSoloGame(nextHits, nextAns, nextPoints, {
                                    total: list.length,
                                  });
                                }
                              }, 1350);
                            }}
                            className={`flex items-center justify-between rounded-2xl border px-4 py-3.5 text-left text-xs sm:text-sm font-semibold transition cursor-pointer ${
                              isCorrectOpt
                                ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                                : isWrongChosen
                                  ? "border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300"
                                  : "border-slate-200 dark:border-slate-800 hover:border-indigo-500 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10"
                            }`}
                          >
                            <span>{opt}</span>
                            {isCorrectOpt && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                            {isWrongChosen && <XCircle className="h-4 w-4 text-rose-600 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                    {quizFeedback?.explanation && (
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs text-slate-600 dark:text-slate-300">
                        <strong>Explanation:</strong> {quizFeedback.explanation}
                      </div>
                    )}
                  </div>
                );
              })()}

            {gameMode === "SPEED_MATH" &&
              (() => {
                const list = activeGame.questions || [];
                const q = list[stepIdx];
                if (!q) return null;
                return (
                  <div className="space-y-4">
                    <p className="font-mono text-xs font-bold text-slate-400">
                      Problem {stepIdx + 1} / {list.length} · {q.topic || "Math"}
                    </p>
                    <p className="text-lg sm:text-xl font-extrabold">{q.question}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(q.options || []).map((opt: string, idx: number) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            const ok = idx === q.correctIndex;
                            const nextStreak = ok ? streak + 1 : 0;
                            const nextBest = Math.max(bestStreak, nextStreak);
                            const gained = ok ? 10 * nextStreak : 0;
                            const nextPoints = points + gained;
                            const nextHits = ok ? correctHits + 1 : correctHits;
                            const nextAns = answeredCount + 1;
                            setPoints(nextPoints);
                            setCorrectHits(nextHits);
                            setAnsweredCount(nextAns);
                            setStreak(nextStreak);
                            setBestStreak(nextBest);
                            if (stepIdx + 1 < list.length) {
                              setStepIdx(stepIdx + 1);
                            } else {
                              void finishSoloGame(nextHits, nextAns, nextPoints, {
                                total: list.length,
                              });
                            }
                          }}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 px-4 py-3.5 text-left text-xs sm:text-sm font-bold hover:border-cyan-500 hover:bg-cyan-50/50 dark:hover:bg-cyan-500/10 cursor-pointer"
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}

            {gameMode === "TRUE_FALSE" &&
              (() => {
                const list = activeGame.statements || [];
                const st = list[stepIdx];
                if (!st) return null;
                const pick = (val: boolean) => {
                  const ok = val === Boolean(st.isTrue);
                  const nextStreak = ok ? streak + 1 : 0;
                  const nextBest = Math.max(bestStreak, nextStreak);
                  const gained = ok ? 100 + Math.min(nextStreak - 1, 10) * 20 : 0;
                  const nextPoints = points + gained;
                  const nextHits = ok ? correctHits + 1 : correctHits;
                  const nextAns = answeredCount + 1;
                  if (!ok) {
                    setTfMissedReviews((prev) => [
                      ...prev,
                      {
                        statement: st.statement,
                        isTrue: Boolean(st.isTrue),
                        explanation: st.explanation,
                      },
                    ]);
                    toast.error(st.explanation ? `Missed: ${st.explanation}` : "Wrong answer!");
                  }
                  setPoints(nextPoints);
                  setCorrectHits(nextHits);
                  setAnsweredCount(nextAns);
                  setStreak(nextStreak);
                  setBestStreak(nextBest);
                  if (stepIdx + 1 < list.length) {
                    setStepIdx(stepIdx + 1);
                  } else {
                    const timeBonus = Math.max(0, secondsLeft) * 10;
                    void finishSoloGame(nextHits, nextAns, nextPoints + timeBonus, {
                      total: list.length,
                    });
                  }
                };
                return (
                  <div className="space-y-5 text-center py-4">
                    <p className="font-mono text-xs font-bold text-slate-400">
                      Statement {stepIdx + 1} / {list.length}
                    </p>
                    <p className="text-lg sm:text-xl font-extrabold max-w-xl mx-auto">
                      {st.statement}
                    </p>
                    <div className="grid grid-cols-2 gap-3 max-w-md mx-auto pt-2">
                      <button
                        type="button"
                        onClick={() => pick(true)}
                        className="rounded-2xl bg-emerald-600 py-4 text-sm font-extrabold text-white hover:bg-emerald-500 cursor-pointer"
                      >
                        TRUE
                      </button>
                      <button
                        type="button"
                        onClick={() => pick(false)}
                        className="rounded-2xl bg-rose-600 py-4 text-sm font-extrabold text-white hover:bg-rose-500 cursor-pointer"
                      >
                        FALSE
                      </button>
                    </div>
                  </div>
                );
              })()}

            {gameMode === "MEMORY_MATCH" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>
                    Pairs Matched: {matchedPairIds.length} / {activeGame.totalPairs || (activeGame.cards?.length || 0) / 2}
                  </span>
                  <span>Moves: {memoryMoves}</span>
                </div>
                {lastRevealedCard && (
                  <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 px-3.5 py-2 text-xs">
                    <span className="font-bold uppercase text-indigo-600 dark:text-indigo-300 mr-2">
                      {lastRevealedCard.label || lastRevealedCard.type}:
                    </span>
                    <span>{lastRevealedCard.content}</span>
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(activeGame.cards || []).map((card: any) => {
                    const revealed =
                      flippedCardIds.includes(card.id) ||
                      matchedPairIds.includes(card.pairId);
                    const matched = matchedPairIds.includes(card.pairId);
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => handleCardFlip(card)}
                        className={`min-h-[104px] rounded-2xl border p-3 text-xs font-bold transition-all cursor-pointer flex flex-col justify-center items-center text-center gap-1 ${
                          matched
                            ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200"
                            : revealed
                              ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/20"
                              : "border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 text-slate-400"
                        }`}
                      >
                        {revealed && (card.label || card.type) && (
                          <span className="text-[9px] uppercase tracking-wider opacity-70">
                            {card.label || card.type}
                          </span>
                        )}
                        <span className="line-clamp-3">{revealed ? card.content : "Tap to reveal"}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {gameMode === "CONCEPT_SCRAMBLE" &&
              (() => {
                const rounds = activeGame.rounds || [];
                const r = rounds[stepIdx];
                if (!r) return null;
                const wordUpper = String(r.word || "").trim().toUpperCase();
                const advanceScramble = (
                  nextHits: number,
                  nextAns: number,
                  nextPoints: number,
                ) => {
                  setScrambleInput("");
                  setRevealedLettersCount(0);
                  setHintBanner(null);
                  if (stepIdx + 1 < rounds.length) {
                    const nextIdx = stepIdx + 1;
                    setStepIdx(nextIdx);
                    setShuffledTiles(scrambleWordLetters(rounds[nextIdx]?.word || ""));
                    setSecondsLeft(activeGame.roundTimeSeconds || scrambleSecPerRound);
                  } else {
                    void finishSoloGame(nextHits, nextAns, nextPoints, {
                      total: rounds.length,
                    });
                  }
                };
                const requestHint = async () => {
                  if (freeHintsLeft > 0) {
                    setFreeHintsLeft((h) => h - 1);
                  } else {
                    try {
                      await gameHintsApi.useHint();
                      void refetchHintWallet();
                    } catch (err) {
                      toast.error(extractWebApiError(err));
                      return;
                    }
                  }
                  const nextReveal = Math.min(wordUpper.length, revealedLettersCount + 1);
                  setRevealedLettersCount(nextReveal);
                  setPoints((p) => Math.max(0, p - 25));
                  const prefix = wordUpper.slice(0, nextReveal);
                  const clueHint = r.hints?.[nextReveal - 1];
                  setHintBanner(
                    clueHint
                      ? `Hint: ${clueHint} (Starts with: ${prefix}...)`
                      : `Starts with: ${prefix}${"_".repeat(Math.max(0, wordUpper.length - nextReveal))}`,
                  );
                };

                return (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const ok = scrambleInput.trim().toUpperCase() === wordUpper;
                      if (!ok) {
                        setPoints((p) => Math.max(0, p - 10));
                        toast.error("Not quite! Try again or use a hint.");
                        return;
                      }
                      const nextStreak = streak + 1;
                      const nextBest = Math.max(bestStreak, nextStreak);
                      const mult = Math.min(2, 1 + (nextStreak - 1) * 0.25);
                      const nextPoints = points + Math.round(120 * mult);
                      const nextHits = correctHits + 1;
                      const nextAns = answeredCount + 1;
                      setPoints(nextPoints);
                      setCorrectHits(nextHits);
                      setAnsweredCount(nextAns);
                      setStreak(nextStreak);
                      setBestStreak(nextBest);
                      toast.success("Correct decryption!");
                      advanceScramble(nextHits, nextAns, nextPoints);
                    }}
                    className="space-y-4 text-center"
                  >
                    <p className="font-mono text-xs font-bold text-slate-400">
                      Round {stepIdx + 1} / {rounds.length} · {r.category}
                    </p>
                    <p className="text-sm text-slate-500">{r.clue || r.hint}</p>

                    <div className="flex flex-wrap justify-center gap-1.5 py-1">
                      {shuffledTiles.map((ch, idx) => (
                        <button
                          key={`${ch}-${idx}`}
                          type="button"
                          onClick={() => setScrambleInput((v) => `${v}${ch}`)}
                          className="h-10 w-10 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 font-mono text-base font-extrabold text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100 cursor-pointer"
                        >
                          {ch}
                        </button>
                      ))}
                    </div>

                    {hintBanner && (
                      <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                        {hintBanner}
                      </div>
                    )}

                    <input
                      autoFocus
                      value={scrambleInput}
                      onChange={(e) => setScrambleInput(e.target.value)}
                      placeholder={`Type ${wordUpper.length}-letter word...`}
                      className="mx-auto block w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-3 text-center text-sm font-bold uppercase tracking-wider"
                    />
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="submit"
                        disabled={!scrambleInput.trim()}
                        className="rounded-xl bg-indigo-600 px-6 py-2.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                      >
                        Submit Word
                      </button>
                      <button
                        type="button"
                        onClick={() => void requestHint()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs font-bold text-amber-800 dark:text-amber-200 cursor-pointer"
                      >
                        <Lightbulb className="h-3.5 w-3.5" />
                        {freeHintsLeft > 0
                          ? `Hint (${freeHintsLeft} free)`
                          : `Hint (✨ 1 credit · ${hintWallet?.creditBalance ?? 0})`}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStreak(0);
                          toast.info(`Skipped. Word was: ${wordUpper}`);
                          advanceScramble(correctHits, answeredCount + 1, points);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-bold cursor-pointer"
                      >
                        <SkipForward className="h-3.5 w-3.5" />
                        Skip
                      </button>
                    </div>
                  </form>
                );
              })()}

            {gameMode === "ORDER_IT" &&
              (() => {
                const rounds = activeGame.rounds || [];
                const r = rounds[stepIdx];
                if (!r) return null;
                const moveItem = (idx: number, dir: -1 | 1) => {
                  const target = idx + dir;
                  if (target < 0 || target >= orderList.length) return;
                  const copy = [...orderList];
                  [copy[idx], copy[target]] = [copy[target], copy[idx]];
                  setOrderList(copy);
                };
                return (
                  <div className="space-y-4">
                    <p className="font-mono text-xs font-bold text-slate-400">
                      Round {stepIdx + 1} / {rounds.length} · {r.category || "Sequence"}
                    </p>
                    <h3 className="text-base font-bold">{r.title}</h3>
                    <div className="space-y-2">
                      {orderList.map((item, idx) => (
                        <div
                          key={`${item}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs font-semibold"
                        >
                          <span>
                            {idx + 1}. {item}
                          </span>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              disabled={Boolean(orderFeedback)}
                              onClick={() => moveItem(idx, -1)}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 p-1 cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(orderFeedback)}
                              onClick={() => moveItem(idx, 1)}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 p-1 cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {orderFeedback ? (
                      <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 text-xs space-y-2">
                        <p className="font-extrabold">
                          {orderFeedback.isPerfect
                            ? "Perfect Sequence! ✅"
                            : `${orderFeedback.positionsCorrect}/${orderFeedback.correctItems.length} positions correct`}
                        </p>
                        <p className="text-slate-600 dark:text-slate-300">
                          <strong>Correct Order:</strong> {orderFeedback.correctItems.join(" → ")}
                        </p>
                        {orderFeedback.explanation && <p>{orderFeedback.explanation}</p>}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const correctItems: string[] = r.items || [];
                          const posCorrect = orderList.filter(
                            (it, i) => it === correctItems[i],
                          ).length;
                          const isPerfect = posCorrect === correctItems.length;
                          const nextStreak = isPerfect ? streak + 1 : 0;
                          const nextBest = Math.max(bestStreak, nextStreak);
                          const frac = secondsLeft / Math.max(1, totalRoundSeconds);
                          const gained = isPerfect
                            ? 500 + Math.round(500 * frac) + Math.min(nextStreak - 1, 5) * 50
                            : Math.round(250 * (posCorrect / Math.max(1, correctItems.length)));
                          const nextPoints = points + gained;
                          const nextHits = isPerfect ? correctHits + 1 : correctHits;
                          const nextAns = answeredCount + 1;
                          const newPosCorrect = orderPositionsCorrectTotal + posCorrect;
                          const newPosTotal = orderPositionsTotal + correctItems.length;

                          setPoints(nextPoints);
                          setCorrectHits(nextHits);
                          setAnsweredCount(nextAns);
                          setStreak(nextStreak);
                          setBestStreak(nextBest);
                          setOrderPositionsCorrectTotal(newPosCorrect);
                          setOrderPositionsTotal(newPosTotal);
                          setOrderFeedback({
                            isPerfect,
                            positionsCorrect: posCorrect,
                            correctItems,
                            explanation: r.explanation,
                          });

                          window.setTimeout(() => {
                            setOrderFeedback(null);
                            if (stepIdx + 1 < rounds.length) {
                              const nextIdx = stepIdx + 1;
                              setStepIdx(nextIdx);
                              setOrderList(shuffleOrderItems(rounds[nextIdx]?.items || []));
                              setSecondsLeft(activeGame.secondsPerRound || orderSecPerRound);
                            } else {
                              const acc = Math.round(
                                (newPosCorrect / Math.max(1, newPosTotal)) * 100,
                              );
                              void finishSoloGame(nextHits, nextAns, nextPoints, {
                                accuracy: acc,
                                total: rounds.length,
                              });
                            }
                          }, 1800);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
                      >
                        <Check className="h-4 w-4" />
                        Confirm Sequence
                      </button>
                    )}
                  </div>
                );
              })()}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            Educative Games Arcade
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            6 solo brain games, cross-platform 1v1 &amp; Group Battles, stats, Scholar Ladder &amp; leaderboard.
          </p>
        </div>

        <div data-tour="arcade-tabs" className="flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 self-start">
          {[
            { id: "ARCADE" as const, label: "Solo Games" },
            { id: "BATTLE" as const, label: "1v1 Battle" },
            { id: "GROUP" as const, label: "Group Battle" },
            { id: "STATS" as const, label: "My Stats" },
            { id: "LADDER" as const, label: "Scholar Ladder" },
            { id: "LEADERBOARD" as const, label: "Leaderboard" },
          ].map((t) => (
            <button
              key={t.id}
              data-tour={`arcade-tab-${t.id.toLowerCase()}`}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer ${
                tab === t.id
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Player Stats Banner */}
      {overview?.userStats && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-pink-200/70 dark:border-pink-500/30 bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 px-5 py-4 text-white text-xs">
          <div className="flex items-center gap-3">
            <Gamepad2 className="h-7 w-7 text-amber-300" />
            <div>
              <p className="font-extrabold text-sm">
                {overview.userStats.rank?.rankName || "Novice Scholar"} (Level{" "}
                {overview.userStats.rank?.rankLevel || 1})
              </p>
              <p className="text-indigo-100">
                {overview.userStats.totalGamesPlayed} games played
              </p>
            </div>
          </div>
          <div className="flex gap-4 font-extrabold">
            <span>{(overview.userStats.xpPoints || 0).toLocaleString()} XP</span>
            <span>🔥 {overview.userStats.streak || 0}d streak</span>
          </div>
        </div>
      )}

      {tab === "ARCADE" && (
        <div className="space-y-5">
          {/* Note Picker + Editable Topic / General Knowledge + Difficulty Selector */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-4 space-y-1">
                <label className="font-bold text-slate-500 block">Source</label>
                <select
                  value={selectedNoteId}
                  onChange={(e) => setSelectedNoteId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
                >
                  <option value="">Topic / General Knowledge</option>
                  {readyNotes.map((n: any) => (
                    <option key={n.id} value={n.id}>
                      📚 From Note: {n.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-5 space-y-1">
                <label className="font-bold text-slate-500 block">
                  Topic / Area of Concentration{" "}
                  <span className="font-normal text-slate-400">
                    (leave empty to use your courses)
                  </span>
                </label>
                <input
                  disabled={Boolean(selectedNoteId)}
                  value={focusTopic}
                  maxLength={80}
                  onChange={(e) => setFocusTopic(e.target.value)}
                  placeholder="e.g. General knowledge, Organic chemistry, WAEC English"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold disabled:opacity-50"
                />
              </div>
              <div className="lg:col-span-3 space-y-1">
                <label className="font-bold text-slate-500 block">Difficulty</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["EASY", "MEDIUM", "HARD"] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={`rounded-xl py-2 font-bold cursor-pointer ${
                        difficulty === d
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

            {!selectedNoteId && topicSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-400 mr-1">
                  Topics:
                </span>
                {topicSuggestions.map((sug) => {
                  const active =
                    focusTopic.trim().toLowerCase() === sug.trim().toLowerCase();
                  return (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => setFocusTopic(active ? "" : sug)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                        active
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {GAME_CARDS.filter((card) => accessByKey[card.mode]?.enabled !== false).map(
              (card) => {
                const Icon = card.icon;
                const busy = launchingMode === card.mode;
                const gAccess = accessByKey[card.mode];
                const isLocked = gAccess && !gAccess.canPlay && !gAccess.payWithCredits;
                const useCreditBadge = gAccess && !gAccess.canPlay && gAccess.payWithCredits;

                return (
                  <div
                    key={card.mode}
                    className={`rounded-3xl border bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col justify-between gap-4 ${
                      isLocked
                        ? "border-amber-300 dark:border-amber-700"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br ${card.accent} text-white shadow-md`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        {isLocked ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                            <Lock className="h-3 w-3" /> Subscribers
                          </span>
                        ) : useCreditBadge ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                            <Coins className="h-3 w-3" /> ✨ {gAccess.creditCost || 1} credit
                          </span>
                        ) : typeof gAccess?.freePlaysLeft === "number" ? (
                          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            {gAccess.freePlaysLeft} free left
                          </span>
                        ) : null}
                      </div>
                      <h2 className="mt-3 text-base font-extrabold">{card.title}</h2>
                      <p className="mt-1 text-xs text-slate-500">{card.desc}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={Boolean(launchingMode)}
                        onClick={() => void launchSoloGame(card.mode)}
                        className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
                      >
                        {busy ? "Preparing..." : isLocked ? "Unlock & Play" : "Play Now"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfigMode(card.mode)}
                        title="Configure round settings"
                        className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Settings2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              },
            )}
          </div>
        </div>
      )}

      {tab === "BATTLE" && (
        <OneVOneBattleArena
          initialPin={searchParams.get("pin") || undefined}
          initialMode={searchParams.get("mode") === "HOST" ? "HOST" : null}
          selectedNoteId={selectedNoteId || undefined}
          focusTopic={focusTopic}
          difficulty={difficulty}
          readyNotes={readyNotes}
          topicSuggestions={topicSuggestions}
          canPlayGame={() => guardGamePlay("BATTLE_1V1")}
        />
      )}

      {tab === "GROUP" && (
        <GroupBattleArena
          focusTopic={focusTopic}
          difficulty={difficulty}
          selectedNoteId={selectedNoteId || undefined}
          readyNotes={readyNotes}
          topicSuggestions={topicSuggestions}
          groupPolicy={groupPolicy}
          canPlayGame={() => guardGamePlay("GROUP_BATTLE")}
        />
      )}

      {tab === "STATS" && (
        <div className="space-y-5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <p className="text-slate-500 font-bold">Total Games Played</p>
              <p className="mt-1 text-2xl font-extrabold">{statsRes?.stats?.totalGames ?? 0}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <p className="text-slate-500 font-bold">Average Accuracy / Hits</p>
              <p className="mt-1 text-2xl font-extrabold text-indigo-600">
                {statsRes?.stats?.averageScore ?? 0}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <p className="text-slate-500 font-bold">Longest Streak</p>
              <p className="mt-1 text-2xl font-extrabold text-amber-600">
                🔥 {statsRes?.user?.longestStreak ?? overview?.userStats?.longestStreak ?? 0}d
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-extrabold flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-indigo-500" />
              Recent Completed Matches
            </h3>
            {(statsRes?.recentMatches || []).length === 0 ? (
              <p className="text-slate-500 py-4 text-center">No completed matches yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(statsRes?.recentMatches || []).map((m: any) => (
                  <div key={m.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-bold">{String(m.mode || "").replace(/_/g, " ")}</p>
                      <p className="text-[11px] text-slate-400">
                        {m.completedAt ? new Date(m.completedAt).toLocaleString() : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-bold">Score: {m.hostScore}</p>
                      <p className="text-[11px] font-bold text-emerald-600">+{m.xpAwarded} XP</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "LADDER" && (
        <div className="space-y-4 text-xs">
          {ladderRes?.userRank && (
            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-extrabold text-sm">
                  Current Rank: {ladderRes.userRank.rankName} (Level {ladderRes.userRank.rankLevel})
                </p>
                <span className="font-mono font-bold text-indigo-600 dark:text-indigo-300">
                  {ladderRes.userXp ?? overview?.userStats?.xpPoints ?? 0} XP
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-white dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-600 rounded-full"
                  style={{ width: `${Math.min(100, ladderRes.progressPercent ?? 0)}%` }}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(ladderRes?.ladder || []).map((tier: any) => {
              const userXp = ladderRes?.userXp ?? overview?.userStats?.xpPoints ?? 0;
              const unlocked = userXp >= tier.minXp;
              return (
                <div
                  key={tier.level}
                  className={`rounded-2xl border p-4 ${
                    tier.isCurrent
                      ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15"
                      : unlocked
                        ? "border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900"
                        : "border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 opacity-80"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold">
                      {tier.badge} Level {tier.level} · {tier.title}
                    </span>
                    {unlocked ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </div>
                  <p className="mt-1 text-slate-500">
                    {tier.minXp.toLocaleString()} – {tier.maxXp.toLocaleString()} XP
                  </p>
                  <p className="mt-2 font-semibold text-indigo-600 dark:text-indigo-400">
                    {tier.perk}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "LEADERBOARD" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950 text-[11px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Scholar</th>
                <th className="px-4 py-3">School</th>
                <th className="px-4 py-3 text-right">XP</th>
                <th className="px-4 py-3 text-right">Streak</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(leaderboardRes?.leaderboard || []).map((row: any, idx: number) => {
                const isMe = row.userId === user?.id;
                const medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : row.rank;
                return (
                  <tr
                    key={row.userId}
                    className={isMe ? "bg-indigo-50/70 dark:bg-indigo-950/30" : ""}
                  >
                    <td className="px-4 py-3 font-bold">{medal}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-semibold">
                        <UserAvatar avatarUrl={row.avatarUrl} name={row.fullName} size="xs" />
                        <span>
                          {row.fullName}
                          {isMe && (
                            <span className="ml-1.5 rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              You
                            </span>
                          )}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{row.schoolName || "Independent"}</td>
                    <td className="px-4 py-3 text-right font-bold text-indigo-600 dark:text-indigo-400">
                      {(row.xpPoints || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right">🔥 {row.streak || 0}d</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Solo Mode Configuration Modal (1:1 with Mobile GameSettingsSheet) */}
      <ModalDialog
        open={Boolean(configMode)}
        onClose={() => setConfigMode(null)}
        title={`Configure ${GAME_CARDS.find((c) => c.mode === configMode)?.title || "Game"}`}
        subtitle="Customize difficulty, topic or note, round length & timer before starting"
        maxWidthClass="max-w-lg"
      >
        {configMode && (
          <div className="space-y-4 text-xs">
            {/* Shared Difficulty & Source */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold block mb-1.5">Difficulty</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["EASY", "MEDIUM", "HARD"] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={`rounded-xl py-2 font-bold cursor-pointer ${
                        difficulty === d
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {d.charAt(0) + d.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="font-bold block mb-1.5">Question Source</label>
                <select
                  value={selectedNoteId}
                  onChange={(e) => setSelectedNoteId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
                >
                  <option value="">Topic / General Knowledge</option>
                  {readyNotes.map((n: any) => (
                    <option key={n.id} value={n.id}>
                      📚 From Note: {n.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Topic / Area of Concentration for non-Speed-Math modes when no note is picked */}
            {!selectedNoteId && configMode !== "SPEED_MATH" && (
              <div className="space-y-1.5">
                <label className="font-bold block">
                  Topic / Area of Concentration
                </label>
                <input
                  value={focusTopic}
                  maxLength={80}
                  onChange={(e) => setFocusTopic(e.target.value)}
                  placeholder="e.g. General knowledge, Organic chemistry, WAEC English"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
                {topicSuggestions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {topicSuggestions.map((sug) => {
                      const active =
                        focusTopic.trim().toLowerCase() === sug.trim().toLowerCase();
                      return (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => setFocusTopic(active ? "" : sug)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                            active
                              ? "border-indigo-600 bg-indigo-600 text-white"
                              : "border-slate-200 dark:border-slate-700"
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

            {configMode === "QUIZ" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Questions (5–20)</label>
                  <input
                    type="number"
                    min={5}
                    max={20}
                    value={quizCount}
                    onChange={(e) => setQuizCount(Number(e.target.value) || 10)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">Seconds / Question (8–60s)</label>
                  <input
                    type="number"
                    min={8}
                    max={60}
                    value={quizSecPerQ}
                    onChange={(e) => setQuizSecPerQ(Number(e.target.value) || 20)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </div>
              </div>
            )}

            {configMode === "SPEED_MATH" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold block mb-1">Problems (10–40)</label>
                    <input
                      type="number"
                      min={10}
                      max={40}
                      value={mathCount}
                      onChange={(e) => setMathCount(Number(e.target.value) || 20)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-bold block mb-1">Total Time (30–300s)</label>
                    <input
                      type="number"
                      min={30}
                      max={300}
                      value={mathDuration}
                      onChange={(e) => setMathDuration(Number(e.target.value) || 60)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                    />
                  </div>
                </div>
                <div>
                  <label className="font-bold block mb-1.5">Math Topics</label>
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
              </div>
            )}

            {configMode === "MEMORY_MATCH" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Card Pairs (4–8)</label>
                  <input
                    type="number"
                    min={4}
                    max={8}
                    value={pairCount}
                    onChange={(e) => setPairCount(Number(e.target.value) || 6)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">Total Time (45–300s)</label>
                  <input
                    type="number"
                    min={45}
                    max={300}
                    value={memoryDuration}
                    onChange={(e) => setMemoryDuration(Number(e.target.value) || 90)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </div>
              </div>
            )}

            {configMode === "CONCEPT_SCRAMBLE" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Words / Rounds (3–10)</label>
                  <input
                    type="number"
                    min={3}
                    max={10}
                    value={scrambleRounds}
                    onChange={(e) => setScrambleRounds(Number(e.target.value) || 5)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">Seconds / Word (20–60s)</label>
                  <input
                    type="number"
                    min={20}
                    max={60}
                    value={scrambleSecPerRound}
                    onChange={(e) => setScrambleSecPerRound(Number(e.target.value) || 45)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </div>
              </div>
            )}

            {configMode === "ORDER_IT" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Rounds (3–8)</label>
                  <input
                    type="number"
                    min={3}
                    max={8}
                    value={orderRounds}
                    onChange={(e) => setOrderRounds(Number(e.target.value) || 5)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">Seconds / Round (20–60s)</label>
                  <input
                    type="number"
                    min={20}
                    max={60}
                    value={orderSecPerRound}
                    onChange={(e) => setOrderSecPerRound(Number(e.target.value) || 45)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </div>
              </div>
            )}

            {configMode === "TRUE_FALSE" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Statements (10–30)</label>
                  <input
                    type="number"
                    min={10}
                    max={30}
                    value={tfCount}
                    onChange={(e) => setTfCount(Number(e.target.value) || 15)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">Total Time (30–180s)</label>
                  <input
                    type="number"
                    min={30}
                    max={180}
                    value={tfDuration}
                    onChange={(e) => setTfDuration(Number(e.target.value) || 60)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => void launchSoloGame(configMode)}
              className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer"
            >
              Start Game Now
            </button>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}

export default function GamesArcadePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[300px] items-center justify-center text-xs text-slate-500">
          Loading Educative Games Arcade...
        </div>
      }
    >
      <GamesArcadeContent />
    </Suspense>
  );
}
