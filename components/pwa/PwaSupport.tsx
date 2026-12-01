"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, PlusSquare, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "studentspark_pwa_banner_dismissed";

export function IosInstallGuideModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/logo/adaptive-icon.png"
              alt="StudentSpark"
              className="h-12 w-12 rounded-2xl shadow-md"
            />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Install StudentSpark on iPhone
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Works offline &amp; launches full-screen like a native app
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close install guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ol className="mt-5 space-y-3 text-xs text-slate-700 dark:text-slate-200">
          <li className="flex items-start gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">
              1
            </span>
            <div className="flex-1">
              <p className="font-semibold">
                Tap the <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-bold"><Share className="h-3.5 w-3.5" /> Share</span> button in Safari
              </p>
              <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                Found at the bottom toolbar on iPhone (or top-right on iPad).
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">
              2
            </span>
            <div className="flex-1">
              <p className="font-semibold">
                Scroll down and tap{" "}
                <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-bold">
                  <PlusSquare className="h-3.5 w-3.5" /> Add to Home Screen
                </span>
              </p>
              <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                Tap <strong>Add</strong> in the top-right corner, then open StudentSpark from your Home Screen.
              </p>
            </div>
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-2.5 text-xs font-bold text-white shadow-md hover:from-indigo-500 hover:to-violet-500 cursor-pointer"
        >
          Got it
        </button>
      </div>
    </div>
  );
}

export function PwaSupport() {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [isStandalone, setIsStandalone] = useState(true);
  const [bannerDismissed, setBannerDismissed] = useState(true);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const ua = window.navigator.userAgent;
    const iosDevice = /iPhone|iPad|iPod/i.test(ua);
    const standaloneMode =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as any).standalone);

    setIsIos(iosDevice);
    setIsStandalone(standaloneMode);

    const dismissed = sessionStorage.getItem(DISMISS_KEY) === "1";
    setBannerDismissed(dismissed);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setBannerDismissed(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  if (pathname.startsWith("/superadmin") || isStandalone) {
    return null;
  }

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const result = await deferredPrompt.userChoice;
      if (result.outcome === "accepted") {
        setBannerDismissed(true);
      }
      setDeferredPrompt(null);
      return;
    }

    if (isIos) {
      setIosGuideOpen(true);
    }
  };

  const dismissBanner = () => {
    setBannerDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore storage errors
    }
  };

  const showBanner = !bannerDismissed && (Boolean(deferredPrompt) || isIos);

  return (
    <>
      {showBanner && (
        <div className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-md rounded-2xl border border-indigo-500/30 bg-slate-900/95 p-3.5 text-white shadow-2xl backdrop-blur-lg">
          <div className="flex items-center gap-3">
            <img
              src="/logo/adaptive-icon.png"
              alt="StudentSpark"
              className="h-10 w-10 shrink-0 rounded-xl"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold">
                Install StudentSpark App
              </p>
              <p className="truncate text-[11px] text-slate-300">
                {isIos
                  ? "Add to your iPhone Home Screen for full-screen access"
                  : "Fast offline-ready PWA experience"}
              </p>
            </div>
            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-[11px] font-bold text-white hover:bg-indigo-500 cursor-pointer"
            >
              {isIos ? (
                <>
                  <Smartphone className="h-3.5 w-3.5" />
                  How to Install
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  Install
                </>
              )}
            </button>
            <button
              type="button"
              onClick={dismissBanner}
              className="rounded-lg p-1 text-slate-400 hover:text-white"
              aria-label="Dismiss install banner"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <IosInstallGuideModal
        open={iosGuideOpen}
        onClose={() => setIosGuideOpen(false)}
      />
    </>
  );
}
