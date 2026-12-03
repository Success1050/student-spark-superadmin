"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BookOpen, CalendarDays, FileText, GraduationCap, Library, Newspaper, Pencil, Plus, Timer, Zap } from "lucide-react";
import {
  examCountdownText,
  formatMinutes,
  readinessTone,
  studyHubApi,
  StudySubjectSummary,
  webLinks,
} from "@/lib/api/study-hub.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { confirmDialog } from "@/lib/utils/confirm";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { EmptyState } from "@/components/ui/DataState";

const SWATCHES = ["#6366f1", "#ec4899", "#10b981", "#f59e0b", "#0ea5e9", "#ef4444", "#8b5cf6", "#14b8a6"];
const GOAL_PRESETS = [60, 120, 180, 300, 420];

interface FormState {
  id?: string;
  name: string;
  nameLocked: boolean;
  examDate: string;
  goal: string;
  color: string | null;
}

export default function SubjectsPage() {
  const qc = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["web", "study-hub", "subjects"],
    queryFn: () => studyHubApi.subjects(),
  });
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);

  const subjects = data?.subjects ?? [];
  const withExam = subjects.filter((s) => s.daysToExam !== null);
  const practised = subjects.filter((s) => s.practised);
  const avgReadiness = practised.length ? Math.round(practised.reduce((t, s) => t + s.readiness, 0) / practised.length) : null;

  const refresh = () => void qc.invalidateQueries({ queryKey: ["web", "study-hub"] });

  const openNew = () => setForm({ name: "", nameLocked: false, examDate: "", goal: "", color: SWATCHES[0] });
  const openEdit = (s: StudySubjectSummary) =>
    setForm({
      id: s.savedId || undefined,
      name: s.name,
      nameLocked: !s.saved,
      examDate: s.examDateSource === "saved" && s.examDate ? s.examDate.slice(0, 10) : "",
      goal: s.weeklyGoalMinutes ? String(s.weeklyGoalMinutes) : "",
      color: s.color,
    });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const name = form.name.trim();
    if (name.length < 2) return toast.error("Enter a subject name.");
    const goal = form.goal.trim() ? Number(form.goal) : null;
    if (goal !== null && (!Number.isFinite(goal) || goal < 15 || goal > 3000)) {
      return toast.error("Weekly goal must be between 15 and 3000 minutes.");
    }
    setSaving(true);
    try {
      await studyHubApi.saveSubject({ id: form.id, name, examDate: form.examDate || null, weeklyGoalMinutes: goal, color: form.color });
      toast.success("Subject saved");
      setForm(null);
      refresh();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const removeSaved = async () => {
    if (!form?.id) return;
    const confirmed = await confirmDialog({
      title: "Remove Saved Subject?",
      message:
        "Remove this saved subject? Your exam date and weekly goal will be removed. Practice history stays.",
      confirmLabel: "Remove",
      variant: "danger",
    });
    if (!confirmed) return;
    setSaving(true);
    try {
      await studyHubApi.deleteSubject(form.id);
      toast.success("Subject removed");
      setForm(null);
      refresh();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/app"
        eyebrow="Study Core"
        title="My Subjects"
        subtitle="Readiness, exam countdown, weekly focus time and weak topics for every subject you study."
        actions={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Add subject
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard title="Subjects" value={subjects.length} icon={Library} accent="indigo" />
        <KpiCard title="Focus this week" value={formatMinutes(data?.totalFocusMinutesThisWeek ?? 0)} icon={Timer} accent="cyan" />
        <KpiCard title="Avg readiness" value={avgReadiness === null ? "—" : `${avgReadiness}%`} icon={GraduationCap} accent="emerald" />
        <KpiCard title="Upcoming exams" value={withExam.length} icon={CalendarDays} accent="amber" />
      </div>

      {isLoading && !data ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500">
          Loading your subjects...
        </div>
      ) : isError && !data ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 p-6 text-center text-xs">
          <p className="font-bold text-rose-700">{extractWebApiError(error)}</p>
          <button type="button" onClick={() => void refetch()} className="mt-2 font-bold text-indigo-600 cursor-pointer">
            Try again
          </button>
        </div>
      ) : subjects.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No subjects yet"
          description="Add the subjects you are studying. We will track readiness, exam countdown and weekly focus time for each one."
          action={
            <button type="button" onClick={openNew} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer">
              Add a subject
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {subjects.map((s) => (
            <SubjectCard key={s.subjectKey} s={s} onEdit={() => openEdit(s)} />
          ))}
        </div>
      )}

      <ModalDialog open={Boolean(form)} onClose={() => setForm(null)} title={form?.id || form?.nameLocked ? "Edit subject" : "Add subject"}>
        {form && (
          <form onSubmit={submit} className="space-y-4 text-xs">
            <label className="block space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">Subject name</span>
              <input
                value={form.name}
                disabled={form.nameLocked}
                maxLength={60}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Biology or BIO101"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 disabled:opacity-60"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">Exam date (optional)</span>
              <input
                type="date"
                value={form.examDate}
                onChange={(e) => setForm({ ...form, examDate: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </label>
            <div className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">Weekly focus goal</span>
              <div className="flex flex-wrap gap-2">
                {GOAL_PRESETS.map((m) => {
                  const on = form.goal === String(m);
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setForm({ ...form, goal: on ? "" : String(m) })}
                      className={`rounded-lg border px-3 py-1.5 font-bold cursor-pointer ${on ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" : "border-slate-200 dark:border-slate-700"}`}
                    >
                      {formatMinutes(m)}
                    </button>
                  );
                })}
              </div>
              <input
                inputMode="numeric"
                value={form.goal}
                onChange={(e) => setForm({ ...form, goal: e.target.value.replace(/[^0-9]/g, "").slice(0, 4) })}
                placeholder="Minutes per week (leave empty to use our suggestion)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">Color</span>
              <div className="flex flex-wrap gap-2">
                {SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Color ${c}`}
                    onClick={() => setForm({ ...form, color: c })}
                    className={`h-7 w-7 rounded-full border-2 cursor-pointer ${form.color === c ? "border-slate-900 dark:border-white" : "border-transparent"}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={saving} className="flex-1 rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer disabled:opacity-60">
                {saving ? "Saving..." : "Save"}
              </button>
              {form.id ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void removeSaved()}
                  className="rounded-xl border border-rose-200 px-4 py-2.5 font-bold text-rose-600 cursor-pointer"
                >
                  Remove
                </button>
              ) : null}
            </div>
          </form>
        )}
      </ModalDialog>
    </div>
  );
}

