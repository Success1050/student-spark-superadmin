"use client";

import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Maximize2, ShieldAlert, ShieldCheck } from "lucide-react";

export const EXAM_LOCK_STORAGE_KEY = "studentspark_exam_lock";

interface AntiCheatGuardProps {
  active: boolean;
  label?: string;
  maxViolations?: number;
  requireFullscreen?: boolean;
  onViolation?: (type: string, count: number) => void;
  onMaxViolations?: () => void;
}

export function AntiCheatGuard({
  active,
  label = "Proctored Assessment",
  maxViolations = 3,
  requireFullscreen = false,
  onViolation,
  onMaxViolations,
}: AntiCheatGuardProps) {
  const [violations, setViolations] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const violationsRef = useRef(0);
  const triggeredMaxRef = useRef(false);
  const lastViolationTsRef = useRef(0);

  useEffect(() => {
    if (!active) {
      try {
        localStorage.removeItem(EXAM_LOCK_STORAGE_KEY);
      } catch {
        // ignore
      }
      violationsRef.current = 0;
      triggeredMaxRef.current = false;
      setViolations(0);
      return;
    }

    try {
      localStorage.setItem(EXAM_LOCK_STORAGE_KEY, "1");
    } catch {
      // ignore
    }

    const recordViolation = (type: string, message: string) => {
      const now = Date.now();
      // Debounce simultaneous blur + visibilitychange firing within 800ms
      if (now - lastViolationTsRef.current < 800) return;
      lastViolationTsRef.current = now;

      const next = violationsRef.current + 1;
      violationsRef.current = next;
      setViolations(next);
      onViolation?.(type, next);

      toast.error(
        `Anti-Cheat Warning (${next}/${maxViolations}): ${message}`,
      );

      if (next >= maxViolations && !triggeredMaxRef.current) {
        triggeredMaxRef.current = true;
        toast.error(
          "Maximum anti-cheat warnings exceeded. Submitting assessment automatically.",
        );
        onMaxViolations?.();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        recordViolation("TAB_SWITCH", "Tab switching is not allowed during this test.");
      }
    };

    const onBlur = () => {
      recordViolation("WINDOW_BLUR", "Window focus lost (split-screen or app switch detected).");
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      toast.warning("Right-click is disabled during proctored mode.");
    };

    const onClipboard = (e: ClipboardEvent) => {
      e.preventDefault();
      toast.warning("Copy / Paste is disabled during proctored mode.");
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (
        e.key === "F12" ||
        (mod && e.shiftKey && ["i", "j", "c"].includes(key)) ||
        (mod && ["c", "v", "x", "u", "s", "p"].includes(key))
      ) {
        e.preventDefault();
        toast.warning("Shortcut blocked in proctored mode.");
      }
    };

    const onFullscreenChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (requireFullscreen && !fs && violationsRef.current < maxViolations) {
        recordViolation("FULLSCREEN_EXIT", "Exited fullscreen during proctored session.");
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("copy", onClipboard);
    document.addEventListener("cut", onClipboard);
    document.addEventListener("paste", onClipboard);
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("fullscreenchange", onFullscreenChange);

    return () => {
      try {
        localStorage.removeItem(EXAM_LOCK_STORAGE_KEY);
      } catch {
        // ignore
      }
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("copy", onClipboard);
      document.removeEventListener("cut", onClipboard);
      document.removeEventListener("paste", onClipboard);
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
    };
  }, [active, maxViolations, requireFullscreen, onViolation, onMaxViolations]);

  if (!active) return null;

  const enterFullscreen = async () => {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      toast.info("Fullscreen is optional on this browser.");
    }
  };

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs select-none ${
        violations > 0
          ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
          : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
      }`}
    >
      <div className="flex items-center gap-2">
        {violations > 0 ? (
          <ShieldAlert className="h-4 w-4 shrink-0" />
        ) : (
          <ShieldCheck className="h-4 w-4 shrink-0" />
        )}
        <span className="font-bold">
          {label} · Anti-Cheat Active
        </span>
        <span className="hidden sm:inline opacity-80">
          (No tab switching, copy/paste, or DevTools)
        </span>
      </div>

      <div className="flex items-center gap-2">
        <span className="rounded-lg bg-black/10 dark:bg-white/10 px-2.5 py-1 font-mono font-bold">
          Warnings: {violations}/{maxViolations}
        </span>
        {!isFullscreen && (
          <button
            type="button"
            onClick={() => void enterFullscreen()}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 font-bold text-white cursor-pointer"
          >
            <Maximize2 className="h-3 w-3" />
            Fullscreen
          </button>
        )}
      </div>
    </div>
  );
}
