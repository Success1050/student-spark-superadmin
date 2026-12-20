"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, MousePointerClick, X } from "lucide-react";
import type { TourStep } from "@/lib/tours";
import { TOUR_ROOT_ATTR } from "./dom";

const PAD = 6;
const GAP = 12;
const MARGIN = 12;
const BUBBLE_W = 340;
const DIM = "rgba(2, 6, 23, 0.62)";

export interface TourOverlayProps {
  rect: { top: number; left: number; width: number; height: number };
  step: TourStep;
  tourTitle: string;
  index: number;
  total: number;
  canBack: boolean;
  onNext: () => void;
  onBack: () => void;
  onSkipStep: () => void;
  onSkipTour: () => void;
}

/** Dim page with a cut-out around the target, plus the step bubble. The target stays clickable. */
export function TourOverlay({
  rect,
  step,
  tourTitle,
  index,
  total,
  canBack,
  onNext,
  onBack,
  onSkipStep,
  onSkipTour,
}: TourOverlayProps) {
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [bubbleH, setBubbleH] = useState(180);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window === "undefined" ? 1024 : window.innerWidth,
    h: typeof window === "undefined" ? 768 : window.innerHeight,
  }));
  const isAction = step.type === "action";
  const isLast = index === total - 1;
  const titleId = "ss-tour-title";
  const bodyId = "ss-tour-body";

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Keep the bubble's real height so it can be placed above/below the target.
  useEffect(() => {
    const el = bubbleRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setBubbleH(el.offsetHeight || 180));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Move focus to the bubble on every new step (screen readers read the new step).
  useEffect(() => {
    bubbleRef.current?.focus({ preventScroll: true });
  }, [step.target, index]);

  const hole = {
    top: Math.max(0, rect.top - PAD),
    left: Math.max(0, rect.left - PAD),
    width: rect.width + PAD * 2,
    height: rect.height + PAD * 2,
  };
  const holeBottom = hole.top + hole.height;
  const holeRight = hole.left + hole.width;

  // Bubble: below the target if it fits, else above, else pinned to the bottom of the screen.
  const width = Math.min(BUBBLE_W, viewport.w - MARGIN * 2);
  let top: number;
  if (holeBottom + GAP + bubbleH <= viewport.h - MARGIN) top = holeBottom + GAP;
  else if (hole.top - GAP - bubbleH >= MARGIN) top = hole.top - GAP - bubbleH;
  else top = viewport.h - bubbleH - MARGIN;
  top = Math.max(MARGIN, top);
  let left = rect.left + rect.width / 2 - width / 2;
  left = Math.min(Math.max(MARGIN, left), viewport.w - width - MARGIN);

  // Info steps: cover the target too, so a stray click can't change the page mid-step.
  const blockHole = !isAction && !step.interactive;
  const blocker = "fixed pointer-events-auto";

  const content = (
    <div {...{ [TOUR_ROOT_ATTR]: "" }} className="pointer-events-none fixed inset-0 z-[9998]">
      {/* Click blockers around the target (transparent) */}
      <div className={blocker} style={{ top: 0, left: 0, width: "100%", height: hole.top }} />
      <div className={blocker} style={{ top: holeBottom, left: 0, width: "100%", bottom: 0 }} />
      <div className={blocker} style={{ top: hole.top, left: 0, width: hole.left, height: hole.height }} />
      <div className={blocker} style={{ top: hole.top, left: holeRight, right: 0, height: hole.height }} />
      {blockHole && <div className={blocker} style={{ ...hole }} />}

      {/* Dim + spotlight ring */}
      <div
        aria-hidden="true"
        className="fixed rounded-xl transition-all duration-200 ease-out"
        style={{
          ...hole,
          boxShadow: `0 0 0 9999px ${DIM}`,
          outline: isAction ? "3px solid rgb(129 140 248)" : "2px solid rgba(255,255,255,0.85)",
          outlineOffset: 0,
        }}
      />
      {isAction && (
        <div
          aria-hidden="true"
          className="fixed rounded-xl animate-ping"
          style={{ ...hole, border: "2px solid rgb(129 140 248)", animationDuration: "1.6s" }}
        />
      )}

      {/* Step bubble */}
      <div
        ref={bubbleRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        tabIndex={-1}
        className="pointer-events-auto fixed rounded-2xl border border-indigo-200 bg-white p-4 text-left shadow-2xl outline-none dark:border-indigo-500/40 dark:bg-slate-900"
        style={{ top, left, width }}
      >
        <div className="flex items-start justify-between gap-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
            {tourTitle} · Step {index + 1} of {total}
          </p>
          <button
            type="button"
            onClick={onSkipTour}
            aria-label="Close tour"
            className="-mr-1 -mt-1 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div aria-live="polite">
          <h2 id={titleId} className="mt-1 text-sm font-extrabold text-slate-900 dark:text-white">
            {step.title}
          </h2>
          <p id={bodyId} className="mt-1 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
            {step.body}
          </p>
          {isAction && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2 py-1 text-[11px] font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
              <MousePointerClick className="h-3.5 w-3.5" /> Click the highlighted button to continue
            </p>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onSkipTour}
            className="rounded-lg px-1.5 py-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            Skip tour
          </button>
          <div className="flex items-center gap-1.5">
            {canBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>
            )}
            {!isLast || isAction ? (
              <button
                type="button"
                onClick={onSkipStep}
                className="rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Skip this step
              </button>
            ) : null}
            {!isAction && (
              <button
                type="button"
                onClick={onNext}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer"
              >
                {isLast ? "Done" : "Next"} {!isLast && <ArrowRight className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(content, document.body);
}
