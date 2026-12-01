"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useIsMutating } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { subscribeGlobalWebActivity } from "@/lib/api/web-client";

const NAV_START_EVENT = "sa:nav-start";

export function startGlobalNavigation(_label?: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(NAV_START_EVENT));
}

function GlobalLoaderInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();

  const isMutating = useIsMutating();
  const [activeMutations, setActiveMutations] = useState(0);

  const [isNavigating, setIsNavigating] = useState(false);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearSafetyTimer = () => {
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  };

  const armSafetyTimer = () => {
    clearSafetyTimer();
    safetyTimerRef.current = setTimeout(() => {
      setIsNavigating(false);
    }, 12_000);
  };

  useEffect(() => {
    return subscribeGlobalWebActivity((count) => {
      setActiveMutations(count);
    });
  }, []);

  useEffect(() => {
    const handleNavStart = () => {
      setIsNavigating(true);
      armSafetyTimer();
    };

    const handlePopState = () => {
      setIsNavigating(true);
      armSafetyTimer();
    };

    const handleDocumentClick = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      const rawHref = anchor.getAttribute("href") || "";
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:") ||
        rawHref.startsWith("javascript:")
      ) {
        return;
      }

      try {
        const destUrl = new URL(anchor.href, window.location.href);
        if (destUrl.origin !== window.location.origin) return;
        if (
          destUrl.pathname === window.location.pathname &&
          destUrl.search === window.location.search
        ) {
          return;
        }

        setIsNavigating(true);
        armSafetyTimer();
      } catch {
        // Ignore malformed href values
      }
    };

    window.addEventListener(NAV_START_EVENT, handleNavStart);
    window.addEventListener("popstate", handlePopState);
    document.addEventListener("click", handleDocumentClick, true);

    return () => {
      clearSafetyTimer();
      window.removeEventListener(NAV_START_EVENT, handleNavStart);
      window.removeEventListener("popstate", handlePopState);
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, []);

  useEffect(() => {
    clearSafetyTimer();
    setIsNavigating(false);
  }, [pathname, searchKey]);

  const isBusy = isNavigating || isMutating > 0 || activeMutations > 0;

  if (!isBusy) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[120] pointer-events-none"
    >
      <div className="inline-flex items-center gap-2.5 rounded-full border border-indigo-200/80 dark:border-indigo-500/35 bg-white/95 dark:bg-slate-900/95 px-4 py-2 text-xs font-extrabold text-slate-800 dark:text-slate-100 shadow-xl shadow-indigo-500/15 backdrop-blur-md">
        <img
          src="/logo/adaptive-icon.png"
          alt="StudentSpark"
          className="h-5 w-5 rounded-md object-cover"
        />
        <Loader2 className="h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400" />
        <span>{isNavigating ? "Loading page..." : "Working..."}</span>
      </div>
    </div>
  );
}

export function GlobalLoader() {
  return (
    <Suspense fallback={null}>
      <GlobalLoaderInner />
    </Suspense>
  );
}
