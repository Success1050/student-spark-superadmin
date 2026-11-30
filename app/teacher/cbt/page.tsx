"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileUp,
  HelpCircle,
  Plus,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { teacherPortalApi } from "@/lib/api/teacher-portal.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { useWebAuthStore } from "@/store/web-auth.store";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { UserAvatar } from "@/components/ui/Avatars";

interface QuestionDraft {
  question: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: "A" | "B" | "C" | "D";
  explanation: string;
}

const emptyQuestion: QuestionDraft = {
  question: "",
  optionA: "",
  optionB: "",
  optionC: "",
  optionD: "",
  correctAnswer: "A",
  explanation: "",
};

const mapOptionLetter = (
  options: string[],
  correctAnswer: string,
): "A" | "B" | "C" | "D" => {
  const trimmed = String(correctAnswer || "").trim().toLowerCase();
  const letters: Array<"A" | "B" | "C" | "D"> = ["A", "B", "C", "D"];
  const upper = trimmed.toUpperCase();
  if (upper === "A" || upper === "B" || upper === "C" || upper === "D") {
    return upper;
  }
  const idx = options.findIndex((o) => o.trim().toLowerCase() === trimmed);
  return idx >= 0 && idx < 4 ? letters[idx] : "A";
};

export default function TeacherCbtPage() {
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);

  // Page list filters (Cascading Class -> Subject/Course)
  const [filterClassId, setFilterClassId] = useState<string>("ALL");
  const [filterSubjectId, setFilterSubjectId] = useState<string>("ALL");

  // Create CBT Modal State (1:1 with mobile app/teacher/cbt.tsx)
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<any | null>(null);
  const [modalClassId, setModalClassId] = useState<string>("");
  const [cbtTitle, setCbtTitle] = useState("");
  const [timeLimitMinutes, setTimeLimitMinutes] = useState("30");
  const [totalMarks, setTotalMarks] = useState("100");
  const [questions, setQuestions] = useState<QuestionDraft[]>([
    { ...emptyQuestion },
  ]);
  const [submitting, setSubmitting] = useState(false);

  // AI Question Generator State (inside Create CBT Modal)
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiSourceMode, setAiSourceMode] = useState<"UPLOAD" | "NOTE" | "PASTE">("UPLOAD");
  const [aiPickedFile, setAiPickedFile] = useState<{
    name: string;
    mimeType: string;
    base64: string;
  } | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string>("");
  const [aiPastedNote, setAiPastedNote] = useState("");
  const [aiQuestionCount, setAiQuestionCount] = useState("10");
  const [aiDifficulty, setAiDifficulty] = useState<
    "EASY" | "MEDIUM" | "HARD" | "MIXED"
  >("MEDIUM");
  const [aiIncludeExplanations, setAiIncludeExplanations] = useState(true);
  const [generatingAi, setGeneratingAi] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Submissions Modal State
  const [viewingCbt, setViewingCbt] = useState<any | null>(null);

  const { data: teacherProfile } = useQuery({
    queryKey: ["web", "teacher", "profile"],
    queryFn: () => teacherPortalApi.profile(),
  });

  const isTertiary = Boolean(
    entitlements?.isTertiary ??
      isTertiaryInstitution(
        teacherProfile?.school?.institutionType ?? user?.institutionType,
      ),
  );

  const { data: courses = [] } = useQuery({
    queryKey: ["web", "teacher", "courses"],
    queryFn: () => teacherPortalApi.courses(),
  });

  const {
    data: cbts = [],
    isLoading: loadingCbts,
    refetch: refetchCbts,
  } = useQuery({
    queryKey: ["web", "teacher", "cbts"],
    queryFn: () => teacherPortalApi.cbts(),
  });

  const { data: teacherNotesList = [], isLoading: loadingNotesList } = useQuery({
    queryKey: ["web", "teacher", "notes", selectedCourse?.id],
    queryFn: () => teacherPortalApi.notes(selectedCourse?.id),
    enabled: Boolean(createOpen && showAiPanel && selectedCourse?.id),
  });

  const { data: submissionsData, isLoading: loadingSubmissions } = useQuery({
    queryKey: ["web", "teacher", "cbt-subs", viewingCbt?.id],
    queryFn: () => teacherPortalApi.cbtSubmissions(viewingCbt.id),
    enabled: Boolean(viewingCbt?.id),
  });

  const submissionsList: any[] =
    submissionsData?.submissions ||
    (Array.isArray(submissionsData) ? submissionsData : []);

  // Build sorted class groups for cascading Class -> Subject/Course selector
  const classGroups = useMemo(() => {
    const map = new Map<
      string,
      { classId: string; className: string; subjects: any[] }
    >();
    for (const c of courses) {
      if (!map.has(c.classId)) {
        map.set(c.classId, {
          classId: c.classId,
          className: c.className || (isTertiary ? "Level" : "Class"),
          subjects: [],
        });
      }
      map.get(c.classId)!.subjects.push(c);
    }
    return Array.from(map.values()).sort((a, b) =>
      a.className.localeCompare(b.className),
    );
  }, [courses, isTertiary]);

  useEffect(() => {
    if (!selectedCourse && courses.length > 0) {
      setSelectedCourse(courses[0]);
      setModalClassId(courses[0].classId || "");
    }
  }, [courses, selectedCourse]);

  useEffect(() => {
    if (
      teacherNotesList.length > 0 &&
      !teacherNotesList.some((n: any) => n.id === selectedNoteId)
    ) {
      setSelectedNoteId(teacherNotesList[0].id);
    }
  }, [teacherNotesList, selectedNoteId]);

  // Filter CBT cards on main list
  const filterVisibleSubjects = useMemo(() => {
    if (filterClassId === "ALL") return courses;
    return classGroups.find((g) => g.classId === filterClassId)?.subjects || [];
  }, [filterClassId, classGroups, courses]);

  const filteredCbts = useMemo(() => {
    return cbts.filter((item: any) => {
      if (filterSubjectId !== "ALL") {
        return item.subjectId === filterSubjectId;
      }
      if (filterClassId !== "ALL") {
        return courses.some(
          (c: any) => c.id === item.subjectId && c.classId === filterClassId,
        );
      }
      return true;
    });
  }, [cbts, filterClassId, filterSubjectId, courses]);

  // Modal class -> subjects list
  const modalVisibleSubjects = useMemo(() => {
    const activeClsId = modalClassId || selectedCourse?.classId || classGroups[0]?.classId;
    if (!activeClsId) return courses;
    return classGroups.find((g) => g.classId === activeClsId)?.subjects || courses;
  }, [modalClassId, selectedCourse, classGroups, courses]);

  const handleFilterClassSelect = (clsId: string) => {
    setFilterClassId(clsId);
    if (clsId === "ALL") {
      setFilterSubjectId("ALL");
      return;
    }
    const clsSubjects =
      classGroups.find((g) => g.classId === clsId)?.subjects || [];
    if (!clsSubjects.some((s: any) => s.id === filterSubjectId)) {
      setFilterSubjectId("ALL");
    }
  };

  const handleModalClassSelect = (clsId: string) => {
    setModalClassId(clsId);
    const clsSubjects =
      classGroups.find((g) => g.classId === clsId)?.subjects || [];
    if (
      clsSubjects.length > 0 &&
      !clsSubjects.some((s: any) => s.id === selectedCourse?.id)
    ) {
      setSelectedCourse(clsSubjects[0]);
    }
  };

  const handleAddQuestion = () => {
    setQuestions((prev) => [...prev, { ...emptyQuestion }]);
  };

  const handleRemoveQuestion = (index: number) => {
    if (questions.length <= 1) {
      toast.info("A CBT assessment must have at least 1 question.");
      return;
    }
    setQuestions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpdateQuestion = (
    index: number,
    field: keyof QuestionDraft,
    value: string,
  ) => {
    setQuestions((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value } as QuestionDraft;
      return updated;
    });
  };

  const handlePickNoteFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      setAiPickedFile({
        name: file.name || "study-note.pdf",
        mimeType: file.type || "application/octet-stream",
        base64,
      });
    };
    reader.onerror = () => {
      toast.error("Could not read selected file.");
    };
    reader.readAsDataURL(file);
    // Reset input value so re-picking same file works
    e.target.value = "";
  };

  const handleGenerateQuestionsWithAi = async () => {
    if (!selectedCourse) {
      toast.error(
        isTertiary
          ? "Please choose a target course cohort first."
          : "Please choose a target class & subject first.",
      );
      return;
    }
    if (aiSourceMode === "UPLOAD" && !aiPickedFile) {
      toast.error("Please select a PDF, DOCX, or TXT note file.");
      return;
    }
    if (aiSourceMode === "NOTE" && !selectedNoteId) {
      toast.error("Please select a distributed class note.");
      return;
    }
    if (aiSourceMode === "PASTE" && aiPastedNote.trim().length < 25) {
      toast.error("Please paste at least a short paragraph of study notes.");
      return;
    }

    const count = Math.max(
      1,
      Math.min(50, parseInt(aiQuestionCount, 10) || 10),
    );
    setGeneratingAi(true);
    try {
      const generated = await teacherPortalApi.generateCbt({
        subjectId: selectedCourse.id,
        noteId: aiSourceMode === "NOTE" ? selectedNoteId : undefined,
        noteText: aiSourceMode === "PASTE" ? aiPastedNote.trim() : undefined,
        fileBase64: aiSourceMode === "UPLOAD" ? aiPickedFile?.base64 : undefined,
        fileName: aiSourceMode === "UPLOAD" ? aiPickedFile?.name : undefined,
        mimeType: aiSourceMode === "UPLOAD" ? aiPickedFile?.mimeType : undefined,
        questionCount: count,
        difficulty: aiDifficulty,
        includeExplanations: aiIncludeExplanations,
      });

      if (!generated?.questions?.length) {
        toast.error("Could not extract questions from the supplied note.");
        return;
      }

      const mapped: QuestionDraft[] = generated.questions.map((item: any) => {
        const opts = Array.isArray(item.options) ? item.options : [];
        return {
          question: item.question || "",
          optionA: opts[0] || "",
          optionB: opts[1] || "",
          optionC: opts[2] || "",
          optionD: opts[3] || "",
          correctAnswer: mapOptionLetter(opts, item.correctAnswer),
          explanation: item.explanation || "",
        };
      });

      setQuestions(mapped);
      if (!cbtTitle.trim() && generated.suggestedTitle) {
        setCbtTitle(generated.suggestedTitle);
      }
      setShowAiPanel(false);
      toast.success(
        `Generated ${mapped.length} ${aiDifficulty.toLowerCase()} question(s) with answers. Review or edit them below before publishing.`,
      );
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setGeneratingAi(false);
    }
  };

  const handlePublishCBT = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse) {
      toast.error(
        isTertiary
          ? "Please select a target course."
          : "Please select a target subject.",
      );
      return;
    }
    if (!cbtTitle.trim()) {
      toast.error("Please enter an assessment title.");
      return;
    }

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.question.trim()) {
        toast.error(
          `Please fill in the question text for Question #${i + 1}.`,
        );
        return;
      }
      if (!q.optionA.trim() || !q.optionB.trim()) {
        toast.error(
          `Please provide at least Options A and B for Question #${i + 1}.`,
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const formattedQuestions = questions.map((q) => {
        const options = [q.optionA.trim(), q.optionB.trim()];
        if (q.optionC.trim()) options.push(q.optionC.trim());
        if (q.optionD.trim()) options.push(q.optionD.trim());

        let correctVal: string = q.optionA.trim();
        if (q.correctAnswer === "B") correctVal = q.optionB.trim();
        else if (q.correctAnswer === "C") correctVal = q.optionC.trim() || q.optionA.trim();
        else if (q.correctAnswer === "D") correctVal = q.optionD.trim() || q.optionA.trim();

        return {
          question: q.question.trim(),
          options,
          correctAnswer: correctVal,
          explanation: q.explanation.trim(),
        };
      });

      await teacherPortalApi.createCbt({
        title: cbtTitle.trim(),
        courseCode: selectedCourse.courseCode,
        subjectId: selectedCourse.id,
        classId: selectedCourse.classId,
        timeLimitMinutes: parseInt(timeLimitMinutes, 10) || 30,
        totalPossibleMarks: parseInt(totalMarks, 10) || 100,
        questions: formattedQuestions,
      });

      toast.success(
        "CBT Published! Your online timed assessment is now active for enrolled students.",
      );
      setCreateOpen(false);
      setCbtTitle("");
      setQuestions([{ ...emptyQuestion }]);
      setAiPickedFile(null);
      setAiPastedNote("");
      setShowAiPanel(false);
      await refetchCbts();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/teacher"
        eyebrow="Timed Online Exams & AI Question Builder"
        title="Timed CBT Assessments"
        subtitle={`Create quizzes with timers${isTertiary ? " from lecture notes or manually" : " from lesson notes or manually"} and view live student submissions.`}
        actions={
          <div className="flex items-center gap-2.5">
            <StatusBadge
              status={`${cbts.length} Active`}
              variant="indigo"
            />
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 px-4 py-2 text-xs font-bold text-white cursor-pointer transition"
            >
              <Plus className="h-4 w-4" /> Create Assessment
            </button>
          </div>
        }
      />

      {/* Cascading Class -> Subject / Course Filter */}
      {courses.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {isTertiary ? "Filter by Level / Cohort" : "Filter by Class"}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => handleFilterClassSelect("ALL")}
                className={`rounded-xl border px-3 py-1.5 font-bold cursor-pointer transition ${
                  filterClassId === "ALL"
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                {isTertiary ? "All Levels" : "All Classes"}
              </button>
              {classGroups.map((grp) => {
                const active = filterClassId === grp.classId;
                return (
                  <button
                    key={grp.classId}
                    type="button"
                    onClick={() => handleFilterClassSelect(grp.classId)}
                    className={`rounded-xl border px-3 py-1.5 font-bold cursor-pointer transition ${
                      active
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {grp.className}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {isTertiary ? "Filter by Course" : "Filter by Subject"}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setFilterSubjectId("ALL")}
                className={`rounded-xl border px-3 py-1.5 font-bold cursor-pointer transition ${
                  filterSubjectId === "ALL"
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                {isTertiary ? "All Courses" : "All Subjects"}
              </button>
              {filterVisibleSubjects.map((c: any) => {
                const active = filterSubjectId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setFilterSubjectId(c.id)}
                    className={`rounded-xl border px-3 py-1.5 font-bold cursor-pointer transition ${
                      active
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {c.courseCode ? `${c.courseCode} · ${c.name}` : c.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* List of CBTs */}
      {loadingCbts ? (
        <div className="py-12 text-center text-xs text-slate-400">
          Loading online assessments...
        </div>
      ) : filteredCbts.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-2 text-xs">
          <Clock className="mx-auto h-10 w-10 text-slate-400" />
          <p className="text-sm font-extrabold text-slate-800 dark:text-white">
            No CBT Assessments Yet
          </p>
          <p className="text-slate-500 max-w-md mx-auto">
            Click &ldquo;Create Assessment&rdquo; above to publish your first timed multiple-choice quiz.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
          {filteredCbts.map((q: any) => {
            const qCount = q.questionCount ?? q.questions?.length ?? 0;
            const marks = q.totalPossibleMarks ?? qCount ?? 100;
            const subCount = q.submissionsCount ?? q._count?.attempts ?? 0;
            return (
              <div
                key={q.id}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="shrink-0 rounded-xl bg-violet-100 dark:bg-violet-950/60 px-2.5 py-2 text-center font-extrabold text-[11px] text-violet-700 dark:text-violet-300 min-w-[56px]">
                      {q.courseCode || "CBT"}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-extrabold truncate text-slate-900 dark:text-white">
                        {q.title}
                      </h3>
                      {(q.className || q.subjectName) && (
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {[q.className, q.subjectName].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      <Clock className="h-3 w-3 text-indigo-500" />
                      {q.timeLimitMinutes ?? 30} Mins
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      <HelpCircle className="h-3 w-3 text-emerald-600" />
                      {qCount} Questions
                    </span>
                    <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {marks} Marks
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    {subCount} submissions
                  </span>
                  <button
                    type="button"
                    onClick={() => setViewingCbt(q)}
                    className="inline-flex items-center gap-1 font-bold text-indigo-600 hover:text-indigo-500 cursor-pointer"
                  >
                    View Scores <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create CBT Modal (1:1 with Mobile New Timed CBT Assessment) */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Timed CBT Assessment"
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handlePublishCBT} className="space-y-4 text-xs">
          {/* Step 1 & 2: Cascading Class -> Subject/Course Selector */}
          {courses.length > 0 ? (
            <div className="space-y-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5">
              <div>
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                  {isTertiary ? "1. Select Level / Cohort" : "1. Select Class"}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {classGroups.map((grp) => {
                    const active =
                      (modalClassId || selectedCourse?.classId) === grp.classId;
                    return (
                      <button
                        key={grp.classId}
                        type="button"
                        onClick={() => handleModalClassSelect(grp.classId)}
                        className={`rounded-xl border px-3 py-1.5 font-bold cursor-pointer transition ${
                          active
                            ? "border-indigo-600 bg-indigo-600 text-white"
                            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        {grp.className}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                  {isTertiary ? "2. Select Course" : "2. Select Subject"}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {modalVisibleSubjects.map((c: any) => {
                    const active = selectedCourse?.id === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCourse(c)}
                        className={`rounded-xl border px-3 py-1.5 font-bold cursor-pointer transition ${
                          active
                            ? "border-indigo-600 bg-indigo-600 text-white"
                            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        {c.courseCode ? `${c.courseCode} · ${c.name}` : c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-800 dark:text-amber-200">
              No assigned {isTertiary ? "courses" : "subjects"} found yet.
            </div>
          )}

          {/* Assessment Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Assessment Title
            </label>
            <input
              value={cbtTitle}
              onChange={(e) => setCbtTitle(e.target.value)}
              placeholder={
                isTertiary
                  ? "e.g. CSC 201 Mid-Semester CBT Test"
                  : "e.g. Basic Science Mid-Term CBT Test"
              }
              className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-[13px]"
            />
          </div>

          {/* Timer & Total Marks Row */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Time Limit (Mins)
              </label>
              <input
                type="number"
                min={1}
                value={timeLimitMinutes}
                onChange={(e) => setTimeLimitMinutes(e.target.value)}
                placeholder="30"
                className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Total Marks
              </label>
              <input
                type="number"
                min={1}
                value={totalMarks}
                onChange={(e) => setTotalMarks(e.target.value)}
                placeholder="100"
                className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-[13px]"
              />
            </div>
          </div>

          {/* AI Generate Questions from Note (Collapsible) */}
          <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/40 p-3.5">
            <button
              type="button"
              onClick={() => setShowAiPanel((prev) => !prev)}
              className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                    Generate Questions from Note (AI)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-300">
                    Upload PDF/DOCX/TXT, pick class note, choose count, difficulty &amp; answers
                  </p>
                </div>
              </div>
              {showAiPanel ? (
                <ChevronUp className="h-4 w-4 text-indigo-600 dark:text-indigo-300 shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 text-indigo-600 dark:text-indigo-300 shrink-0" />
              )}
            </button>

            {showAiPanel && (
              <div className="mt-3 space-y-3 pt-3 border-t border-indigo-200/70 dark:border-indigo-800/70">
                {/* 3 Source Mode Tabs */}
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "UPLOAD", label: "Upload File" },
                      { id: "NOTE", label: "Class Note" },
                      { id: "PASTE", label: "Paste Text" },
                    ] as const
                  ).map((tab) => {
                    const active = aiSourceMode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setAiSourceMode(tab.id)}
                        className={`rounded-xl border py-2 text-[11px] font-bold cursor-pointer transition ${
                          active
                            ? "border-indigo-700 bg-indigo-700 text-white"
                            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Source Content */}
                {aiSourceMode === "UPLOAD" && (
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                      onChange={handlePickNoteFile}
                      className="hidden"
                    />
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          fileInputRef.current?.click();
                        }
                      }}
                      className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-indigo-400 bg-white dark:bg-slate-900 px-3.5 py-2.5 cursor-pointer hover:border-indigo-600 transition"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <FileUp className="h-4 w-4 text-indigo-600 shrink-0" />
                        <span className="truncate font-bold text-indigo-800 dark:text-indigo-200">
                          {aiPickedFile
                            ? `Attached: ${aiPickedFile.name}`
                            : "Choose Note File (PDF, DOCX, or TXT)"}
                        </span>
                      </div>
                      {aiPickedFile && (
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setAiPickedFile(null);
                          }}
                          className="text-rose-500 hover:text-rose-600 cursor-pointer shrink-0"
                          aria-label="Remove attached file"
                        >
                          <XCircle className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {aiSourceMode === "NOTE" && (
                  <div>
                    {loadingNotesList ? (
                      <p className="text-xs text-slate-500 py-2">
                        Loading distributed notes...
                      </p>
                    ) : teacherNotesList.length === 0 ? (
                      <p className="text-xs text-slate-500 py-1">
                        No distributed notes found for this{" "}
                        {isTertiary ? "course" : "subject"} yet. Upload a file or paste note text.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {teacherNotesList.map((n: any) => {
                          const active = n.id === selectedNoteId;
                          return (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => setSelectedNoteId(n.id)}
                              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer transition ${
                                active
                                  ? "border-indigo-700 bg-indigo-700 text-white"
                                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                              }`}
                            >
                              {n.title}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {aiSourceMode === "PASTE" && (
                  <textarea
                    rows={4}
                    value={aiPastedNote}
                    onChange={(e) => setAiPastedNote(e.target.value)}
                    placeholder={
                      isTertiary
                        ? "Paste or type your lecture note content here..."
                        : "Paste or type your lesson note content here..."
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs"
                  />
                )}

                {/* No. of Questions (1–50) */}
                <div>
                  <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                    No. of Questions (1–50)
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {["5", "10", "15", "20"].map((cnt) => {
                      const active = aiQuestionCount === cnt;
                      return (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setAiQuestionCount(cnt)}
                          className={`rounded-lg border px-3 py-1.5 text-[11px] font-bold cursor-pointer transition ${
                            active
                              ? "border-indigo-700 bg-indigo-700 text-white"
                              : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                          }`}
                        >
                          {cnt}
                        </button>
                      );
                    })}
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={2}
                      value={aiQuestionCount}
                      onChange={(e) =>
                        setAiQuestionCount(e.target.value.replace(/[^0-9]/g, ""))
                      }
                      className="w-16 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-center text-xs font-bold"
                    />
                  </div>
                </div>

                {/* Difficulty Level */}
                <div>
                  <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                    Difficulty Level
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {(["EASY", "MEDIUM", "HARD", "MIXED"] as const).map((diff) => {
                      const active = aiDifficulty === diff;
                      return (
                        <button
                          key={diff}
                          type="button"
                          onClick={() => setAiDifficulty(diff)}
                          className={`rounded-xl border py-1.5 text-[11px] font-bold cursor-pointer transition ${
                            active
                              ? "border-indigo-700 bg-indigo-700 text-white"
                              : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                          }`}
                        >
                          {diff.charAt(0) + diff.slice(1).toLowerCase()}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Include Explanations Toggle */}
                <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none pt-0.5">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={aiIncludeExplanations}
                    onClick={() => setAiIncludeExplanations((prev) => !prev)}
                    className={`inline-flex h-4 w-4 items-center justify-center rounded border transition cursor-pointer ${
                      aiIncludeExplanations
                        ? "border-indigo-700 bg-indigo-700 text-white"
                        : "border-slate-400 bg-white dark:bg-slate-900"
                    }`}
                  >
                    {aiIncludeExplanations && <Check className="h-3 w-3" />}
                  </button>
                  <span>Include Correct Answers &amp; Step-by-Step Explanations</span>
                </label>

                {/* Generate Button */}
                <button
                  type="button"
                  disabled={generatingAi}
                  onClick={handleGenerateQuestionsWithAi}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 hover:bg-indigo-600 py-2.5 text-[13px] font-extrabold text-white disabled:opacity-60 cursor-pointer transition"
                >
                  <Sparkles className="h-4 w-4" />
                  {generatingAi
                    ? "Generating Questions with AI..."
                    : `Generate ${aiQuestionCount || 10} Questions with AI`}
                </button>
              </div>
            )}
          </div>

          {/* Question Builder Header */}
          <div className="flex items-center justify-between pt-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Questions ({questions.length})
            </h3>
            <button
              type="button"
              onClick={handleAddQuestion}
              className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-500 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add Question
            </button>
          </div>

          {/* Question Cards List */}
          <div className="space-y-3">
            {questions.map((q, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-bold text-slate-900 dark:text-white">
                    Question #{idx + 1}
                  </span>
                  {questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveQuestion(idx)}
                      className="text-rose-500 hover:text-rose-600 cursor-pointer"
                      aria-label={`Remove Question ${idx + 1}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <textarea
                  rows={2}
                  value={q.question}
                  onChange={(e) =>
                    handleUpdateQuestion(idx, "question", e.target.value)
                  }
                  placeholder="Type question prompt here..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-[13px]"
                />

                {/* Options Grid A, B, C, D */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-4 text-xs font-bold text-indigo-500 shrink-0">
                      A.
                    </span>
                    <input
                      value={q.optionA}
                      onChange={(e) =>
                        handleUpdateQuestion(idx, "optionA", e.target.value)
                      }
                      placeholder="Option A"
                      className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 text-xs font-bold text-indigo-500 shrink-0">
                      B.
                    </span>
                    <input
                      value={q.optionB}
                      onChange={(e) =>
                        handleUpdateQuestion(idx, "optionB", e.target.value)
                      }
                      placeholder="Option B"
                      className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 text-xs font-bold text-indigo-500 shrink-0">
                      C.
                    </span>
                    <input
                      value={q.optionC}
                      onChange={(e) =>
                        handleUpdateQuestion(idx, "optionC", e.target.value)
                      }
                      placeholder="Option C (optional)"
                      className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 text-xs font-bold text-indigo-500 shrink-0">
                      D.
                    </span>
                    <input
                      value={q.optionD}
                      onChange={(e) =>
                        handleUpdateQuestion(idx, "optionD", e.target.value)
                      }
                      placeholder="Option D (optional)"
                      className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                    />
                  </div>
                </div>

                {/* Correct Answer Pill Selector */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Correct Answer:
                  </span>
                  <div className="flex gap-1.5">
                    {(["A", "B", "C", "D"] as const).map((opt) => {
                      const isCorrect = q.correctAnswer === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            handleUpdateQuestion(idx, "correctAnswer", opt)
                          }
                          className={`h-7 w-8 rounded-lg text-xs font-extrabold cursor-pointer transition ${
                            isCorrect
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Explanation */}
                <input
                  value={q.explanation}
                  onChange={(e) =>
                    handleUpdateQuestion(idx, "explanation", e.target.value)
                  }
                  placeholder="Answer explanation (shown to students after review, optional)"
                  className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                />
              </div>
            ))}
          </div>

          {/* Add Another Question Button */}
          <button
            type="button"
            onClick={handleAddQuestion}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-indigo-400 py-2.5 text-xs font-bold text-indigo-600 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 cursor-pointer transition"
          >
            <Plus className="h-4 w-4" /> Add Another Question
          </button>

          {/* Publish Timed CBT */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-500 py-3 text-sm font-extrabold text-white disabled:opacity-60 cursor-pointer transition"
          >
            {submitting ? "Publishing Timed CBT..." : "Publish Timed CBT"}
          </button>
        </form>
      </ModalDialog>

      {/* Submissions Modal (View Scores) */}
      <ModalDialog
        open={Boolean(viewingCbt)}
        onClose={() => setViewingCbt(null)}
        title={viewingCbt?.title || "Student CBT Submissions"}
        subtitle={
          viewingCbt
            ? `${viewingCbt.courseCode || "CBT"} · ${submissionsList.length} Submissions`
            : undefined
        }
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-2.5 text-xs">
          {loadingSubmissions ? (
            <p className="py-6 text-center text-slate-400">Loading scores...</p>
          ) : submissionsList.length === 0 ? (
            <div className="py-8 text-center space-y-1.5">
              <Clock className="mx-auto h-8 w-8 text-slate-400" />
              <p className="font-bold text-slate-700 dark:text-slate-200">
                No Submissions Yet
              </p>
              <p className="text-slate-400">
                Enrolled students have not completed this CBT assessment yet.
              </p>
            </div>
          ) : (
            submissionsList.map((s: any, idx: number) => {
              const total =
                s.totalPossibleMarks ??
                s.totalQuestions ??
                viewingCbt?.totalPossibleMarks ??
                100;
              const pct =
                typeof s.percentage === "number"
                  ? s.percentage
                  : total > 0
                    ? Math.round(((s.score ?? 0) / total) * 100)
                    : 0;
              const pctColor =
                pct >= 70
                  ? "text-emerald-600 dark:text-emerald-400"
                  : pct >= 50
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-rose-600 dark:text-rose-400";
              const name =
                s.studentName || s.student?.user?.fullName || "Student";

              return (
                <div
                  key={s.id || idx}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 text-center font-extrabold text-slate-500">
                      #{idx + 1}
                    </span>
                    <UserAvatar
                      avatarUrl={s.avatarUrl || s.student?.user?.avatarUrl}
                      name={name}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="font-bold truncate">{name}</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {s.matricOrAdmissionNo || "—"}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`font-extrabold text-sm ${pctColor}`}>
                      {pct}%
                    </p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {s.score ?? 0}/{total}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ModalDialog>
    </div>
  );
}
