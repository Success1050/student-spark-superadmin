"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { KeyRound, RotateCcw, Save } from "lucide-react";
import {
  featureGatesAdminApi,
  type FeatureGateConfigSA,
  type GateModeSA,
  type GateRuleSA,
} from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { DataTableSkeleton, ErrorState } from "@/components/ui/DataState";

const AUDIENCES: { key: "independent" | "institution"; label: string }[] = [
  { key: "independent", label: "Independent learners" },
  { key: "institution", label: "School users" },
];

const MODES: { key: GateModeSA; label: string; help: string }[] = [
  { key: "open", label: "Open (free)", help: "Anyone can use it." },
  { key: "plan", label: "Plan only", help: "Free uses first, then a plan is needed. Credits can't pay." },
  { key: "credits", label: "Credits only", help: "Free uses first, then every use costs credits." },
  { key: "plan_or_credits", label: "Plan or credits", help: "Plan = unlimited. Others: free uses, then credits." },
];

/** What I recommend and why, shown next to each feature. */
const ADVICE: Record<string, string> = {
  publish_public:
    "Plan only (Premium). Selling nationwide is a business feature; it makes Premium worth paying for and keeps low-quality uploads down.",
  publish_campus:
    "School users: Plan or credits, with 'School plan counts' ON. Paying schools get it free; others pay ~5 credits. Teachers and admins are never charged for class or campus posts.",
  publish_class: "Open. Class handouts are core school use; charging here hurts adoption.",
  opportunity_apply:
    "Plan or credits with 3 free a day, then 1 credit. Students rarely apply to more than 3 a day, so free users never feel blocked, while heavy job hunters pay or upgrade.",
  partner_invite:
    "Plan or credits with 3 free a day. Invites bring new users to the app, so keep them nearly free; the daily cap only stops spam.",
};

const selectCls =
  "rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-xs";
const numCls =
  "w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-right tabular-nums disabled:opacity-40";

export function FeatureAccessPanel() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["sa", "feature-gates"], queryFn: () => featureGatesAdminApi.get() });
  // Unsaved edits; null = showing what's saved.
  const [edits, setEdits] = useState<FeatureGateConfigSA | null>(null);
  const [saving, setSaving] = useState(false);
  const draft = edits ?? query.data?.config ?? null;

  if (query.isLoading) return <DataTableSkeleton rows={5} />;
  if (query.isError || !query.data || !draft) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  const { features, defaults, config } = query.data;
  const dirty = JSON.stringify(draft) !== JSON.stringify(config);

  const update = (feature: string, audience: "independent" | "institution", patch: Partial<GateRuleSA>) =>
    setEdits({ ...draft, [feature]: { ...draft[feature], [audience]: { ...draft[feature][audience], ...patch } } });

  const save = async () => {
    setSaving(true);
    try {
      const res = await featureGatesAdminApi.save(draft);
      qc.setQueryData(["sa", "feature-gates"], res);
      setEdits(null);
      toast.success("Access rules saved. They apply within 30 seconds.");
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="rounded-2xl border border-indigo-200/70 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-500/10 p-4 text-indigo-900 dark:text-indigo-100">
        <p className="inline-flex items-center gap-2 font-bold">
          <KeyRound className="h-4 w-4" /> Feature access rules
        </p>
        <p className="mt-1">
          Decide, for each feature and audience, whether it is free, needs a plan, costs Spark Credits, or plan-or-credits.
          &ldquo;Free / day&rdquo; uses come first. &ldquo;Plan&rdquo; means the person&apos;s own Premium or Pro plan; for school
          users you can also let an active school plan count. While Free Launch Mode is on, everything here is open.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => setEdits(structuredClone(defaults))}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 font-bold cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Use recommended
        </button>
        <button
          type="button"
          disabled={!dirty || saving}
          onClick={() => void save()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save rules"}
        </button>
      </div>

      {features.map((f) => (
        <div key={f.key} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div>
            <p className="text-sm font-extrabold">{f.label}</p>
            {ADVICE[f.key] ? <p className="mt-0.5 text-slate-500">Recommended: {ADVICE[f.key]}</p> : null}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead className="text-left text-[11px] uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="py-1 pr-3">Audience</th>
                  <th className="py-1 pr-3">Rule</th>
                  <th className="py-1 pr-3">Plan needed</th>
                  <th className="py-1 pr-3 text-right">Free / day</th>
                  <th className="py-1 pr-3 text-right">Credits / use</th>
                  <th className="py-1">School plan counts</th>
                </tr>
              </thead>
              <tbody>
                {AUDIENCES.map((a) => {
                  const r = draft[f.key]?.[a.key];
                  if (!r) return null;
                  const usesPlan = r.mode === "plan" || r.mode === "plan_or_credits";
                  const usesCredits = r.mode === "credits" || r.mode === "plan_or_credits";
                  const open = r.mode === "open";
                  return (
                    <tr key={a.key} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="py-2 pr-3 font-bold">{a.label}</td>
                      <td className="py-2 pr-3">
                        <select
                          value={r.mode}
                          onChange={(e) => update(f.key, a.key, { mode: e.target.value as GateModeSA })}
                          className={selectCls}
                          title={MODES.find((m) => m.key === r.mode)?.help}
                        >
                          {MODES.map((m) => (
                            <option key={m.key} value={m.key}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 pr-3">
                        <select
                          value={r.minPlan}
                          disabled={!usesPlan}
                          onChange={(e) => update(f.key, a.key, { minPlan: e.target.value as "premium" | "pro" })}
                          className={`${selectCls} disabled:opacity-40`}
                        >
                          <option value="premium">Premium or Pro</option>
                          <option value="pro">Pro only</option>
                        </select>
                      </td>
                      <td className="py-2 pr-3 text-right">
                        <input
                          type="number"
                          min={0}
                          max={1000}
                          disabled={open}
                          value={r.freeDaily}
                          onChange={(e) => update(f.key, a.key, { freeDaily: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
                          className={numCls}
                        />
                      </td>
                      <td className="py-2 pr-3 text-right">
                        <input
                          type="number"
                          min={1}
                          max={1000}
                          disabled={!usesCredits}
                          value={r.creditCost}
                          onChange={(e) => update(f.key, a.key, { creditCost: Math.max(1, Math.round(Number(e.target.value) || 1)) })}
                          className={numCls}
                        />
                      </td>
                      <td className="py-2">
                        {a.key === "institution" ? (
                          <label className="inline-flex items-center gap-2">
                            <input
                              type="checkbox"
                              disabled={!usesPlan}
                              checked={r.schoolPlanCounts}
                              onChange={(e) => update(f.key, a.key, { schoolPlanCounts: e.target.checked })}
                            />
                            <span className="text-slate-500">{r.schoolPlanCounts ? "Yes" : "No"}</span>
                          </label>
                        ) : (
                          <span className="text-slate-300">&ndash;</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
