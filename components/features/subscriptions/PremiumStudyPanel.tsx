"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { GraduationCap, RotateCcw, Save } from "lucide-react";
import { premiumStudyApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import {
  saKeys,
  useBillingEnforcement,
  useCreditSettings,
  usePremiumStudyRules,
} from "@/hooks/useSuperAdminQueries";
import type {
  PremiumStudyRule,
  PremiumStudyRulesResponse,
} from "@/lib/types/super-admin";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTableSkeleton, ErrorState } from "@/components/ui/DataState";

const MAX_DAILY = 10_000; // backend clamps to -1..10,000

const TIERS: { field: keyof PremiumStudyRule; label: string }[] = [
  { field: "freeDaily", label: "Free / day" },
  { field: "premiumDaily", label: "Premium Scholar / day" },
  { field: "proDaily", label: "Pro Scholar / day" },
];

type DraftRow = Record<keyof PremiumStudyRule, string>;
type Draft = Record<string, DraftRow>;

const inputCls =
  "w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-right tabular-nums disabled:opacity-40";

function toDraft(data: PremiumStudyRulesResponse): Draft {
  return Object.fromEntries(
    data.features.map((f) => {
      const r = data.rules[f.key];
      return [
        f.key,
        {
          freeDaily: String(r?.freeDaily ?? 0),
          premiumDaily: String(r?.premiumDaily ?? 0),
          proDaily: String(r?.proDaily ?? 0),
        },
      ];
    }),
  );
}

const isValidDaily = (v: string) => {
  const n = Number(v);
  return v.trim() !== "" && Number.isInteger(n) && n >= -1 && n <= MAX_DAILY;
};

/** Premium study: daily allowances per personal plan tier (never included in school plans). */
export function PremiumStudyPanel({ onEditCosts }: { onEditCosts?: () => void }) {
  const rulesQuery = usePremiumStudyRules();
  const { data: enforcement } = useBillingEnforcement();
  const data = rulesQuery.data;
  const freeLaunch = enforcement ? !enforcement.enforceIndependentSubscriptions : false;

  return (
    <div className="space-y-5 text-xs">
      <div className="rounded-2xl border border-violet-200/70 dark:border-violet-500/30 bg-violet-50/50 dark:bg-violet-500/10 p-4 text-violet-900 dark:text-violet-100">
        <p className="font-bold">How premium study features work</p>
        <p className="mt-0.5">
          Premium study features are <strong>NOT</strong> included in school plans. Students use
          them with their own plan (Premium Scholar / Pro Scholar) or Spark Credits once the daily
          allowance is used. &lsquo;Free&rsquo; = anyone without a personal paid plan, including
          school students. While FREE LAUNCH MODE is on for independent learners, these are
          unlimited for everyone.
        </p>
        {freeLaunch && (
          <p className="mt-2 inline-flex items-center gap-2 font-semibold">
            <StatusBadge label="FREE LAUNCH MODE" tone="emerald" />
            Independent learners are in Free Launch Mode right now, so these limits are not
            applied yet.
          </p>
        )}
      </div>

      {rulesQuery.isError && !data ? (
        <ErrorState
          title="Couldn't load premium study rules"
          error={rulesQuery.error}
          onRetry={() => void rulesQuery.refetch()}
        />
      ) : !data ? (
        <DataTableSkeleton rows={6} />
      ) : (
        <PremiumStudyEditor
          key={JSON.stringify(data.rules)}
          data={data}
          onEditCosts={onEditCosts}
        />
      )}
    </div>
  );
}

