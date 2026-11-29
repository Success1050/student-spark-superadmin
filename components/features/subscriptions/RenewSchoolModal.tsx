"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { subscriptionsApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { useTierQuote } from "@/hooks/useSuperAdminQueries";
import type { SubscriptionTier } from "@/lib/types/super-admin";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { QuoteSummary, isPerStudentTier, perTermPriceLabel } from "./QuoteSummary";

export interface RenewableSchool {
  id: string;
  name: string;
  schoolCode?: string;
  billingCycle?: string | null;
  tierId?: string | null;
  tier?: Partial<SubscriptionTier> | null;
}

type RenewCycle = "monthly" | "yearly" | "termly";

const inputCls =
  "w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2";

/**
 * Renew one school with a live price quote. Mount with `key={school.id}` so the form resets
 * for each school.
 */
export function RenewSchoolModal({
  school,
  onClose,
}: {
  school: RenewableSchool | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const tierId = school?.tier?.id || school?.tierId || undefined;
  const perStudent = isPerStudentTier(school?.tier);

  const [cycle, setCycle] = useState<RenewCycle>(() =>
    perStudent
      ? "termly"
      : school?.billingCycle === "yearly" || school?.billingCycle === "termly"
        ? school.billingCycle
        : "monthly",
  );
  const [terms, setTerms] = useState(1);
  /** null = use the quoted amount. */
  const [amountOverride, setAmountOverride] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const quoteQuery = useTierQuote(
    tierId,
    { schoolId: school?.id, terms: cycle === "termly" ? terms : 1, billingCycle: cycle },
    Boolean(school),
  );
  const quote = quoteQuery.data;
  const amountValue = amountOverride ?? (quote ? String(quote.amountNaira) : "");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!school) return;
    setSaving(true);
    try {
      const res = await subscriptionsApi.renew(school.id, {
        billingCycle: cycle,
        terms: cycle === "termly" ? terms : undefined,
        durationDays: cycle === "termly" ? undefined : cycle === "yearly" ? 365 : 30,
        amountPaidNaira: amountValue.trim() === "" ? undefined : Number(amountValue),
        notes: notes.trim() || undefined,
      });
      toast.success(res.message || `Renewed ${school.name}.`);
      void queryClient.invalidateQueries({ queryKey: ["sa", "subscriptions"] });
      void queryClient.invalidateQueries({ queryKey: ["sa", "institutions"] });
      onClose();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={Boolean(school)}
      onClose={onClose}
      title={`Renew · ${school?.name ?? ""}`}
      subtitle={
        school?.tier?.name
          ? `Plan: ${school.tier.name}${perStudent && school.tier ? ` (${perTermPriceLabel(school.tier)})` : ""}`
          : undefined
      }
    >
      <form onSubmit={submit} className="space-y-4 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Billing cycle
            </label>
            <select
              value={cycle}
              onChange={(e) => {
                setCycle(e.target.value as RenewCycle);
                setAmountOverride(null);
              }}
              className={inputCls}
            >
              <option value="termly">Termly (per term)</option>
              <option value="monthly">Monthly (+30 days)</option>
              <option value="yearly">Yearly (+365 days)</option>
            </select>
          </div>
          {cycle === "termly" ? (
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Number of terms
              </label>
              <select
                value={terms}
                onChange={(e) => {
                  setTerms(Number(e.target.value));
                  setAmountOverride(null);
                }}
                className={inputCls}
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} term{n === 1 ? "" : "s"}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex items-end pb-2 text-slate-500">
              Adds {cycle === "yearly" ? "365" : "30"} days to the current end date.
            </div>
          )}
        </div>

        {tierId && (
          <QuoteSummary quote={quote} loading={quoteQuery.isLoading} error={quoteQuery.isError} />
        )}

        <div>
          <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Amount paid (₦)
          </label>
          <input
            type="number"
            min={0}
            value={amountValue}
            onChange={(e) => setAmountOverride(e.target.value)}
            placeholder="Leave blank to use the plan price"
            className={`${inputCls} tabular-nums`}
          />
          <p className="mt-1 text-[11px] text-slate-400">
            Filled in from the quote. Change it if the school paid a different amount.
          </p>
        </div>

        <div>
          <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Notes (optional)
          </label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Paid by bank transfer"
            className={inputCls}
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
          >
            {saving ? "Renewing…" : "Renew subscription"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
