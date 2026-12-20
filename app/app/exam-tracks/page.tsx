"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  Flag,
  GraduationCap,
  History,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Target,
  Trash2,
  XCircle,
} from "lucide-react";
import { examTracksApi, type ExamCode } from "@/lib/api/student-core.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { AntiCheatGuard } from "@/components/security/AntiCheatGuard";
import { useWebAuthStore } from "@/store/web-auth.store";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { getTodayIsoDate } from "@/lib/utils/format";
import { usePremiumStudyAccess } from "@/hooks/useEntitlements";
import { PremiumLimitBadge } from "@/components/entitlements/EnforcementModals";
import { ModalDialog } from "@/components/ui/ModalDialog";

const STATUS_BADGE: Record<string, string> = {
  NEW: "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300",
  WEAK: "bg-rose-500/15 text-rose-600 dark:text-rose-300",
  FAIR: "bg-amber-500/15 text-amber-600 dark:text-amber-300",
  STRONG: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
};

export default function ExamTracksPage() {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const isTertiary = Boolean(
    entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );

  const { badgeTextFor } = usePremiumStudyAccess();
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [selectedExam, setSelectedExam] = useState<ExamCode>("JAMB");
  const [pickedSubjects, setPickedSubjects] = useState<string[]>([]);
  const [uniCourse, setUniCourse] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [targetScore, setTargetScore] = useState("");
  const [targetInstitution, setTargetInstitution] = useState("");
  const [enrolling, setEnrolling] = useState(false);

  // Drill-down: track -> subject -> topics -> lesson / practice / mock
  const [activeTrackCode, setActiveTrackCode] = useState<ExamCode | null>(null);
  const [activeSubject, setActiveSubject] = useState<string | null>(null);
  const [lessonTopic, setLessonTopic] = useState<string | null>(null);
  const [topicFilter, setTopicFilter] = useState<"ALL" | "WEAK" | "NEW" | "FAIR" | "STRONG">("ALL");

  // Mock setup modal
  const [mockSetupOpen, setMockSetupOpen] = useState(false);
  const [mockSubjects, setMockSubjects] = useState<string[]>([]);
  const [mockQPerSub, setMockQPerSub] = useState<number>(20);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  // Practice / Mock session runner
  const [sessionMode, setSessionMode] = useState<"NONE" | "PRACTICE" | "MOCK">("NONE");
  const [sessionData, setSessionData] = useState<any>(null);
  const [qIndex, setQIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [practiceChecks, setPracticeChecks] = useState<
    Record<number, { correct: boolean; correctIndex?: number; explanation?: string }>
  >({});
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [resultData, setResultData] = useState<any>(null);
  const [busyAction, setBusyAction] = useState(false);

  const { data: myTracksRes, isLoading } = useQuery({
    queryKey: ["web", "exam-tracks", "mine"],
    queryFn: () => examTracksApi.mine(),
  });

  const { data: catalogRes } = useQuery({
    queryKey: ["web", "exam-tracks", "catalog"],
    queryFn: () => examTracksApi.catalog(),
    enabled: enrollOpen,
  });

  const tracks = myTracksRes?.tracks || [];
  const activeTrack =
    tracks.find((t: any) => t.examCode === activeTrackCode) || tracks[0] || null;

  const [historyOpen, setHistoryOpen] = useState(false);
  const { data: historyRes } = useQuery({
    queryKey: ["web", "exam-tracks", "history", activeTrack?.examCode],
    queryFn: () => examTracksApi.history(activeTrack?.examCode),
    enabled: Boolean(historyOpen && activeTrack?.examCode),
  });

  useEffect(() => {
    if (!activeTrackCode && tracks.length > 0) {
      setActiveTrackCode(tracks[0].examCode);
    }
  }, [tracks, activeTrackCode]);

  const { data: topicsRes, isLoading: topicsLoading } = useQuery({
    queryKey: ["web", "exam-tracks", "topics", activeTrack?.examCode, activeSubject],
    queryFn: () => examTracksApi.topics(activeTrack!.examCode, activeSubject!),
    enabled: Boolean(activeTrack?.examCode && activeSubject),
  });

  const { data: lessonRes, isLoading: lessonLoading } = useQuery({
    queryKey: [
      "web",
      "exam-tracks",
      "lesson",
      activeTrack?.examCode,
      activeSubject,
      lessonTopic,
    ],
    queryFn: () =>
      examTracksApi.lesson(activeTrack!.examCode, activeSubject!, lessonTopic!),
    enabled: Boolean(activeTrack?.examCode && activeSubject && lessonTopic),
  });

  useEffect(() => {
    if (sessionMode !== "MOCK" || secondsLeft === null || resultData) return;
    if (secondsLeft <= 0) {
      void handleSubmitSession();
      return;
    }
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionMode, secondsLeft, resultData]);

  const catalogItem = (catalogRes?.exams || []).find(
    (e: any) => e.code === selectedExam,
  );
  const requiredSubjects: string[] =
    catalogItem?.requiredSubjects?.length
      ? catalogItem.requiredSubjects
      : selectedExam === "JAMB"
        ? ["Use of English"]
        : [];
  const maxSubjectsCount: number =
    catalogItem?.maxSubjects ??
    (selectedExam === "JAMB" ? 4 : selectedExam === "POST_UTME" ? 4 : 9);
  const maxTargetScore: number =
    catalogItem?.maxTargetScore ?? (selectedExam === "JAMB" ? 400 : 100);

  useEffect(() => {
    if (!isTertiary && selectedExam === "UNIVERSITY") {
      setSelectedExam("JAMB");
    }
  }, [isTertiary, selectedExam]);

  useEffect(() => {
    if (!enrollOpen) return;
    if (selectedExam === "UNIVERSITY") return;
    const req =
      catalogItem?.requiredSubjects?.length
        ? (catalogItem.requiredSubjects as string[])
        : selectedExam === "JAMB"
          ? ["Use of English"]
          : [];
    const existing = tracks.find((t: any) => t.examCode === selectedExam);
    if (existing?.subjects?.length) {
      const existingNames = existing.subjects.map((s: any) => s.subject || s);
      const merged = Array.from(new Set([...req, ...existingNames]));
      setPickedSubjects(merged.slice(0, maxSubjectsCount));
      setTargetDate(existing.targetDate ? String(existing.targetDate).slice(0, 10) : "");
      setTargetScore(
        existing.targetScore !== null && existing.targetScore !== undefined
          ? String(existing.targetScore)
          : "",
      );
      setTargetInstitution(existing.targetInstitution || "");
    } else {
      setPickedSubjects(req);
      setTargetDate("");
      setTargetScore("");
      setTargetInstitution("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enrollOpen, selectedExam, catalogItem]);

  // "Don't see your subject?" — the AI builds its syllabus once, then it can be picked like the others.
  const [customSubject, setCustomSubject] = useState("");
  const [addingCustom, setAddingCustom] = useState(false);
  const handleAddCustomSubject = async () => {
    const name = customSubject.trim();
    if (name.length < 3) {
      toast.error('Type the subject, e.g. "Further Mathematics".');
      return;
    }
    setAddingCustom(true);
    try {
      const res = await examTracksApi.addCourse(name, selectedExam);
      await queryClient.invalidateQueries({ queryKey: ["web", "exam-tracks", "catalog"] });
      await queryClient.invalidateQueries({ queryKey: ["web", "exam-tracks", "mine"] });
      const added = res?.subject || name;
      setPickedSubjects((prev) => (prev.includes(added) ? prev : [...prev, added]));
      setCustomSubject("");
      toast.success(res?.generated ? `${added} added with its syllabus topics.` : `${added} added.`);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== "PREMIUM_STUDY_LIMIT") toast.error(extractWebApiError(err));
    } finally {
      setAddingCustom(false);
    }
  };

  const handleToggleSubject = (subjectName: string) => {
    if (requiredSubjects.includes(subjectName)) {
      toast.info(`${subjectName} is compulsory for ${selectedExam.replace("_", " ")}.`);
      return;
    }
    setPickedSubjects((prev) => {
      if (prev.includes(subjectName)) {
        return prev.filter((x) => x !== subjectName);
      }
      if (prev.length >= maxSubjectsCount) {
        toast.error(
          selectedExam === "JAMB"
            ? "JAMB requires Use of English + 3 more subjects (4 total)."
            : `You can select at most ${maxSubjectsCount} subjects for ${selectedExam.replace("_", " ")}.`,
        );
        return prev;
      }
      return [...prev, subjectName];
    });
  };

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedExam === "UNIVERSITY") {
      if (!isTertiary) {
        toast.error("University course tracks are only available for tertiary institutions.");
        return;
      }
      if (!uniCourse.trim() || uniCourse.trim().length < 3) {
        toast.error("Enter a valid University course name or code (at least 3 characters).");
        return;
      }
    } else {
      if (selectedExam === "JAMB") {
        if (!pickedSubjects.includes("Use of English")) {
          toast.error("Use of English is compulsory for JAMB.");
          return;
        }
        if (pickedSubjects.length !== 4) {
          toast.error("JAMB requires exactly 4 subjects: Use of English + 3 others.");
          return;
        }
      } else if (pickedSubjects.length === 0) {
        toast.error(`Pick at least 1 subject (up to ${maxSubjectsCount}).`);
        return;
      } else if (pickedSubjects.length > maxSubjectsCount) {
        toast.error(`You can pick up to ${maxSubjectsCount} subjects.`);
        return;
      }
      if (targetScore.trim()) {
        const numScore = Number(targetScore);
        if (!Number.isFinite(numScore) || numScore < 0 || numScore > maxTargetScore) {
          toast.error(`Target score must be between 0 and ${maxTargetScore}.`);
          return;
        }
      }
      if (targetDate && targetDate < getTodayIsoDate()) {
        toast.error("Target exam date cannot be in the past.");
        return;
      }
    }

    setEnrolling(true);
    try {
      if (selectedExam === "UNIVERSITY" && uniCourse.trim()) {
        await examTracksApi.addCourse(uniCourse.trim());
        toast.success(`Added ${uniCourse.trim()} syllabus!`);
      } else {
        await examTracksApi.enroll({
          examCode: selectedExam,
          subjects: pickedSubjects,
          targetDate: targetDate || null,
          targetScore: targetScore.trim() ? Number(targetScore) : null,
          targetInstitution: targetInstitution.trim() || null,
        });
        toast.success(`Saved ${selectedExam.replace("_", " ")} track!`);
      }
      setEnrollOpen(false);
      setActiveTrackCode(selectedExam);
      setPickedSubjects([]);
      setUniCourse("");
      setTargetInstitution("");
      await queryClient.invalidateQueries({ queryKey: ["web", "exam-tracks", "mine"] });
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setEnrolling(false);
    }
  };

  const handleStartPractice = async (topic: string) => {
    if (!activeTrack || !activeSubject) return;
    setBusyAction(true);
    try {
      const res = await examTracksApi.startPractice({
        examCode: activeTrack.examCode,
        subject: activeSubject,
        topic,
        difficulty: "MEDIUM",
      });
      setSessionData(res);
      setSessionMode("PRACTICE");
      setQIndex(0);
      setAnswers({});
      setPracticeChecks({});
      setFlagged(new Set());
      setSecondsLeft(null);
      setResultData(null);
      setStartedAt(Date.now());
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handlePickOption = async (optIdx: number) => {
    setAnswers((prev) => ({ ...prev, [qIndex]: optIdx }));
    if (
      sessionMode === "PRACTICE" &&
      sessionData?.sessionToken &&
      !practiceChecks[qIndex]
    ) {
      try {
        const chk = await examTracksApi.checkPractice({
          sessionToken: sessionData.sessionToken,
          index: qIndex,
          answerIndex: optIdx,
        });
        setPracticeChecks((prev) => ({
          ...prev,
          [qIndex]: {
            correct: Boolean(chk.correct),
            correctIndex: chk.correctIndex ?? chk.answerIndex,
            explanation: chk.explanation,
          },
        }));
      } catch {
        // Ignore silent check failure
      }
    }
  };

  const handleOpenMockSetup = () => {
    if (!activeTrack) return;
    const names = (activeTrack.subjects || []).map((s: any) => s.subject || s);
    setMockSubjects(names);
    setMockQPerSub(activeTrack.examCode === "JAMB" ? 20 : 20);
    setMockSetupOpen(true);
  };

  const handleStartMock = async () => {
    if (!activeTrack) return;
    if (mockSubjects.length === 0) {
      toast.error("Select at least 1 subject for the Mock CBT.");
      return;
    }
    setMockSetupOpen(false);
    setBusyAction(true);
    try {
      const res = await examTracksApi.startMock({
        examCode: activeTrack.examCode,
        subjects: mockSubjects,
        questionsPerSubject: mockQPerSub,
      });
      setSessionData(res);
      setSessionMode("MOCK");
      setQIndex(0);
      setAnswers({});
      setPracticeChecks({});
      setFlagged(new Set());
      setSecondsLeft(res.durationSeconds || mockSubjects.length * mockQPerSub * 45);
      setResultData(null);
      setStartedAt(Date.now());
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleSubmitSession = async () => {
    if (!sessionData || busyAction) return;
    setBusyAction(true);
    const questions: any[] = sessionData.questions || [];
    const ansArray = questions.map((_, idx) =>
      answers[idx] !== undefined ? answers[idx] : null,
    );
    const timeSpentSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));

    try {
      const res =
        sessionMode === "MOCK"
          ? await examTracksApi.submitMock({
              sessionToken: sessionData.sessionToken,
              answers: ansArray,
              flagged: Array.from(flagged),
              timeSpentSeconds,
            })
          : await examTracksApi.submitPractice({
              sessionToken: sessionData.sessionToken,
              answers: ansArray,
              timeSpentSeconds,
            });
      setResultData(res);
      await queryClient.invalidateQueries({ queryKey: ["web", "exam-tracks", "mine"] });
      await queryClient.invalidateQueries({
        queryKey: ["web", "exam-tracks", "topics", activeTrack?.examCode, activeSubject],
      });
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setBusyAction(false);
    }
  };

  // Active Practice / Mock Runner View
  if (sessionMode !== "NONE" && sessionData) {
    const questions: any[] = sessionData.questions || [];
    const currentQ = questions[qIndex];

    return (
      <div className="space-y-5">
        <AntiCheatGuard
          active={sessionMode === "MOCK" && !resultData}
          label={`${activeTrack?.examCode || "Exam"} Mock CBT`}
          maxViolations={3}
          requireFullscreen={false}
          onMaxViolations={() => void handleSubmitSession()}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
          <button
            type="button"
            onClick={() => {
              setSessionMode("NONE");
              setSessionData(null);
              setResultData(null);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Exit {sessionMode === "MOCK" ? "Mock CBT" : "Practice"}
          </button>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-bold text-slate-500">
              Q {qIndex + 1} / {questions.length}
            </span>
            {secondsLeft !== null && !resultData && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-3 py-1 font-mono text-xs font-bold text-rose-600">
                <Clock className="h-3.5 w-3.5" />
                {Math.floor(secondsLeft / 60)}:
                {String(secondsLeft % 60).padStart(2, "0")}
              </span>
            )}
          </div>
        </div>

        {resultData ? (
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase text-indigo-500">
                  {sessionMode === "MOCK" ? "Mock CBT Result" : "Topic Practice Result"}
                </p>
                <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold">
                  {resultData.scoring?.label || `${resultData.percentage}%`}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {resultData.correct} / {resultData.total} correct
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {resultData.weakestTopic?.topic && (
                  <button
                    type="button"
                    onClick={() => {
                      const wkSub = resultData.weakestTopic.subject || activeSubject;
                      const wkTop = resultData.weakestTopic.topic;
                      setSessionMode("NONE");
                      setSessionData(null);
                      setResultData(null);
                      if (wkSub) setActiveSubject(wkSub);
                      if (wkTop) setLessonTopic(wkTop);
                    }}
                    className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
                  >
                    Fix These First
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSessionMode("NONE");
                    setSessionData(null);
                    setResultData(null);
                  }}
                  className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
                >
                  Continue Practising
                </button>
              </div>
            </div>

            {Array.isArray(resultData.subjects) && resultData.subjects.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {resultData.subjects.map((sub: any) => (
                  <div
                    key={sub.subjectKey}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs"
                  >
                    <p className="font-bold">{sub.subject}</p>
                    <p className="mt-1 text-lg font-extrabold text-indigo-600 dark:text-indigo-400">
                      {sub.percentage}%
                    </p>
                    <p className="text-slate-500">
                      {sub.correct}/{sub.total} correct
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-3">
              {(resultData.results || []).map((item: any, idx: number) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-1.5"
                >
                  <div className="flex items-start gap-2">
                    {item.correct ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                    )}
                    <p className="font-bold">{item.prompt}</p>
                  </div>
                  <p className="text-slate-500">
                    Correct Answer:{" "}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      {item.options?.[item.answerIndex]}
                    </strong>
                  </p>
                  {item.explanation && (
                    <p className="rounded-lg bg-slate-50 dark:bg-slate-950 p-2.5 text-slate-600 dark:text-slate-300">
                      {item.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-5">
              {currentQ && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-indigo-500/15 px-2.5 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-300">
                      {currentQ.subject}
                    </span>
                    {sessionMode === "MOCK" && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = new Set(flagged);
                          if (next.has(qIndex)) next.delete(qIndex);
                          else next.add(qIndex);
                          setFlagged(next);
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer ${
                          flagged.has(qIndex)
                            ? "bg-amber-500/20 text-amber-600"
                            : "text-slate-400 hover:text-amber-500"
                        }`}
                      >
                        <Flag className="h-3.5 w-3.5" />
                        {flagged.has(qIndex) ? "Flagged" : "Flag"}
                      </button>
                    )}
                  </div>

                  <p className="text-sm sm:text-base font-bold leading-relaxed text-slate-900 dark:text-white">
                    {currentQ.prompt}
                  </p>

                  <div className="space-y-2.5">
                    {(currentQ.options || []).map((opt: string, optIdx: number) => {
                      const picked = answers[qIndex] === optIdx;
                      const chk = practiceChecks[qIndex];
                      const isCheckedCorrect = chk && chk.correctIndex === optIdx;
                      const isCheckedWrongPicked = chk && !chk.correct && picked;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => void handlePickOption(optIdx)}
                          className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-xs sm:text-sm transition-all cursor-pointer ${
                            isCheckedCorrect
                              ? "border-emerald-500 bg-emerald-500/15 font-bold text-emerald-700 dark:text-emerald-200"
                              : isCheckedWrongPicked
                                ? "border-rose-500 bg-rose-500/15 font-bold text-rose-700 dark:text-rose-200"
                                : picked
                                  ? "border-indigo-600 bg-indigo-600/10 font-bold text-indigo-700 dark:text-indigo-200"
                                  : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                          }`}
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-xs font-bold">
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                  {sessionMode === "PRACTICE" && practiceChecks[qIndex] && (
                    <div
                      className={`rounded-2xl border p-3.5 text-xs space-y-1 ${
                        practiceChecks[qIndex].correct
                          ? "border-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200"
                          : "border-rose-300 bg-rose-50/80 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200"
                      }`}
                    >
                      <p className="font-bold">
                        {practiceChecks[qIndex].correct ? "Correct!" : "Not quite — review the explanation below:"}
                      </p>
                      {practiceChecks[qIndex].explanation && (
                        <p>{practiceChecks[qIndex].explanation}</p>
                      )}
                    </div>
                  )}
                </>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={qIndex === 0}
                  onClick={() => setQIndex((i) => i - 1)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                {qIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setQIndex((i) => i + 1)}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Next
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => {
                      const unanswered = questions.length - Object.keys(answers).length;
                      if (sessionMode === "MOCK" && unanswered > 0) {
                        setConfirmSubmitOpen(true);
                      } else {
                        void handleSubmitSession();
                      }
                    }}
                    className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    {busyAction ? "Grading..." : "Submit"}
                  </button>
                )}
              </div>
            </div>

            {/* Responsive Question Navigator Grid */}
            <div className="lg:col-span-4 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold">Question Palette</p>
                <span className="text-[11px] text-slate-500">
                  {Object.keys(answers).length}/{questions.length} answered
                </span>
              </div>
              <div className="grid grid-cols-6 sm:grid-cols-8 lg:grid-cols-5 gap-1.5 max-h-72 overflow-y-auto">
                {questions.map((_, idx) => {
                  const answered = answers[idx] !== undefined;
                  const isFlag = flagged.has(idx);
                  const active = idx === qIndex;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setQIndex(idx)}
                      className={`h-8 rounded-lg font-mono text-xs font-bold transition-all cursor-pointer ${
                        active
                          ? "ring-2 ring-indigo-500 bg-indigo-600 text-white"
                          : isFlag
                            ? "bg-amber-500/25 text-amber-600"
                            : answered
                              ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => {
                  const unanswered = questions.length - Object.keys(answers).length;
                  if (sessionMode === "MOCK" && unanswered > 0) {
                    setConfirmSubmitOpen(true);
                  } else {
                    void handleSubmitSession();
                  }
                }}
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
              >
                {busyAction ? "Submitting..." : "Finish & Grade"}
              </button>
            </div>
          </div>
        )}

        <ModalDialog
          open={confirmSubmitOpen}
          onClose={() => setConfirmSubmitOpen(false)}
          title="Unanswered Questions"
          subtitle={`You still have ${questions.length - Object.keys(answers).length} unanswered question(s).`}
          maxWidthClass="max-w-sm"
        >
          <div className="flex justify-end gap-2 pt-2 text-xs">
            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
            >
              Keep Reviewing
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmSubmitOpen(false);
                void handleSubmitSession();
              }}
              className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white cursor-pointer"
            >
              Submit Anyway
            </button>
          </div>
        </ModalDialog>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            Exam Tracks &amp; Mock CBT
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isTertiary
              ? "Prepare for JAMB, WAEC, NECO, Post-UTME & University courses with AI lessons and timed mocks."
              : "Prepare for JAMB, WAEC, NECO & Post-UTME with AI lessons, topic drills and timed mocks."}
          </p>
        </div>

        <button
          data-tour="exam-tracks-add"
          type="button"
          onClick={() => setEnrollOpen(true)}
          className="inline-flex items-center gap-1.5 self-start rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-bold text-white shadow-md cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {isTertiary ? "Add Exam Track / Course" : "Add Exam Track"}
        </button>
      </div>

      {isLoading ? (
        <p className="py-12 text-center text-xs text-slate-400">
          Loading your exam tracks...
        </p>
      ) : tracks.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-3">
          <GraduationCap className="mx-auto h-10 w-10 text-indigo-400" />
          <h2 className="text-base font-bold">No Exam Tracks Enrolled Yet</h2>
          <p className="mx-auto max-w-md text-xs text-slate-500">
            {isTertiary
              ? "Enroll in JAMB, WAEC, NECO, Post-UTME, or add your University course to unlock AI syllabus lessons, topic drills, and full timed mock CBTs."
              : "Enroll in JAMB, WAEC, NECO, or Post-UTME to unlock AI syllabus lessons, topic drills, and full timed mock CBTs."}
          </p>
          <button
            type="button"
            onClick={() => setEnrollOpen(true)}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
          >
            Choose Exam Track
          </button>
        </div>
      ) : (
        <>
          {/* Track Switcher Tabs */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {tracks.map((t: any) => {
              const active = activeTrack?.examCode === t.examCode;
              return (
                <button
                  key={t.examCode}
                  type="button"
                  onClick={() => {
                    setActiveTrackCode(t.examCode);
                    setActiveSubject(null);
                    setLessonTopic(null);
                  }}
                  className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {t.examName || t.examCode} · {t.overallReadiness}%
                </button>
              );
            })}
          </div>

          {activeTrack && (
            <div className="space-y-6">
              {/* Track Overview Banner */}
              <div className="rounded-3xl bg-gradient-to-br from-[#312e81] via-[#4f46e5] to-[#6366f1] p-5 sm:p-6 text-white shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                      {activeTrack.examName}
                    </p>
                    <div className="mt-1 flex flex-wrap items-baseline gap-4">
                      <span className="text-3xl font-extrabold">
                        {activeTrack.overallReadiness}% Readiness
                      </span>
                      <span className="text-sm font-semibold text-indigo-100">
                        Projected: {activeTrack.projectedScore}/{activeTrack.maxTargetScore}
                      </span>
                    </div>
                    {activeTrack.daysLeft !== null && (
                      <p className="mt-1 text-xs text-indigo-100">
                        {activeTrack.daysLeft} days left until target exam date
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      data-tour="exam-tracks-mock"
                      type="button"
                      disabled={busyAction}
                      onClick={handleOpenMockSetup}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-indigo-700 shadow-md hover:bg-indigo-50 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {busyAction ? "Building Mock..." : "Mock CBT Setup"}
                    </button>
                    {badgeTextFor("timed_exam") && (
                      <PremiumLimitBadge text={badgeTextFor("timed_exam")!} />
                    )}
                    <button
                      type="button"
                      onClick={() => setHistoryOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
                      title="Mock & Practice History"
                    >
                      <History className="h-3.5 w-3.5" />
                      History
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedExam(activeTrack.examCode);
                        setEnrollOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
                      title="Edit track subjects & target"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Track
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await examTracksApi.leave(activeTrack.examCode);
                        setActiveTrackCode(null);
                        setActiveSubject(null);
                        void queryClient.invalidateQueries({
                          queryKey: ["web", "exam-tracks", "mine"],
                        });
                      }}
                      className="rounded-xl border border-white/25 bg-white/10 p-2.5 text-white hover:bg-white/20 cursor-pointer"
                      title="Leave track"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Subjects Grid + Syllabus Drilldown */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div data-tour="exam-tracks-subjects" className="lg:col-span-5 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Enrolled Subjects ({activeTrack.subjects?.length || 0})
                  </p>
                  {(activeTrack.subjects || []).map((sub: any) => {
                    const selected = activeSubject === sub.subject;
                    const canRemove =
                      (activeTrack.subjects?.length || 0) > 1 &&
                      !(activeTrack.examCode === "JAMB" && sub.subject === "Use of English");
                    return (
                      <div
                        key={sub.subjectKey}
                        className={`rounded-2xl border p-4 transition-all ${
                          selected
                            ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15"
                            : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 hover:border-indigo-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSubject(sub.subject);
                              setLessonTopic(null);
                            }}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <span className="text-sm font-bold text-slate-900 dark:text-white">
                              {sub.subject}
                            </span>
                          </button>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
                              {sub.readiness}%
                            </span>
                            {canRemove && (
                              <button
                                type="button"
                                title={`Remove ${sub.subject}`}
                                onClick={async () => {
                                  try {
                                    await examTracksApi.removeSubject(activeTrack.examCode, sub.subject);
                                    if (activeSubject === sub.subject) setActiveSubject(null);
                                    await queryClient.invalidateQueries({
                                      queryKey: ["web", "exam-tracks", "mine"],
                                    });
                                    toast.success(`Removed ${sub.subject}`);
                                  } catch (err) {
                                    toast.error(extractWebApiError(err));
                                  }
                                }}
                                className="rounded p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSubject(sub.subject);
                            setLessonTopic(null);
                          }}
                          className="w-full text-left cursor-pointer"
                        >
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-indigo-600"
                              style={{ width: `${Math.min(100, Math.max(4, sub.readiness))}%` }}
                            />
                          </div>
                          <p className="mt-2 text-[11px] text-slate-500">
                            {sub.topicsPractised}/{sub.syllabusTopics} syllabus topics practiced
                          </p>
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="lg:col-span-7">
                  {!activeSubject ? (
                    <div className="flex min-h-[260px] flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center">
                      <Target className="h-9 w-9 text-indigo-400" />
                      <p className="mt-3 text-sm font-bold">Select a Subject</p>
                      <p className="mt-1 text-xs text-slate-500">
                        View syllabus topics, read AI lessons, and practice questions.
                      </p>
                    </div>
                  ) : lessonTopic ? (
                    <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                        <button
                          type="button"
                          onClick={() => setLessonTopic(null)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 cursor-pointer"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                          Back to Topics
                        </button>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleStartPractice(lessonTopic)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {busyAction ? "Starting..." : "Practice This Topic"}
                        </button>
                      </div>

                      <h3 className="text-lg font-extrabold">{lessonTopic}</h3>

                      {lessonLoading ? (
                        <p className="py-8 text-center text-xs text-slate-400">
                          Generating AI syllabus lesson...
                        </p>
                      ) : lessonRes?.lesson ? (
                        <div className="space-y-4 text-xs leading-relaxed">
                          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 p-4 text-sm">
                            {lessonRes.lesson.summary}
                          </div>
                          {lessonRes.lesson.keyPoints?.length > 0 && (
                            <div>
                              <p className="font-bold uppercase text-slate-400 mb-1.5">
                                Key Points
                              </p>
                              <ul className="list-disc pl-5 space-y-1">
                                {lessonRes.lesson.keyPoints.map((kp: string, i: number) => (
                                  <li key={i}>{kp}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {lessonRes.lesson.workedExample && (
                            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-500/10 p-4 space-y-1">
                              <p className="font-bold text-indigo-700 dark:text-indigo-300">
                                Worked Example
                              </p>
                              <p className="font-semibold">
                                {lessonRes.lesson.workedExample.question}
                              </p>
                              <p className="text-slate-600 dark:text-slate-300">
                                {lessonRes.lesson.workedExample.solution}
                              </p>
                            </div>
                          )}
                          {lessonRes.lesson.examTips?.length > 0 && (
                            <div>
                              <p className="font-bold uppercase text-emerald-500 mb-1">
                                Exam Tips
                              </p>
                              <ul className="list-disc pl-5 space-y-1">
                                {lessonRes.lesson.examTips.map((tip: string, i: number) => (
                                  <li key={i}>{tip}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {lessonRes.lesson.commonMistakes?.length > 0 && (
                            <div className="rounded-2xl border border-amber-300/60 bg-amber-50/70 dark:bg-amber-500/10 p-3.5">
                              <p className="font-bold uppercase text-amber-700 dark:text-amber-300 mb-1">
                                Common Mistakes to Avoid
                              </p>
                              <ul className="list-disc pl-5 space-y-1">
                                {lessonRes.lesson.commonMistakes.map((m: string, i: number) => (
                                  <li key={i}>{m}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold">{activeSubject} Syllabus Topics</h3>
                        <div className="flex items-center gap-2">
                          {badgeTextFor("exam_practice") && (
                            <PremiumLimitBadge text={badgeTextFor("exam_practice")!} />
                          )}
                          <span className="text-xs text-slate-500">
                            {topicsRes?.topics?.length || 0} topics
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(["ALL", "WEAK", "NEW", "FAIR", "STRONG"] as const).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setTopicFilter(f)}
                            className={`rounded-lg px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                              topicFilter === f
                                ? "bg-indigo-600 text-white"
                                : "border border-slate-200 dark:border-slate-700 text-slate-500"
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                      {topicsLoading ? (
                        <p className="py-8 text-center text-xs text-slate-400">
                          Loading topics...
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                          {[...(topicsRes?.topics || [])]
                            .filter((tp: any) =>
                              topicFilter === "ALL" ? true : tp.status === topicFilter,
                            )
                            .sort((a: any, b: any) => {
                              const rank: Record<string, number> = {
                                WEAK: 0,
                                NEW: 1,
                                FAIR: 2,
                                STRONG: 3,
                              };
                              return (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
                            })
                            .map((tp: any) => (
                            <div
                              key={tp.topic}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 dark:border-slate-800 p-3 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="font-bold text-slate-900 dark:text-white">
                                  {tp.topic}
                                </p>
                                <div className="mt-1 flex items-center gap-2">
                                  <span
                                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                      STATUS_BADGE[tp.status] || STATUS_BADGE.NEW
                                    }`}
                                  >
                                    {tp.status}
                                  </span>
                                  <span className="text-slate-400">
                                    Score: {tp.score}%
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setLessonTopic(tp.topic)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <BookOpen className="h-3.5 w-3.5 text-indigo-500" />
                                  Lesson
                                </button>
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() => void handleStartPractice(tp.topic)}
                                  className="rounded-xl bg-indigo-600 px-3 py-1.5 font-bold text-white hover:bg-indigo-500 cursor-pointer"
                                >
                                  Practice
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Enroll Modal */}
      {enrollOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={() => setEnrollOpen(false)}
          />
          <form
            onSubmit={handleEnroll}
            className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4 text-xs"
          >
            <h2 className="text-lg font-extrabold">Enroll in an Exam Track</h2>
            <div data-tour="exam-tracks-exam-choice" className={`grid gap-1.5 ${isTertiary ? "grid-cols-3 sm:grid-cols-5" : "grid-cols-2 sm:grid-cols-4"}`}>
              {(isTertiary
                ? (["JAMB", "WAEC", "NECO", "POST_UTME", "UNIVERSITY"] as ExamCode[])
                : (["JAMB", "WAEC", "NECO", "POST_UTME"] as ExamCode[])
              ).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    setSelectedExam(code);
                  }}
                  className={`rounded-xl py-2 font-bold cursor-pointer ${
                    selectedExam === code
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {code.replace("_", " ")}
                </button>
              ))}
            </div>

            {selectedExam === "UNIVERSITY" && isTertiary ? (
              <div>
                <label className="mb-1 block font-semibold">
                  University Course Name or Code
                </label>
                <input
                  required
                  value={uniCourse}
                  onChange={(e) => setUniCourse(e.target.value)}
                  placeholder="e.g. CSC 201 Data Structures"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
                />
              </div>
            ) : (
              <>
                {catalogItem?.subjects && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <label className="font-semibold">
                        Pick Subjects ({pickedSubjects.length}/{maxSubjectsCount} selected)
                      </label>
                      <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                        {selectedExam === "JAMB"
                          ? "Use of English is compulsory + 3 others"
                          : `Up to ${maxSubjectsCount} subjects`}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
                      {catalogItem.subjects.map((s: any) => {
                        const isCompulsory = requiredSubjects.includes(s.subject);
                        const picked = pickedSubjects.includes(s.subject);
                        return (
                          <button
                            key={s.subject}
                            type="button"
                            onClick={() => handleToggleSubject(s.subject)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold cursor-pointer transition-colors ${
                              picked
                                ? "bg-indigo-600 text-white"
                                : "border border-slate-200 dark:border-slate-700 hover:border-indigo-300"
                            }`}
                          >
                            <span>{s.subject}</span>
                            {isCompulsory && (
                              <span className="rounded bg-white/20 px-1 py-0.5 text-[9px] font-extrabold uppercase">
                                Compulsory
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex gap-2 pt-1">
                      <input
                        value={customSubject}
                        onChange={(e) => setCustomSubject(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleAddCustomSubject();
                          }
                        }}
                        placeholder="Don't see your subject? Type it, e.g. Further Mathematics"
                        className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAddCustomSubject()}
                        disabled={addingCustom}
                        className="rounded-xl border border-indigo-300 dark:border-indigo-700 px-3 py-2 font-bold text-indigo-700 dark:text-indigo-300 disabled:opacity-60 cursor-pointer"
                      >
                        {addingCustom ? "Adding..." : "Add"}
                      </button>
                    </div>
                    {addingCustom && (
                      <p className="text-[11px] text-slate-500">Building the syllabus topics for this subject…</p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block font-semibold">Target Date</label>
                    <input
                      type="date"
                      min={getTodayIsoDate()}
                      value={targetDate}
                      onChange={(e) => setTargetDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">
                      Target Score {selectedExam === "JAMB" ? "(out of 400)" : "(%)"}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={maxTargetScore}
                      value={targetScore}
                      onChange={(e) => setTargetScore(e.target.value)}
                      placeholder={selectedExam === "JAMB" ? "e.g. 320" : "e.g. 75"}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">Target Institution</label>
                    <input
                      value={targetInstitution}
                      onChange={(e) => setTargetInstitution(e.target.value)}
                      placeholder="e.g. UNILAG"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEnrollOpen(false)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                data-tour="exam-tracks-save"
                type="submit"
                disabled={enrolling}
                className="rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer"
              >
                {enrolling ? "Saving..." : "Save Track"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mock CBT Setup Modal */}
      <ModalDialog
        open={mockSetupOpen}
        onClose={() => setMockSetupOpen(false)}
        title={`Configure ${activeTrack?.examName || "Mock"} CBT`}
        subtitle="Select subjects and question count per subject."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div>
            <p className="mb-2 font-bold text-slate-600 dark:text-slate-300">
              Subjects ({mockSubjects.length} selected)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(activeTrack?.subjects || []).map((s: any) => {
                const name = s.subject || s;
                const picked = mockSubjects.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() =>
                      setMockSubjects((prev) =>
                        prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name],
                      )
                    }
                    className={`rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                      picked
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 font-bold text-slate-600 dark:text-slate-300">
              Questions Per Subject
            </p>
            <div className="grid grid-cols-4 gap-2">
              {[10, 20, 40, 60].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setMockQPerSub(cnt)}
                  className={`rounded-xl py-2 font-bold cursor-pointer ${
                    mockQPerSub === cnt
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {cnt} Qs
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMockSetupOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busyAction || mockSubjects.length === 0}
              onClick={() => void handleStartMock()}
              className="rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
            >
              Begin Timed Mock
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* Exam History Modal */}
      <ModalDialog
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title={`${activeTrack?.examName || "Exam"} Attempt History`}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
          {(historyRes?.items || []).length === 0 ? (
            <p className="py-6 text-center text-slate-500">
              No completed practice or mock CBT sessions yet.
            </p>
          ) : (
            (historyRes?.items || []).map((h: any, idx: number) => (
              <div
                key={h.id || idx}
                className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 p-3"
              >
                <div>
                  <p className="font-bold">{h.title || h.subject || h.mode || "Session"}</p>
                  <p className="text-[11px] text-slate-500">
                    {h.createdAt ? new Date(h.createdAt).toLocaleString() : ""}
                  </p>
                </div>
                <span className="font-mono text-sm font-extrabold text-indigo-600 dark:text-indigo-400">
                  {h.percentage ?? h.score ?? 0}%
                </span>
              </div>
            ))
          )}
        </div>
      </ModalDialog>
    </div>
  );
}
