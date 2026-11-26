"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useIsFetching, useIsMutating } from "@tanstack/react-query";

const NAV_START_EVENT = "sa:nav-start";

export function startGlobalNavigation(_label?: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(NAV_START_EVENT));
}

function GlobalLoaderInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();

  const isFetching = useIsFetching();
  const isMutating = useIsMutating();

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

  // Complete route transition whenever pathname or query string updates
  useEffect(() => {
    clearSafetyTimer();
    setIsNavigating(false);
  }, [pathname, searchKey]);

  const isBusy = isNavigating || isFetching > 0 || isMutating > 0;

  if (!isBusy) return null;

  return (
    <div
      aria-hidden
      className="fixed top-0 inset-x-0 z-[100] h-[3px] overflow-hidden bg-indigo-500/15 pointer-events-none"
    >
      <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-400 shadow-[0_0_12px_rgba(99,102,241,0.75)] animate-sa-loader" />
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
