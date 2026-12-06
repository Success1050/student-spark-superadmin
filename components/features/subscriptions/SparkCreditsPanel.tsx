"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Coins, Gift, Plus, Power, Save, Trash2 } from "lucide-react";
import { creditsApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { useCreditSettings, useCreditSummary } from "@/hooks/useSuperAdminQueries";
import type { CreditActionKey, CreditSettings } from "@/lib/types/super-admin";
import { formatDateTime, formatNaira } from "@/lib/utils/format";
import { confirmDialog } from "@/lib/utils/confirm";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTableSkeleton, ErrorState } from "@/components/ui/DataState";

const SUMMARY_DAYS = 30;
const MAX_PACKS = 8; // backend keeps at most 8 packs

const inputCls =
  "w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5";

interface PackRow {
  rowKey: string;
  id?: string;
  credits: string;
  priceNaira: string;
  label: string;
  badge: string;
}

let rowSeq = 0;
const nextRowKey = () => `row-${++rowSeq}`;

function toRows(settings: CreditSettings): PackRow[] {
  return settings.packs.map((p) => ({
    rowKey: nextRowKey(),
    id: p.id,
    credits: String(p.credits),
    priceNaira: String(p.priceNaira),
    label: p.label || "",
    badge: p.badge || "",
  }));
}

function toCostDraft(settings: CreditSettings): Record<string, string> {
  return Object.fromEntries(
    settings.actions.map((a) => [a.key, String(settings.costs[a.key] ?? 1)]),
  );
}

const isInt = (v: string, min: number, max: number) => {
  const n = Number(v);
  return v.trim() !== "" && Number.isInteger(n) && n >= min && n <= max;
};