function PremiumStudyEditor({
  data,
  onEditCosts,
}: {
  data: PremiumStudyRulesResponse;
  onEditCosts?: () => void;
}) {
  const queryClient = useQueryClient();
  const creditQuery = useCreditSettings();
  const initial = useMemo(() => toDraft(data), [data]);
  const [draft, setDraft] = useState<Draft>(initial);
  const [saving, setSaving] = useState(false);

  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  const setCell = (feature: string, field: keyof PremiumStudyRule, value: string) =>
    setDraft((prev) => ({ ...prev, [feature]: { ...prev[feature], [field]: value } }));

  const toggleUnlimited = (feature: string, field: keyof PremiumStudyRule, on: boolean) => {
    if (on) {
      setCell(feature, field, "-1");
    } else {
      const loaded = initial[feature]?.[field];
      setCell(feature, field, loaded && loaded !== "-1" ? loaded : "0");
    }
  };

  const creditCost = (key: string): string => {
    if (creditQuery.isLoading) return "…";
    const cost = (creditQuery.data?.costs as Record<string, number> | undefined)?.[key];
    return typeof cost === "number" ? `${cost} cr` : "—";
  };

  const save = async () => {
    for (const f of data.features) {
      for (const t of TIERS) {
        if (!isValidDaily(draft[f.key]?.[t.field] ?? "")) {
          toast.error(
            `"${f.label}" ${t.label}: enter a whole number from -1 (unlimited) to ${MAX_DAILY.toLocaleString()}.`,
          );
          return;
        }
      }
    }

    setSaving(true);
    try {
      const rules: Record<string, PremiumStudyRule> = Object.fromEntries(
        data.features.map((f) => [
          f.key,
          {
            freeDaily: Number(draft[f.key].freeDaily),
            premiumDaily: Number(draft[f.key].premiumDaily),
            proDaily: Number(draft[f.key].proDaily),
          },
        ]),
      );
      const res = await premiumStudyApi.updateRules(rules);
      queryClient.setQueryData(saKeys.premiumStudyRules(), res);
      toast.success("Premium study daily allowances saved.");
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <GraduationCap className="mt-0.5 h-4 w-4 text-violet-500" />
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Daily allowance per plan
            </h3>
            <p className="text-slate-500">
              Uses per day before Spark Credits are needed. <strong>-1 = unlimited</strong>, 0 =
              credits only.
            </p>
          </div>
        </div>
        {onEditCosts && (
          <button
            type="button"
            onClick={onEditCosts}
            className="font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
          >
            Edit credit costs in Spark Credits →
          </button>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left">
          <thead className="text-[10px] uppercase text-slate-500">
            <tr>
              <th className="px-1.5 py-1.5">Feature</th>
              {TIERS.map((t) => (
                <th key={t.field} className="px-1.5 py-1.5">
                  {t.label}
                </th>
              ))}
              <th className="px-1.5 py-1.5">Credit cost</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.features.map((f) => (
              <tr key={f.key}>
                <td className="px-1.5 py-2">
                  <p className="font-semibold text-slate-900 dark:text-white">{f.label}</p>
                  <p className="font-mono text-[10px] text-slate-400">{f.key}</p>
                </td>
                {TIERS.map((t) => {
                  const value = draft[f.key]?.[t.field] ?? "";
                  const unlimited = value.trim() === "-1";
                  const invalid = !isValidDaily(value);
                  return (
                    <td key={t.field} className="px-1.5 py-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={-1}
                          max={MAX_DAILY}
                          step={1}
                          disabled={unlimited}
                          value={unlimited ? "" : value}
                          placeholder={unlimited ? "∞" : ""}
                          onChange={(e) => setCell(f.key, t.field, e.target.value)}
                          aria-label={`${f.label} ${t.label}`}
                          className={`${inputCls} ${
                            invalid ? "border-rose-400 dark:border-rose-600" : ""
                          }`}
                        />
                        <label className="inline-flex items-center gap-1 text-slate-500 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={unlimited}
                            onChange={(e) => toggleUnlimited(f.key, t.field, e.target.checked)}
                          />
                          Unlimited
                        </label>
                      </div>
                    </td>
                  );
                })}
                <td className="px-1.5 py-2 whitespace-nowrap">
                  <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                    {creditCost(f.key)}
                  </span>
                  {onEditCosts ? (
                    <button
                      type="button"
                      onClick={onEditCosts}
                      className="ml-2 text-[10px] text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      edit in Spark Credits
                    </button>
                  ) : (
                    <span className="ml-2 text-[10px] text-slate-400">edit in Spark Credits</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data.note && <p className="text-[11px] text-slate-500">{data.note}</p>}

      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          disabled={!dirty || saving}
          onClick={() => setDraft(initial)}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 px-4 py-2.5 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
          Reset to loaded
        </button>
        <button
          type="button"
          disabled={!dirty || saving}
          onClick={save}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
        >
          <Save className="h-4 w-4" />
          {saving ? "Saving…" : "Save allowances"}
        </button>
      </div>
    </div>
  );
}