function SubjectCard({ s, onEdit }: { s: StudySubjectSummary; onEdit: () => void }) {
  const tone = readinessTone(s.readiness);
  const countdown = examCountdownText(s.daysToExam);
  const focusPct = s.suggestedWeeklyMinutes > 0 ? Math.min(100, (s.focusMinutesThisWeek / s.suggestedWeeklyMinutes) * 100) : 0;
  const accent = s.color || "#6366f1";
  return (
    <div
      className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs text-xs"
      style={{ borderLeftWidth: 4, borderLeftColor: accent }}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Link href={webLinks.subject(s.subjectKey)} className="flex items-center gap-2 hover:text-indigo-600">
            <span className="truncate text-sm font-extrabold">{s.name}</span>
            {s.examCode ? (
              <span className="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold" style={{ backgroundColor: `${accent}22`, color: accent }}>
                {s.examCode}
              </span>
            ) : null}
          </Link>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {s.topicsTotal ? `${s.topicsPractised}/${s.topicsTotal}` : s.topicsPractised} topics practised
          </p>
        </div>
        {countdown ? (
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-extrabold ${s.daysToExam !== null && s.daysToExam < 14 ? "bg-rose-50 text-rose-700 dark:bg-rose-500/15" : "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"}`}
          >
            <CalendarDays className="h-3 w-3" /> {countdown}
          </span>
        ) : null}
        <button type="button" onClick={onEdit} aria-label={`Edit ${s.name}`} className="rounded-lg p-1 text-slate-400 hover:text-indigo-600 cursor-pointer">
          <Pencil className="h-4 w-4" />
        </button>
      </div>

      <div>
        <div className="flex justify-between">
          <span className="font-semibold text-slate-500">Readiness</span>
          <span className={`font-extrabold ${s.practised ? tone.text : "text-slate-400"}`}>{s.practised ? `${s.readiness}%` : "Not practised yet"}</span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${s.readiness}%` }} />
        </div>
      </div>

      <div>
        <div className="flex justify-between">
          <span className="font-semibold text-slate-500">Focus this week {s.goalSource === "saved" ? "(your goal)" : "(suggested)"}</span>
          <span className="font-extrabold">
            {formatMinutes(s.focusMinutesThisWeek)} / {formatMinutes(s.suggestedWeeklyMinutes)}
          </span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div className="h-full rounded-full" style={{ width: `${focusPct}%`, backgroundColor: accent }} />
        </div>
      </div>

      {s.weakest.length > 0 && (
        <div className="space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-2">
          {s.weakest.map((w) => (
            <div key={w.topic} className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{w.topic}</p>
                <p className="text-[11px] text-slate-500">{w.score}% · weak topic</p>
              </div>
              <Link
                href={webLinks.fixIt(w.subjectKey, w.topic)}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 font-bold text-white"
              >
                <Zap className="h-3 w-3" /> Fix it
              </Link>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 pt-1">
        <Link href={webLinks.subject(s.subjectKey)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 font-bold text-slate-600 dark:text-slate-300">
          <FileText className="h-3 w-3 text-indigo-500" /> {s.counts.notes} note{s.counts.notes === 1 ? "" : "s"}
        </Link>
        <Link href={webLinks.subject(s.subjectKey)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 font-bold text-slate-600 dark:text-slate-300">
          <Newspaper className="h-3 w-3 text-indigo-500" /> {s.counts.pastQuestions} past paper{s.counts.pastQuestions === 1 ? "" : "s"}
        </Link>
        {s.links.examTrack ? (
          <Link href={webLinks.examTrack()} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 font-bold text-slate-600 dark:text-slate-300">
            <GraduationCap className="h-3 w-3 text-indigo-500" /> Exam track
          </Link>
        ) : null}
      </div>
    </div>
  );
}
