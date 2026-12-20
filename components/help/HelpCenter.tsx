"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, ChevronDown, ChevronRight, HelpCircle, Lightbulb, LifeBuoy, PlayCircle, Search, X } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { useAdminAccess } from "@/lib/auth/admin-access";
import { startTour, useCurrentPageTour } from "@/components/tour";
import {
  findGuideForPath,
  groupByArea,
  guidesFor,
  helpAudienceFor,
  searchGuides,
  type HelpGuide,
} from "@/lib/help";

const OPEN_EVENT = "studentspark:open-help";
const SEEN_KEY = "ss-help-seen:";

/** Open the help panel from anywhere: "page" = guide for this screen, "all" = browse every guide. */
export function openHelp(view: "page" | "all" = "page") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { view } }));
}

/** Guides this user may see (restricted sub-admins only get pages they can open), plus this page's guide. */
function useHelpGuides() {
  const pathname = usePathname() || "/";
  const user = useWebAuthStore((s) => s.user);
  const adminAccess = useAdminAccess();
  const audience = helpAudienceFor(user?.role, user?.schoolId);
  const visible = useMemo(
    () =>
      guidesFor(audience).filter(
        (g) => !adminAccess.isRestricted || g.web.length === 0 || g.web.some((p) => adminAccess.canPath(p)),
      ),
    [audience, adminAccess],
  );
  const current = useMemo(() => {
    const g = findGuideForPath(pathname, audience, "web");
    return g && visible.some((v) => v.id === g.id) ? g : null;
  }, [pathname, audience, visible]);
  return { pathname, visible, current };
}

