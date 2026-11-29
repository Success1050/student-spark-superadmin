"use client";

import React, { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Layers } from "lucide-react";
import { subscriptionsApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { useModuleCatalog } from "@/hooks/useSuperAdminQueries";
import type {
  InstitutionCategory,
  SubscriptionTier,
  TierPricingModel,
} from "@/lib/types/super-admin";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { formatNaira } from "@/lib/utils/format";

export function TierBuilderModal({
  open,
  tier,
  onClose,
}: {
  open: boolean;
  tier: SubscriptionTier | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: catalogData } = useModuleCatalog();
  const grouped = catalogData?.grouped;

  const isEdit = Boolean(tier);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [institutionCategory, setInstitutionCategory] =
    useState<InstitutionCategory>("TERTIARY");
  const [isDefaultFree, setIsDefaultFree] = useState(false);
  const [monthlyPriceNaira, setMonthlyPriceNaira] = useState(0);
  const [yearlyPriceNaira, setYearlyPriceNaira] = useState(0);
  const [pricingModel, setPricingModel] = useState<TierPricingModel>("FLAT");
  const [pricePerStudentPerTermNaira, setPricePerStudentPerTermNaira] = useState(0);
  const [minBillableStudents, setMinBillableStudents] = useState(0);
  const [maxStudentSeats, setMaxStudentSeats] = useState(1000);
  const [maxStaffSeats, setMaxStaffSeats] = useState(100);
  const [trialDays, setTrialDays] = useState(14);
  const [enabledModules, setEnabledModules] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (tier) {
      setCode(tier.code);
      setName(tier.name);
      setDescription(tier.description || "");
      setInstitutionCategory(tier.institutionCategory);
      setIsDefaultFree(Boolean(tier.isDefaultFree));
      setMonthlyPriceNaira(tier.monthlyPriceNaira);
      setYearlyPriceNaira(tier.yearlyPriceNaira);
      setPricingModel(tier.pricingModel === "PER_STUDENT_TERM" ? "PER_STUDENT_TERM" : "FLAT");
      setPricePerStudentPerTermNaira(tier.pricePerStudentPerTermNaira || 0);
      setMinBillableStudents(tier.minBillableStudents || 0);
      setMaxStudentSeats(tier.maxStudentSeats);
      setMaxStaffSeats(tier.maxStaffSeats || 50);
      setTrialDays(tier.trialDays || 0);
      setEnabledModules(tier.enabledModules || []);
    } else {
      setCode("");
      setName("");
      setDescription("");
      setInstitutionCategory("TERTIARY");
      setIsDefaultFree(false);
      setMonthlyPriceNaira(50000);
      setYearlyPriceNaira(500000);
      setPricingModel("FLAT");
      setPricePerStudentPerTermNaira(500);
      setMinBillableStudents(50);
      setMaxStudentSeats(2000);
      setMaxStaffSeats(150);
      setTrialDays(14);
      setEnabledModules(["CLASS_NOTES", "ATTENDANCE"]);
    }
  }, [tier, open]);

  const toggleModule = (key: string) => {
    setEnabledModules((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const perTerm = pricingModel === "PER_STUDENT_TERM";
  const pricingPayload = {
    pricingModel,
    pricePerStudentPerTermNaira: Number(pricePerStudentPerTermNaira) || 0,
    minBillableStudents: Number(minBillableStudents) || 0,
  };
  // Live example for per-term pricing: 300 students (or the minimum, if higher) for 3 terms.
  const exampleStudents = Math.max(300, Number(minBillableStudents) || 0);
  const exampleYear = exampleStudents * (Number(pricePerStudentPerTermNaira) || 0) * 3;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (perTerm && !isDefaultFree && !(Number(pricePerStudentPerTermNaira) > 0)) {
      toast.error("Enter a price per student per term.");
      return;
    }
    if (!name.trim() || (!isEdit && !code.trim())) {
      toast.error("Plan code and name are required.");
      return;
    }

    setSaving(true);
    try {
      if (isEdit && tier) {
        await subscriptionsApi.updateTier(tier.id, {
          name: name.trim(),
          description: description.trim() || null,
          institutionCategory,
          isDefaultFree,
          monthlyPriceNaira: Number(monthlyPriceNaira),
          yearlyPriceNaira: Number(yearlyPriceNaira),
          ...pricingPayload,
          maxStudentSeats: Number(maxStudentSeats),
          maxStaffSeats: Number(maxStaffSeats),
          trialDays: Number(trialDays),
          enabledModules,
        });
        toast.success(`Updated plan "${name}".`);
      } else {
        await subscriptionsApi.createTier({
          code: code.trim().toUpperCase().replace(/\s+/g, "_"),
          name: name.trim(),
          description: description.trim() || undefined,
          institutionCategory,
          isDefaultFree,
          monthlyPriceNaira: Number(monthlyPriceNaira),
          yearlyPriceNaira: Number(yearlyPriceNaira),
          ...pricingPayload,
          maxStudentSeats: Number(maxStudentSeats),
          maxStaffSeats: Number(maxStaffSeats),
          trialDays: Number(trialDays),
          enabledModules,
        });
        toast.success(`Created new plan "${name}".`);
      }

      void queryClient.invalidateQueries({ queryKey: ["sa", "subscriptions"] });
      onClose();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const renderGroup = (
    title: string,
    items: Array<{ key: string; label: string; description: string }> = [],
  ) => (
    <div className="space-y-2">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
        {title}
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {items.map((m) => {
          const active = enabledModules.includes(m.key);
          return (
            <button
              key={m.key}
              type="button"
              onClick={() => toggleModule(m.key)}
              className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                active
                  ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15"
                  : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              <div
                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                  active
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-slate-300 dark:border-slate-600"
                }`}
              >
                {active && <Check className="h-3 w-3" />}
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 dark:text-white">
                  {m.label}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2">
                  {m.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit Plan · ${tier?.name}` : "Create Modular Subscription Plan"}
      subtitle="Configure pricing, seat capacity, institution category, and exact feature entitlements."
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {!isEdit && (
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Unique Plan Code *
              </label>
              <input
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. TERTIARY_GOLD"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm uppercase"
              />
            </div>
          )}

          <div className={isEdit ? "sm:col-span-2" : ""}>
            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Plan Display Name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Tertiary Gold Enterprise"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Description
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description shown in Admin portal"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Institution Category
            </label>
            <select
              value={institutionCategory}
              onChange={(e) =>
                setInstitutionCategory(e.target.value as InstitutionCategory)
              }
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="TERTIARY">Tertiary (Universities & Polys)</option>
              <option value="NON_TERTIARY">Non-Tertiary (Secondary / K-12)</option>
              <option value="ALL">Universal (All Institution Types)</option>
            </select>
          </div>

          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={isDefaultFree}
                onChange={(e) => {
                  setIsDefaultFree(e.target.checked);
                  if (e.target.checked) {
                    setMonthlyPriceNaira(0);
                    setYearlyPriceNaira(0);
                    setPricePerStudentPerTermNaira(0);
                  }
                }}
                className="h-4 w-4 rounded"
              />
              Default Free Starter Plan
            </label>
          </div>

          {/* Pricing model */}
          <div className="sm:col-span-2 space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                How is this plan priced?
              </span>
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5">
                {(
                  [
                    { key: "FLAT", label: "Flat (monthly / yearly)" },
                    { key: "PER_STUDENT_TERM", label: "Per student, per term" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setPricingModel(opt.key)}
                    className={`rounded-lg px-3 py-1.5 font-bold transition-colors cursor-pointer ${
                      pricingModel === opt.key
                        ? "bg-indigo-600 text-white"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {perTerm ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Price per student per term (₦)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={pricePerStudentPerTermNaira}
                      onChange={(e) => setPricePerStudentPerTermNaira(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Minimum students billed
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={minBillableStudents}
                      onChange={(e) => setMinBillableStudents(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                </div>
                <p className="rounded-lg bg-indigo-50 dark:bg-indigo-500/10 px-3 py-2 text-indigo-800 dark:text-indigo-200">
                  e.g. {exampleStudents.toLocaleString()} students ×{" "}
                  {formatNaira(pricePerStudentPerTermNaira)} × 3 terms ={" "}
                  <strong>{formatNaira(exampleYear)}</strong> a year.
                  {Number(minBillableStudents) > 0 && (
                    <>
                      {" "}Smaller schools pay for at least{" "}
                      {Number(minBillableStudents).toLocaleString()} students.
                    </>
                  )}
                </p>
              </>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Monthly Price (₦)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={monthlyPriceNaira}
                    onChange={(e) => setMonthlyPriceNaira(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Yearly Price (₦)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={yearlyPriceNaira}
                    onChange={(e) => setYearlyPriceNaira(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Max Student Seats
            </label>
            <input
              type="number"
              min={10}
              value={maxStudentSeats}
              onChange={(e) => setMaxStudentSeats(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Max Staff / Lecturer Seats
            </label>
            <input
              type="number"
              min={5}
              value={maxStaffSeats}
              onChange={(e) => setMaxStaffSeats(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
            />
          </div>
        </div>

        {/* Modular Features Selector */}
        <div className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <Layers className="h-4 w-4 text-indigo-500" />
              <span>
                Feature Modules Included ({enabledModules.length} selected)
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setEnabledModules(
                  (catalogData?.modules || []).map((m) => m.key),
                )
              }
              className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
            >
              Select All
            </button>
          </div>

          {grouped?.SHARED && renderGroup("Shared Core & Academic Modules", grouped.SHARED)}
          {grouped?.TERTIARY_ONLY &&
            renderGroup("Tertiary-Specific Modules (Universities & Polytechnics)", grouped.TERTIARY_ONLY)}
          {grouped?.NON_TERTIARY_ONLY &&
            renderGroup("Non-Tertiary Modules (Secondary & K-12)", grouped.NON_TERTIARY_ONLY)}
        </div>

        <div className="flex justify-end gap-2 pt-2">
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
            {saving
              ? "Saving Plan..."
              : isEdit
                ? "Save Plan Changes"
                : "Create Modular Plan"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
