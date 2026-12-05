"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RotateCcw, Save, UserRound } from "lucide-react";
import {
  personalCoverageAdminApi,
  type PersonalCoverageModeSA,
} from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { DataTableSkeleton, ErrorState } from "@/components/ui/DataState";

const MODES: { key: PersonalCoverageModeSA; label: string; help: string }[] = [
  {
    key: "school_or_personal",
    label: "School plan or personal",
    help: "Schools whose plan includes it give it to their students as a bonus. Other students unlock it with their own plan or credits.",
  },
  {
    key: "personal_only",
    label: "Personal only",
    help: "Never part of school plans. Every student unlocks it with their own plan or credits, even at a paying school.",
  },
];

/**
 * Who pays for student features that don't need the school to do anything (chats, public e-library,
 * games, AI tools, olympiads). School features like report cards and attendance always follow the
 * school's plan.
 */
export function PersonalCoveragePanel() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["sa", "personal-coverage"], queryFn: () => personalCoverageAdminApi.get() });
  const [edits, setEdits] = useState<Record<string, PersonalCoverageModeSA> | null>(null);
  const [saving, setSaving] = useState(false);
  const draft = edits ?? query.data?.config ?? null;

  if (query.isLoading) return <DataTableSkeleton rows={3} />;
  if (query.isError || !query.data || !draft) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  const { features, defaults, config } = query.data;
  const dirty = JSON.stringify(draft) !== JSON.stringify(config);

  const save = async () => {
    setSaving(true);
    try {
      const res = await personalCoverageAdminApi.save(draft);
      qc.setQueryData(["sa", "personal-coverage"], res);
      setEdits(null);
      toast.success("Saved. Students see the change within a minute.");
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-2xl border border-emerald-200/70 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/10 p-4 text-emerald-900 dark:text-emerald-100">
        <p className="inline-flex items-center gap-2 font-bold">
          <UserRound className="h-4 w-4" /> Who pays for student features
        </p>
        <p className="mt-1">
          These features don&apos;t need the school to do anything, so a student can always unlock them on their own:
          with their personal plan (its modules and daily limits) or Spark Credits. Choose whether a school&apos;s plan can
          also include them as a bonus for its students. Menus stay open either way; locked actions offer the
          student&apos;s own plan. Report cards, attendance, CBT, fees and other school features always follow the
          school&apos;s plan.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => setEdits({ ...defaults })}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 font-bold cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </button>
        <button
          type="button"
          disabled={!dirty || saving}
          onClick={() => void save()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save"}
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
        {features.map((f) => {
          const mode = draft[f.key] ?? "school_or_personal";
          return (
            <div key={f.key} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-sm font-extrabold">{f.label}</p>
                <p className="mt-0.5 text-slate-500">{MODES.find((m) => m.key === mode)?.help}</p>
              </div>
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5">
                {MODES.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setEdits({ ...draft, [f.key]: m.key })}
                    className={`rounded-lg px-3 py-1.5 font-bold cursor-pointer ${
                      mode === m.key
                        ? "bg-indigo-600 text-white"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
