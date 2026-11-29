"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronDown, ChevronUp, Info, Sparkles, Wand2 } from "lucide-react";
import { subscriptionsApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { ModalDialog } from "@/components/ui/ModalDialog";

const STEPS: { title: string; body: string }[] = [
  {
    title: "Set your plans",
    body: "Edit the plans in Plan Builder (schools) and Independent Learners, or click “Apply recommended setup” to fill in sensible prices and limits for you.",
  },
  {
    title: "Give schools a plan",
    body: "Use “1-Click & Bulk Assign” to put each school on a plan. Per-student plans are billed per term, and the price is worked out from the school’s student count.",
  },
  {
    title: "Switch on billing when ready",
    body: "While FREE LAUNCH MODE is on, everything stays unlocked. When you are ready to charge, press “Enforce” on the card below.",
  },
];

/** Short plain-English explainer for the Subscriptions page, plus the recommended setup flow. */
export function SubscriptionGuideCard() {
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [changes, setChanges] = useState<string[]>([]);

  const openPreview = async () => {
    setPreviewing(true);
    try {
      const res = await subscriptionsApi.recommendedSetup(true);
      setChanges(res.changes || []);
      setModalOpen(true);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setPreviewing(false);
    }
  };

  const apply = async () => {
    setApplying(true);
    try {
      const res = await subscriptionsApi.recommendedSetup(false);
      toast.success(
        `Recommended setup applied (${res.changes?.length ?? 0} change${
          res.changes?.length === 1 ? "" : "s"
        }).`,
      );
      setModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["sa", "subscriptions"] });
      void queryClient.invalidateQueries({ queryKey: ["sa", "credits"] });
      void queryClient.invalidateQueries({ queryKey: ["sa", "settings"] });
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="rounded-2xl border border-indigo-200/70 dark:border-indigo-500/30 bg-white dark:bg-slate-900 p-4 shadow-xs text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-2 text-left cursor-pointer"
          aria-expanded={expanded}
        >
          <Info className="h-4 w-4 text-indigo-500" />
          <span className="text-sm font-bold text-slate-900 dark:text-white">
            How subscriptions work
          </span>
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        <button
          type="button"
          disabled={previewing}
          onClick={openPreview}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 font-bold text-white shadow-xs hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
        >
          <Wand2 className="h-3.5 w-3.5" />
          {previewing ? "Checking…" : "Apply recommended setup"}
        </button>
      </div>

      {expanded && (
        <ol className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li
              key={step.title}
              className="flex gap-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">
                {i + 1}
              </span>
              <div>
                <p className="font-bold text-slate-900 dark:text-white">{step.title}</p>
                <p className="mt-0.5 text-slate-500 dark:text-slate-400">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      )}

      <ModalDialog
        open={modalOpen}
        onClose={() => (applying ? undefined : setModalOpen(false))}
        title="Apply recommended setup"
        subtitle="Here is what will change. Nothing is saved until you press “Apply these changes”."
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4 text-xs">
          {changes.length === 0 ? (
            <p className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 p-4 text-emerald-800 dark:text-emerald-200">
              Everything already matches the recommended setup. There is nothing to change.
            </p>
          ) : (
            <ul className="max-h-80 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              {changes.map((c, i) => (
                <li key={i} className="flex gap-2 text-slate-700 dark:text-slate-300">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          )}

          <p className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-3 text-amber-800 dark:text-amber-200">
            The FREE LAUNCH MODE switches are <strong>not</strong> changed. Billing only starts
            when you press “Enforce” yourself.
          </p>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={applying}
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={applying || changes.length === 0}
              onClick={apply}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
            >
              {applying ? "Applying…" : "Apply these changes"}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
