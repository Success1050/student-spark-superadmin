"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, HelpCircle, X } from "lucide-react";
import {
  subscribeDialogRequests,
  type DialogRequest,
  type DialogVariant,
} from "@/lib/utils/confirm";
import { cn } from "@/lib/utils/format";

const VARIANT_STYLES: Record<
  DialogVariant,
  { badge: string; button: string }
> = {
  primary: {
    badge:
      "bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400",
    button:
      "bg-indigo-600 hover:bg-indigo-700 focus-visible:ring-indigo-500 text-white",
  },
  danger: {
    badge:
      "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400",
    button:
      "bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-500 text-white",
  },
  warning: {
    badge:
      "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
    button:
      "bg-amber-600 hover:bg-amber-700 focus-visible:ring-amber-500 text-white",
  },
};

export function ConfirmDialogHost() {
  const [requests, setRequests] = useState<DialogRequest[]>([]);
  const active = requests[0] ?? null;

  const [inputValue, setInputValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    return subscribeDialogRequests((req) => {
      setRequests((prev) => [...prev, req]);
    });
  }, []);

  useEffect(() => {
    if (!active) return;
    if (active.kind === "prompt") {
      setInputValue(active.options.defaultValue ?? "");
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    } else {
      setInputValue("");
      requestAnimationFrame(() => {
        confirmBtnRef.current?.focus();
      });
    }
  }, [active]);

  const dismissActive = useCallback((reqId: number) => {
    setRequests((prev) => prev.filter((item) => item.id !== reqId));
  }, []);

  const handleCancel = useCallback(() => {
    if (!active) return;
    const current = active;
    dismissActive(current.id);
    if (current.kind === "confirm") {
      current.resolve(false);
    } else {
      current.resolve(null);
    }
  }, [active, dismissActive]);

  const handleConfirm = useCallback(() => {
    if (!active) return;
    const current = active;
    if (current.kind === "prompt") {
      if (current.options.required && !inputValue.trim()) {
        inputRef.current?.focus();
        return;
      }
      dismissActive(current.id);
      current.resolve(inputValue);
      return;
    }
    dismissActive(current.id);
    current.resolve(true);
  }, [active, dismissActive, inputValue]);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        handleCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [active, handleCancel]);

  if (!active) return null;

  const variant: DialogVariant = active.options.variant ?? "primary";
  const styles = VARIANT_STYLES[variant];
  const title =
    active.options.title ||
    (active.kind === "prompt" ? "Enter Details" : "Confirm Action");
  const confirmLabel = active.options.confirmLabel || "Confirm";
  const cancelLabel = active.options.cancelLabel || "Cancel";
  const Icon = variant === "primary" ? HelpCircle : AlertTriangle;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
        onClick={handleCancel}
      />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleConfirm();
          }}
        >
          <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-3">
            <div className="flex items-start gap-3">
              <div
                className={cn(
                  "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                  styles.badge,
                )}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <h2
                  id="confirm-dialog-title"
                  className="text-base font-bold text-slate-900 dark:text-white leading-snug"
                >
                  {title}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCancel}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="px-6 pb-5 space-y-4">
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {active.options.message}
            </p>

            {active.kind === "prompt" && (
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={active.options.placeholder}
                required={active.options.required}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-6 py-3.5">
            <button
              type="button"
              onClick={handleCancel}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/80 transition-colors"
            >
              {cancelLabel}
            </button>
            <button
              ref={confirmBtnRef}
              type="submit"
              className={cn(
                "rounded-xl px-4 py-2 text-sm font-semibold shadow-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900",
                styles.button,
              )}
            >
              {confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
