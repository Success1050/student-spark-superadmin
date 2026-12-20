"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useWebAuthStore } from "@/store/web-auth.store";
import { useModuleGate } from "@/hooks/useEntitlements";
import { useAdminAccess } from "@/lib/auth/admin-access";
import { helpAudienceFor } from "@/lib/help";
import {
  findTourById,
  findTourForPath,
  isTourAllowed,
  normalizeTourPath,
  type TourDefinition,
  type TourEligibility,
} from "@/lib/tours";
import { findBlockingOverlay, findTourTarget, isRectInView } from "./dom";
import {
  hasFinishedTour,
  loadActiveTour,
  rememberTour,
  saveActiveTour,
  type ActiveTourState,
} from "./storage";
import { TourOverlay } from "./TourOverlay";

const START_EVENT = "studentspark:start-tour";
const AUTO_START_DELAY = 800;
/** After an action that opens another page: how long to wait for that page. */
const ROUTE_WAIT_MS = 10_000;
/** A shown target that vanishes for this long counts as gone. */
const LOST_GRACE_MS = 900;

/** Replay a tour from anywhere (e.g. the help panel's "Show me how"). */
export function startTour(tourId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(START_EVENT, { detail: { tourId } }));
}

/** Who may take which tour. */
export function useTourEligibility(): TourEligibility & { userId: string | null; ready: boolean } {
  const user = useWebAuthStore((s) => s.user);
  const accessToken = useWebAuthStore((s) => s.accessToken);
  const { isInstitutional, isModuleLocked } = useModuleGate();
  const adminAccess = useAdminAccess();
  const audience = helpAudienceFor(user?.role, user?.schoolId);
  const userId = user?.id ?? null;
  const mustChangePassword = Boolean(user?.mustChangePassword);
  return useMemo(
    () => ({
      audience,
      isInstitutional,
      isModuleLocked,
      canPath: (p: string) => !adminAccess.isRestricted || adminAccess.canPath(p),
      userId,
      ready: Boolean(accessToken && userId && !mustChangePassword),
    }),
    [audience, isInstitutional, isModuleLocked, adminAccess, userId, accessToken, mustChangePassword],
  );
}