export function GuideBody({ guide }: { guide: HelpGuide }) {
  return (
    <div className="space-y-4 text-sm">
      <div className="space-y-1.5">
        <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">What it is</p>
        <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{guide.what}</p>
      </div>
      <div className="space-y-1.5">
        <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">What it&apos;s for</p>
        <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{guide.why}</p>
      </div>
      <div className="space-y-2">
        <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">How to use it</p>
        <ol className="space-y-2">
          {guide.steps.map((step, i) => (
            <li key={i} className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">
                {i + 1}
              </span>
              <span className="text-slate-700 dark:text-slate-200 leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
      </div>
      {guide.notes && guide.notes.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-500/30 dark:bg-amber-500/10">
          <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
            <Lightbulb className="h-3.5 w-3.5" /> Good to know
          </p>
          <ul className="space-y-1 text-[13px] text-amber-900 dark:text-amber-100">
            {guide.notes.map((n, i) => (
              <li key={i} className="flex gap-1.5">
                <span>•</span>
                <span>{n}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** The "?" button in the portal header. */
export function HelpHeaderButton() {
  return (
    <button
      type="button"
      onClick={() => openHelp("page")}
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
      aria-label="How this page works"
      title="How this page works"
    >
      <HelpCircle className="h-4 w-4" />
    </button>
  );
}

/** Slide-in help panel. Mount once in the portal shell. */
export function HelpDrawer({ supportHref }: { supportHref: string }) {
  const { pathname, visible, current } = useHelpGuides();
  const pageTour = useCurrentPageTour();
  // The page it was opened on: changing page closes it.
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath !== null && openPath === pathname;
  const setOpen = (v: boolean) => setOpenPath(v ? pathname : null);
  const [view, setView] = useState<"page" | "all">("page");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const want = (e as CustomEvent<{ view?: "page" | "all" }>).detail?.view || "page";
      setView(want);
      setQuery("");
      setExpanded(null);
      setOpenPath(window.location.pathname);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;
  const showPage = view === "page" && current;
  const groups = groupByArea(searchGuides(visible, query));

  return (
    <div className="fixed inset-0 z-[60]">
      <button type="button" aria-label="Close help" onClick={() => setOpen(false)} className="absolute inset-0 bg-slate-950/40" />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-white shadow-2xl dark:bg-[#0B1120]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {showPage ? current!.title : "Help & Guides"}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1 border-b border-slate-200 px-5 py-2 dark:border-slate-800">
          {current && (
            <button
              type="button"
              onClick={() => setView("page")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                view === "page" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              This page
            </button>
          )}
          <button
            type="button"
            onClick={() => setView("all")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
              !showPage ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            All guides
          </button>
          {pageTour && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                // Let the panel close first so the tour can highlight the page.
                window.setTimeout(() => startTour(pageTour.id), 250);
              }}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
              title={`Walk me through ${pageTour.title} step by step`}
            >
              <PlayCircle className="h-3.5 w-3.5" /> Show me how
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {showPage ? (
            <GuideBody guide={current!} />
          ) : (
            <div className="space-y-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search, e.g. pay fees, results, credits"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              {groups.length === 0 && (
                <p className="py-8 text-center text-sm text-slate-500">No guide matches that. Try other words, or contact support below.</p>
              )}
              {groups.map((group) => (
                <div key={group.area} className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{group.area}</p>
                  {group.guides.map((g) => {
                    const isOpen = expanded === g.id;
                    return (
                      <div key={g.id} className="rounded-xl border border-slate-200 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => setExpanded(isOpen ? null : g.id)}
                          className="flex w-full items-start gap-2 px-3 py-2.5 text-left cursor-pointer"
                        >
                          {isOpen ? (
                            <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
                          ) : (
                            <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                          )}
                          <span className="min-w-0">
                            <span className="block text-sm font-bold text-slate-900 dark:text-white">{g.title}</span>
                            {!isOpen && <span className="line-clamp-1 text-xs text-slate-500">{g.what}</span>}
                          </span>
                        </button>
                        {isOpen && (
                          <div className="border-t border-slate-100 px-3 py-3 dark:border-slate-800">
                            <GuideBody guide={g} />
                            {g.web[0] && !g.web[0].includes("[") && g.web[0] !== pathname && (
                              <Link
                                href={g.web[0]}
                                onClick={() => setOpen(false)}
                                className="mt-3 inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-500"
                              >
                                Go to {g.title} <ChevronRight className="h-3.5 w-3.5" />
                              </Link>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 px-5 py-3 dark:border-slate-800">
          <Link
            href={supportHref}
            onClick={() => setOpen(false)}
            className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 py-2.5 text-sm font-bold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
          >
            <LifeBuoy className="h-4 w-4" /> Still stuck? Contact support
          </Link>
        </div>
      </aside>
    </div>
  );
}

/** One-time card the first time someone opens a page that has a guide. */
export function FirstVisitTip() {
  const { current } = useHelpGuides();
  const [dismissed, setDismissed] = useState<Record<string, boolean>>({});
  const seenBefore = (id: string) => {
    if (typeof window === "undefined") return true;
    try {
      return window.localStorage.getItem(SEEN_KEY + id) === "1";
    } catch {
      return true;
    }
  };

  if (!current || dismissed[current.id] || seenBefore(current.id)) return null;
  const dismiss = () => {
    try {
      window.localStorage.setItem(SEEN_KEY + current.id, "1");
    } catch {
      /* private mode */
    }
    setDismissed((d) => ({ ...d, [current.id]: true }));
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs dark:border-indigo-500/30 dark:bg-indigo-950/30">
      <div className="flex min-w-0 items-center gap-2.5 text-indigo-900 dark:text-indigo-200">
        <Lightbulb className="h-4 w-4 shrink-0 text-indigo-500" />
        <span>
          <strong>New to {current.title}?</strong> {current.what}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            dismiss();
            openHelp("page");
          }}
          className="rounded-xl bg-indigo-600 px-3 py-1.5 font-bold text-white hover:bg-indigo-500 cursor-pointer"
        >
          See how it works
        </button>
        <button
          type="button"
          onClick={dismiss}
          className="rounded-xl px-3 py-1.5 font-bold text-indigo-700 hover:bg-indigo-100 dark:text-indigo-300 dark:hover:bg-indigo-900/40 cursor-pointer"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
