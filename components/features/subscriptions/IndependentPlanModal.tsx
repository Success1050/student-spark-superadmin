"use client";

import React, { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Layers, Sparkles } from "lucide-react";
import { subscriptionsApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import {
  saKeys,
  useIndependentFeatureCatalog,
} from "@/hooks/useSuperAdminQueries";
import type { IndependentPlan } from "@/lib/types/super-admin";
import { ModalDialog } from "@/components/ui/ModalDialog";

export function IndependentPlanModal({
  open,
  plan,
  onClose,
}: {
  open: boolean;
  plan: IndependentPlan | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: catalogData } = useIndependentFeatureCatalog();
  const featuresCatalog = catalogData?.features || [];

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState(0);
  const [yearlyPriceNaira, setYearlyPriceNaira] = useState(0);
  const [isDefaultFree, setIsDefaultFree] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [enabledModules, setEnabledModules] = useState<string[]>([]);
  const [dailyNoteLimit, setDailyNoteLimit] = useState(2);
  const [dailyStudyPlanLimit, setDailyStudyPlanLimit] = useState(1);
  const [dailyQuizLimit, setDailyQuizLimit] = useState(2);
  const [dailyPqLimit, setDailyPqLimit] = useState(2);
  const [dailyAiTutorLimit, setDailyAiTutorLimit] = useState(15);
  const [featureBulletsText, setFeatureBulletsText] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!plan) return;
    setName(plan.name);
    setDescription(plan.description || "");
    setPrice(plan.price ?? 0);
    setYearlyPriceNaira(plan.yearlyPriceNaira ?? plan.price * 9);
    setIsDefaultFree(Boolean(plan.isDefaultFree));
    setIsActive(Boolean(plan.isActive));
    setEnabledModules(plan.enabledModules || []);
    setDailyNoteLimit(plan.dailyNoteLimit ?? 2);
    setDailyStudyPlanLimit(plan.dailyStudyPlanLimit ?? 1);
    setDailyQuizLimit(plan.dailyQuizLimit ?? 2);
    setDailyPqLimit(plan.dailyPqLimit ?? 2);
    setDailyAiTutorLimit(plan.dailyAiTutorLimit ?? 15);
    setFeatureBulletsText((plan.featuresList || []).join("\n"));
  }, [plan, open]);

  if (!plan) return null;

  const toggleModule = (key: string) => {
    setEnabledModules((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Plan display name is required.");
      return;
    }

    setSaving(true);
    try {
      const features = featureBulletsText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);

      await subscriptionsApi.updateIndependentPlan(plan.id, {
        name: name.trim(),
        description: description.trim() || null,
        price: Number(price),
        yearlyPriceNaira: Number(yearlyPriceNaira),
        isDefaultFree,
        isActive,
        enabledModules,
        dailyNoteLimit: Number(dailyNoteLimit),
        dailyStudyPlanLimit: Number(dailyStudyPlanLimit),
        dailyQuizLimit: Number(dailyQuizLimit),
        dailyPqLimit: Number(dailyPqLimit),
        dailyAiTutorLimit: Number(dailyAiTutorLimit),
        features,
      });

      toast.success(`Updated independent plan "${name}".`);
      void queryClient.invalidateQueries({ queryKey: saKeys.independentPlans() });
      void queryClient.invalidateQueries({ queryKey: ["sa", "subscriptions"] });
      void queryClient.invalidateQueries({ queryKey: ["sa", "dashboard"] });
      onClose();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`Configure Independent Plan · ${plan.name}`}
      subtitle={`Code: ${plan.code.toUpperCase()} · Configure pricing, daily AI quotas (-1 = Unlimited), and unlocked features.`}
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Plan Display Name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Monthly Price (₦)
              </label>
              <input
                type="number"
                min={0}
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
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
        </div>

        <div>
          <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Plan Description
          </label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
          />
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={isDefaultFree}
              onChange={(e) => setIsDefaultFree(e.target.checked)}
            />
            Default Free Starter Tier
          </label>
          <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Plan Visible &amp; Active in Mobile App
          </label>
        </div>

        {/* Daily Quotas Grid */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-amber-500" />
              Daily AI &amp; Study Quotas
            </span>
            <span className="text-[11px] font-semibold text-slate-500">
              Use <strong className="font-mono">-1</strong> for Unlimited
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {[
              {
                label: "Notes / Day",
                value: dailyNoteLimit,
                setter: setDailyNoteLimit,
              },
              {
                label: "Study Plans / Day",
                value: dailyStudyPlanLimit,
                setter: setDailyStudyPlanLimit,
              },
              {
                label: "Quizzes / Day",
                value: dailyQuizLimit,
                setter: setDailyQuizLimit,
              },
              {
                label: "PQ Predictor / Day",
                value: dailyPqLimit,
                setter: setDailyPqLimit,
              },
              {
                label: "AI Tutor Turns / Day",
                value: dailyAiTutorLimit,
                setter: setDailyAiTutorLimit,
              },
            ].map((field) => (
              <div key={field.label}>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  {field.label}
                </label>
                <input
                  type="number"
                  min={-1}
                  value={field.value}
                  onChange={(e) => field.setter(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 font-bold tabular-nums"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Modular Features Selector */}
        <div className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <Layers className="h-4 w-4 text-indigo-500" />
              <span>
                Feature Capabilities Included ({enabledModules.length} / {featuresCatalog.length})
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setEnabledModules(featuresCatalog.map((f) => f.key))
              }
              className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
            >
              Select All
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {featuresCatalog.map((feat) => {
              const active = enabledModules.includes(feat.key);
              return (
                <button
                  key={feat.key}
                  type="button"
                  onClick={() => toggleModule(feat.key)}
                  className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                    active
                      ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300"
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
                      {feat.label}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {feat.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Marketing Feature Bullets */}
        <div>
          <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Extra Plan Card Bullets (1 per line)
          </label>
          <p className="mb-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            The plan cards (web &amp; mobile) already list the daily limits, the modules above and the yearly saving
            automatically, so they always match these settings. Add only extra highlights here. Lines that repeat a
            limit, or mention a module this plan doesn&apos;t include, are hidden.
          </p>
          <textarea
            rows={4}
            value={featureBulletsText}
            onChange={(e) => setFeatureBulletsText(e.target.value)}
            placeholder="One highlight per line..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs leading-relaxed"
          />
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
            {saving ? "Saving Plan..." : "Save Plan Changes"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