/** The tour for the current page this person may take (for the "Show me how" button), or null. */
export function useCurrentPageTour(): TourDefinition | null {
  const pathname = usePathname() || "/";
  const elig = useTourEligibility();
  return useMemo(() => (elig.ready ? findTourForPath(pathname, elig) : null), [pathname, elig]);
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function stepRoute(tour: TourDefinition, state: ActiveTourState, index: number): string {
  return normalizeTourPath(tour.steps[index]?.route || state.startPath);
}

/**
 * Runs guided tours: auto-starts on the first visit to a page that has one, follows the person across
 * pages and forms, and remembers finished/skipped tours per user. Mount once in the portal shell.
 */
export function TourProvider() {
  const pathname = normalizeTourPath(usePathname() || "/");
  const elig = useTourEligibility();
  const { userId, ready } = elig;

  // A tour that was running before a page change or reload in this tab resumes.
  const [stored, setActiveState] = useState<ActiveTourState | null>(() => {
    const saved = loadActiveTour();
    return saved && findTourById(saved.tourId) ? { ...saved, history: saved.history || [] } : null;
  });
  // Only for the account that started it.
  const active = stored && userId && stored.userId === userId ? stored : null;
  const [showing, setShowing] = useState(false);
  /** Bumped to look for the target again (it vanished for a moment). */
  const [findNonce, setFindNonce] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [paused, setPaused] = useState(false);
  const suppressedPathRef = useRef<string | null>(null);
  const wasOnRouteRef = useRef(false);
  const retryingRef = useRef(false);

  const tour = active ? findTourById(active.tourId) : null;
  const step = tour && active ? tour.steps[active.stepIndex] : undefined;

  const setActive = useCallback((next: ActiveTourState | null) => {
    saveActiveTour(next);
    setActiveState(next);
    setShowing(false);
    setRect(null);
    setPaused(false);
    retryingRef.current = false;
    wasOnRouteRef.current = false;
  }, []);

  const beginTour = useCallback(
    (t: TourDefinition, opts: { manual?: boolean; startPath?: string }) => {
      if (!userId) return;
      const here = t.routes.map(normalizeTourPath).includes(pathname);
      setActive({
        tourId: t.id,
        userId,
        stepIndex: 0,
        startPath: opts.startPath || (here ? pathname : normalizeTourPath(t.routes[0])),
        shown: 0,
        history: [],
        manual: opts.manual,
      });
    },
    [userId, pathname, setActive],
  );

  const endTour = useCallback(
    (outcome: "done" | "skipped" | "abandon") => {
      if (!active || !tour) {
        setActive(null);
        return;
      }
      // Nothing could be shown (e.g. the feature isn't set up yet): try again on a later visit.
      if (active.shown > 0) rememberTour(active.userId, tour.id, outcome === "done" ? "done" : "skipped");
      suppressedPathRef.current = pathname;
      const nextTour = outcome === "done" && tour.next ? findTourById(tour.next) : null;
      if (nextTour && isTourAllowed(nextTour, elig) && !hasFinishedTour(active.userId, nextTour.id)) {
        beginTour(nextTour, { startPath: normalizeTourPath(nextTour.routes[0]) });
        return;
      }
      setActive(null);
    },
    [active, tour, pathname, elig, beginTour, setActive],
  );

  /** Go to step `index` (past the last step = finished). */
  const goTo = useCallback(
    (index: number, patch: Partial<ActiveTourState> = {}) => {
      if (!active || !tour) return;
      if (index >= tour.steps.length) {
        endTour("done");
        return;
      }
      setActive({ ...active, ...patch, stepIndex: Math.max(0, index) });
    },
    [active, tour, endTour, setActive],
  );

  /** Move on from a step that was never shown (plus the steps that needed an action that didn't happen). */
  const skipUnseen = useCallback(() => {
    if (!active || !tour) return;
    let i = active.stepIndex + 1;
    if (tour.steps[active.stepIndex]?.needsPrevAction) {
      while (i < tour.steps.length && tour.steps[i].needsPrevAction) i++;
    }
    goTo(i);
  }, [active, tour, goTo]);

  /** Move on from the step being shown. */
  const advance = useCallback(
    (patch: Partial<ActiveTourState> = {}) => {
      if (!active) return;
      goTo(active.stepIndex + 1, { ...patch, history: [...active.history, active.stepIndex] });
    },
    [active, goTo],
  );

  // "Show me how" in the help panel.
  useEffect(() => {
    const onStart = (e: Event) => {
      const id = (e as CustomEvent<{ tourId?: string }>).detail?.tourId;
      const t = id ? findTourById(id) : null;
      if (!t || !ready || !isTourAllowed(t, elig)) return;
      if (active && tour && active.shown > 0) rememberTour(active.userId, tour.id, "skipped");
      beginTour(t, { manual: true });
    };
    window.addEventListener(START_EVENT, onStart);
    return () => window.removeEventListener(START_EVENT, onStart);
  }, [ready, elig, active, tour, beginTour]);

  // Auto-start on the first visit to a page that has a tour.
  const hasActive = Boolean(active);
  useEffect(() => {
    if (suppressedPathRef.current && suppressedPathRef.current !== pathname) suppressedPathRef.current = null;
    if (!ready || !userId || hasActive || suppressedPathRef.current === pathname) return;
    const t = findTourForPath(pathname, elig);
    if (!t || hasFinishedTour(userId, t.id)) return;
    let tries = 0;
    let timer = 0;
    const attempt = () => {
      // A modal, drawer or full-screen page is open: try again shortly.
      if (findBlockingOverlay()) {
        if (++tries < 8) timer = window.setTimeout(attempt, 1000);
        return;
      }
      beginTour(t, {});
    };
    timer = window.setTimeout(attempt, AUTO_START_DELAY);
    return () => window.clearTimeout(timer);
  }, [pathname, ready, userId, hasActive, elig, beginTour]);

  // Pages: wait for the step's page (after an action that opens it); stop if the person leaves.
  const routeOk = Boolean(active && tour && stepRoute(tour, active, active.stepIndex) === pathname);
  useEffect(() => {
    if (!active || !tour) return;
    if (routeOk) {
      wasOnRouteRef.current = true;
      return;
    }
    // Small delay: a click that moves the tour on can also change the page.
    const t = window.setTimeout(
      () => endTour("abandon"),
      wasOnRouteRef.current ? 400 : ROUTE_WAIT_MS,
    );
    return () => window.clearTimeout(t);
  }, [active, tour, routeOk, endTour]);

  // Find the step's target. It may appear later (a form that's opening, data loading); skip it if it never does.
  const stepKey = active ? `${active.tourId}:${active.stepIndex}` : "";
  useEffect(() => {
    if (!active || !tour || !step || !routeOk) return;
    if (step.needsPrevAction && !active.actionDone) {
      const t = window.setTimeout(skipUnseen, 0);
      return () => window.clearTimeout(t);
    }
    // The first step (page still loading), and steps after an action or on a new page, get longer.
    const prevIndex = active.stepIndex - 1;
    const prev = tour.steps[prevIndex];
    const slow =
      !prev ||
      prev.type === "action" ||
      step.needsPrevAction ||
      stepRoute(tour, active, prevIndex) !== stepRoute(tour, active, active.stepIndex);
    const retrying = retryingRef.current;
    const waitMs = retrying ? 1500 : (step.waitMs ?? (slow ? 6000 : 2500));
    const started = Date.now();
    const poll = window.setInterval(() => {
      const el = findTourTarget(step.target);
      if (el && !findBlockingOverlay(el)) {
        window.clearInterval(poll);
        if (!isRectInView(el.getBoundingClientRect())) {
          el.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
        }
        retryingRef.current = false;
        if (!retrying) {
          const next = { ...active, shown: active.shown + 1 };
          saveActiveTour(next);
          setActiveState(next);
        }
        setShowing(true);
        return;
      }
      if (Date.now() - started > waitMs) {
        window.clearInterval(poll);
        retryingRef.current = false;
        skipUnseen();
      }
    }, 150);
    return () => window.clearInterval(poll);
    // Re-run per step / page / retry only (not on every state change).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepKey, routeOk, findNonce]);

  // While showing: follow the target (scroll, resize, animation); hide if another modal covers the page.
  const target = showing ? step?.target : undefined;
  const needsPrevAction = Boolean(step?.needsPrevAction);
  useEffect(() => {
    if (!target) return;
    let raf = 0;
    let lostAt = 0;
    let lastOverlayCheck = 0;
    let prev: Rect | null = null;
    const tick = (now: number) => {
      const el = findTourTarget(target);
      if (!el) {
        if (!lostAt) lostAt = now;
        if (now - lostAt > LOST_GRACE_MS) {
          setShowing(false);
          setRect(null);
          // The form it was in was closed: skip the rest of that form's steps.
          if (needsPrevAction) skipUnseen();
          else {
            retryingRef.current = true;
            setFindNonce((n) => n + 1);
          }
          return;
        }
      } else {
        lostAt = 0;
        const r = el.getBoundingClientRect();
        if (!prev || prev.top !== r.top || prev.left !== r.left || prev.width !== r.width || prev.height !== r.height) {
          prev = { top: r.top, left: r.left, width: r.width, height: r.height };
          setRect(prev);
        }
        if (now - lastOverlayCheck > 400) {
          lastOverlayCheck = now;
          setPaused(Boolean(findBlockingOverlay(el)));
        }
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [target, needsPrevAction, skipUnseen]);

  // Action steps: the person's own click on the target does the real thing, then the tour moves on.
  const isActionShowing = showing && step?.type === "action" && !paused;
  useEffect(() => {
    if (!isActionShowing || !step) return;
    const onClick = (e: MouseEvent) => {
      const el = findTourTarget(step.target);
      if (el && e.target instanceof Node && el.contains(e.target)) advance({ actionDone: true });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [isActionShowing, step, advance]);

  // Esc = skip the tour (and don't also close the form underneath).
  const escActive = showing && !paused && Boolean(active);
  useEffect(() => {
    if (!escActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      endTour("skipped");
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [escActive, endTour]);

  if (!active || !tour || !step || !showing || !rect || paused) return null;

  const lastShown = active.history[active.history.length - 1];
  const prevStep = lastShown !== undefined ? tour.steps[lastShown] : undefined;
  const canBack = Boolean(
    prevStep && prevStep.type !== "action" && stepRoute(tour, active, lastShown) === pathname,
  );

  return (
    <TourOverlay
      rect={rect}
      step={step}
      tourTitle={tour.title}
      index={active.stepIndex}
      total={tour.steps.length}
      canBack={canBack}
      onNext={() => advance()}
      onBack={() => {
        if (lastShown === undefined) return;
        goTo(lastShown, { history: active.history.slice(0, -1), shown: Math.max(0, active.shown - 1) });
      }}
      onSkipStep={() => advance(step.type === "action" ? { actionDone: false } : {})}
      onSkipTour={() => endTour("skipped")}
    />
  );
}