/** Spark Credits: prepaid top-ups that let users continue past daily plan limits. */
export function SparkCreditsPanel() {
  const settingsQuery = useCreditSettings();
  const summaryQuery = useCreditSummary(SUMMARY_DAYS);
  const settings = settingsQuery.data;
  const summary = summaryQuery.data;

  return (
    <div className="space-y-5 text-xs">
      <div className="rounded-2xl border border-amber-200/70 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-500/10 p-4 text-amber-900 dark:text-amber-100">
        <p className="font-bold">What are Spark Credits?</p>
        <p className="mt-0.5">
          Users buy small credit packs to keep going after they reach a daily limit (for example
          one more AI quiz or a game hint). Plans stay the main product; credits are a
          pay-as-you-go top-up.
        </p>
      </div>

      {/* Stat tiles */}
      <div>
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Last {SUMMARY_DAYS} days
        </p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[
            { label: "Revenue", value: summary ? formatNaira(summary.revenueNaira) : "—" },
            { label: "Purchases", value: summary ? summary.purchases.toLocaleString() : "—" },
            { label: "Credits sold", value: summary ? summary.creditsSold.toLocaleString() : "—" },
            { label: "Credits spent", value: summary ? summary.creditsSpent.toLocaleString() : "—" },
            {
              label: "Unspent (all users)",
              value: summary ? summary.creditsOutstanding.toLocaleString() : "—",
            },
          ].map((tile) => (
            <div
              key={tile.label}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"
            >
              <p className="text-[11px] font-semibold text-slate-500">{tile.label}</p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">
                {summaryQuery.isLoading ? "…" : tile.value}
              </p>
            </div>
          ))}
        </div>
        {summary && summary.spentByAction.length > 0 && (
          <p className="mt-2 text-[11px] text-slate-500">
            Spent on:{" "}
            {summary.spentByAction
              .map((a) => `${a.label} (${a.credits.toLocaleString()})`)
              .join(" · ")}
          </p>
        )}
      </div>

      {/* Recent purchases */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Recent Spark Credit Purchases (Last {SUMMARY_DAYS} days)
          </h3>
          <span className="text-[11px] font-semibold text-slate-500">
            {summary ? `${(summary.recentPurchases ?? []).length} shown` : "—"}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Buyer</th>
                <th className="px-4 py-2.5">Pack / Note</th>
                <th className="px-4 py-2.5 text-right">Credits</th>
                <th className="px-4 py-2.5">Reference</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
                <th className="px-4 py-2.5">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(summary?.recentPurchases ?? []).map((tx) => (
                <tr key={tx.id}>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {tx.userName}
                    </div>
                    {tx.userEmail && (
                      <div className="text-[11px] text-slate-500">{tx.userEmail}</div>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                    {tx.note || tx.packId || `${tx.credits} credits`}
                  </td>
                  <td className="px-4 py-2.5 text-right font-bold tabular-nums text-amber-600 dark:text-amber-400">
                    +{tx.credits.toLocaleString()} cr
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                    {tx.reference || "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right font-bold tabular-nums text-emerald-600">
                    {formatNaira(tx.amountNaira)}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">
                    {formatDateTime(tx.createdAt)}
                  </td>
                </tr>
              ))}
              {!summaryQuery.isLoading && (summary?.recentPurchases ?? []).length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No credit pack purchases recorded in the last {SUMMARY_DAYS} days yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {settingsQuery.isError && !settings ? (
        <ErrorState
          title="Couldn't load Spark Credits settings"
          error={settingsQuery.error}
          onRetry={() => void settingsQuery.refetch()}
        />
      ) : !settings ? (
        <DataTableSkeleton rows={4} />
      ) : (
        <CreditSettingsEditor
          key={JSON.stringify({ p: settings.packs, c: settings.costs })}
          settings={settings}
        />
      )}

      <GiftCreditsForm />
    </div>
  );
}

function CreditSettingsEditor({ settings }: { settings: CreditSettings }) {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<PackRow[]>(() => toRows(settings));
  const [costs, setCosts] = useState<Record<string, string>>(() => toCostDraft(settings));
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["sa", "credits"] });

  const updateRow = (rowKey: string, patch: Partial<PackRow>) =>
    setRows((prev) => prev.map((r) => (r.rowKey === rowKey ? { ...r, ...patch } : r)));

  const toggleEnabled = async () => {
    const next = !settings.enabled;
    const confirmed = await confirmDialog({
      title: next ? "Turn Spark Credits ON?" : "Turn Spark Credits OFF?",
      message: next
        ? "Turn Spark Credits ON? Users will be able to buy credit packs and spend them past daily limits."
        : "Turn Spark Credits OFF? Users won't be able to buy or spend credits until you switch them back on.",
      confirmLabel: next ? "Turn ON" : "Turn OFF",
      variant: next ? "primary" : "warning",
    });
    if (!confirmed) return;
    setToggling(true);
    try {
      await creditsApi.updateSettings({ enabled: next });
      toast.success(`Spark Credits ${next ? "switched on" : "switched off"}.`);
      refresh();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setToggling(false);
    }
  };

  const save = async () => {
    if (rows.length === 0) {
      toast.error("Add at least one credit pack.");
      return;
    }
    for (const r of rows) {
      if (!isInt(r.credits, 1, 100_000)) {
        toast.error("Each pack needs a whole number of credits (1 to 100,000).");
        return;
      }
      if (!isInt(r.priceNaira, 50, 1_000_000)) {
        toast.error("Each pack price must be a whole naira amount from ₦50 to ₦1,000,000.");
        return;
      }
    }
    for (const a of settings.actions) {
      if (!isInt(costs[a.key] ?? "", 1, 100)) {
        toast.error(`Cost for "${a.label}" must be a whole number from 1 to 100.`);
        return;
      }
    }

    setSaving(true);
    try {
      await creditsApi.updateSettings({
        packs: rows.map((r) => ({
          id: r.id || "",
          credits: Number(r.credits),
          priceNaira: Number(r.priceNaira),
          label: r.label.trim() || `${r.credits} credits`,
          badge: r.badge.trim() || undefined,
        })),
        costs: Object.fromEntries(
          settings.actions.map((a) => [a.key, Number(costs[a.key])]),
        ) as Record<CreditActionKey, number>,
      });
      toast.success("Spark Credits packs and costs saved.");
      refresh();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* On / off */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex items-center gap-2">
          <Coins className="h-4 w-4 text-amber-500" />
          <span className="text-sm font-bold text-slate-900 dark:text-white">Spark Credits</span>
          <StatusBadge
            label={settings.enabled ? "ON" : "OFF"}
            tone={settings.enabled ? "emerald" : "slate"}
          />
        </div>
        <button
          type="button"
          disabled={toggling}
          onClick={toggleEnabled}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-bold text-white shadow-xs disabled:opacity-60 cursor-pointer ${
            settings.enabled ? "bg-slate-600 hover:bg-slate-500" : "bg-emerald-600 hover:bg-emerald-500"
          }`}
        >
          <Power className="h-3.5 w-3.5" />
          {settings.enabled ? "Turn off" : "Turn on"}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* Packs */}
        <div className="xl:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Credit packs</h3>
              <p className="text-slate-500">What users can buy. Shown cheapest first.</p>
            </div>
            <button
              type="button"
              disabled={rows.length >= MAX_PACKS}
              onClick={() =>
                setRows((prev) => [
                  ...prev,
                  { rowKey: nextRowKey(), credits: "", priceNaira: "", label: "", badge: "" },
                ])
              }
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add pack
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left">
              <thead className="text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="px-1.5 py-1.5">Credits</th>
                  <th className="px-1.5 py-1.5">Price (₦)</th>
                  <th className="px-1.5 py-1.5">Label</th>
                  <th className="px-1.5 py-1.5">Badge</th>
                  <th className="px-1.5 py-1.5">Per credit</th>
                  <th className="px-1.5 py-1.5" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const c = Number(r.credits);
                  const p = Number(r.priceNaira);
                  const perCredit = c > 0 && p > 0 ? p / c : null;
                  return (
                    <tr key={r.rowKey}>
                      <td className="px-1.5 py-1 w-24">
                        <input
                          type="number"
                          min={1}
                          value={r.credits}
                          onChange={(e) => updateRow(r.rowKey, { credits: e.target.value })}
                          className={`${inputCls} tabular-nums`}
                        />
                      </td>
                      <td className="px-1.5 py-1 w-28">
                        <input
                          type="number"
                          min={50}
                          value={r.priceNaira}
                          onChange={(e) => updateRow(r.rowKey, { priceNaira: e.target.value })}
                          className={`${inputCls} tabular-nums`}
                        />
                      </td>
                      <td className="px-1.5 py-1">
                        <input
                          maxLength={30}
                          value={r.label}
                          onChange={(e) => updateRow(r.rowKey, { label: e.target.value })}
                          placeholder="e.g. Scholar"
                          className={inputCls}
                        />
                      </td>
                      <td className="px-1.5 py-1 w-28">
                        <input
                          maxLength={20}
                          value={r.badge}
                          onChange={(e) => updateRow(r.rowKey, { badge: e.target.value })}
                          placeholder="optional"
                          className={inputCls}
                        />
                      </td>
                      <td className="px-1.5 py-1 whitespace-nowrap tabular-nums text-slate-500">
                        {perCredit === null
                          ? "—"
                          : `₦${perCredit.toLocaleString("en-NG", { maximumFractionDigits: 2 })} per credit`}
                      </td>
                      <td className="px-1.5 py-1 text-right">
                        <button
                          type="button"
                          disabled={rows.length <= 1}
                          onClick={() => setRows((prev) => prev.filter((x) => x.rowKey !== r.rowKey))}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-600 disabled:opacity-40 cursor-pointer"
                          title="Remove pack"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Costs */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Cost per action</h3>
            <p className="text-slate-500">Credits used each time, once the daily limit is reached.</p>
          </div>
          <div className="space-y-1.5">
            {settings.actions.map((a) => (
              <label key={a.key} className="flex items-center justify-between gap-3">
                <span className="text-slate-700 dark:text-slate-300">{a.label}</span>
                <span className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={costs[a.key] ?? ""}
                    onChange={(e) => setCosts((prev) => ({ ...prev, [a.key]: e.target.value }))}
                    className={`${inputCls} w-20 text-right tabular-nums`}
                  />
                  <span className="text-slate-400">cr</span>
                </span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving}
          onClick={save}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
        >
          <Save className="h-4 w-4" />
          {saving ? "Saving…" : "Save packs & costs"}
        </button>
      </div>
    </div>
  );
}

function GiftCreditsForm() {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [credits, setCredits] = useState("10");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(credits);
    if (!email.trim()) {
      toast.error("Enter the user's email.");
      return;
    }
    if (!Number.isInteger(n) || n === 0) {
      toast.error("Credits must be a whole number (use a negative number to remove).");
      return;
    }
    setBusy(true);
    try {
      const res = await creditsApi.grant({
        email: email.trim(),
        credits: n,
        note: note.trim() || undefined,
      });
      toast.success(
        `${res.delta >= 0 ? "Gave" : "Removed"} ${Math.abs(res.delta)} credits. New balance: ${res.balance}.`,
      );
      setNote("");
      void queryClient.invalidateQueries({ queryKey: ["sa", "credits"] });
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
    >
      <div className="flex items-center gap-2">
        <Gift className="h-4 w-4 text-emerald-500" />
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Gift credits</h3>
        <span className="text-slate-500">Use a negative number to take credits away.</span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr_2fr_auto] sm:items-end">
        <div>
          <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
            User email
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="student@example.com"
            className={inputCls}
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Credits
          </label>
          <input
            type="number"
            value={credits}
            onChange={(e) => setCredits(e.target.value)}
            className={`${inputCls} tabular-nums`}
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Note (optional)
          </label>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Sorry for the outage"
            className={inputCls}
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
        >
          {busy ? "Saving…" : "Apply"}
        </button>
      </div>
    </form>
  );
}
