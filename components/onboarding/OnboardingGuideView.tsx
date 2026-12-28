"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  GraduationCap,
  Moon,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  UserCheck,
  Users,
} from "lucide-react";
import { ONBOARDING_SLIDES } from "@/lib/constants/onboarding-slides";
import { useWebAuthStore } from "@/store/web-auth.store";
import { IosInstallGuideModal } from "@/components/pwa/PwaSupport";
import { getRoleHomeRoute } from "@/lib/auth/role-routing";

export function OnboardingGuideView({
  isTourMode = false,
}: {
  isTourMode?: boolean;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [iosModalOpen, setIosModalOpen] = useState(false);

  const darkMode = useWebAuthStore((s) => s.darkMode);
  const toggleDarkMode = useWebAuthStore((s) => s.toggleDarkMode);
  const setOnboardingSeen = useWebAuthStore((s) => s.setOnboardingSeen);
  const accessToken = useWebAuthStore((s) => s.accessToken);
  const user = useWebAuthStore((s) => s.user);

  const slide = ONBOARDING_SLIDES[activeIndex];
  const isSignedIn = Boolean(accessToken && user && user.role !== "SUPER_ADMIN");
  const portalHref = isSignedIn ? getRoleHomeRoute(user?.role) : "/auth/login";

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        setActiveIndex((prev) => (prev + 1) % ONBOARDING_SLIDES.length);
      } else if (e.key === "ArrowLeft") {
        setActiveIndex(
          (prev) =>
            (prev - 1 + ONBOARDING_SLIDES.length) % ONBOARDING_SLIDES.length,
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleNext = () => {
    if (activeIndex < ONBOARDING_SLIDES.length - 1) {
      setActiveIndex((i) => i + 1);
    } else {
      setOnboardingSeen(true);
    }
  };

  const handlePrev = () => {
    if (activeIndex > 0) {
      setActiveIndex((i) => i - 1);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Ambient Brand Glows */}
      <div
        className="pointer-events-none fixed -top-40 -left-40 h-[28rem] w-[28rem] rounded-full blur-3xl opacity-25 transition-colors duration-500"
        style={{ backgroundColor: slide.accent }}
      />
      <div
        className="pointer-events-none fixed bottom-0 right-0 h-[26rem] w-[26rem] rounded-full blur-3xl opacity-20 transition-colors duration-500"
        style={{ backgroundColor: slide.accent2 }}
      />

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-[#0B1120]/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-3">
            <img
              src="/logo/adaptive-icon.png"
              alt="StudentSpark"
              className="h-9 w-9 rounded-xl shadow-md shadow-indigo-500/20"
            />
            <div>
              <p className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
                StudentSpark
              </p>
              <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                Web &amp; iPhone PWA
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setIosModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 cursor-pointer"
            >
              <Smartphone className="h-3.5 w-3.5" />
              iPhone Install Guide
            </button>

            <button
              type="button"
              onClick={toggleDarkMode}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle theme"
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {isSignedIn ? (
              <Link
                href={portalHref}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-indigo-600/20 hover:from-indigo-500 hover:to-violet-500"
              >
                {isTourMode ? "Back to Portal" : "Open My Portal"}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/auth/login"
                  onClick={() => setOnboardingSeen(true)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Sign In
                </Link>
                <Link
                  href="/auth/signup"
                  onClick={() => setOnboardingSeen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-indigo-600/25 hover:from-indigo-500 hover:to-violet-500"
                >
                  Get Started
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Interactive Onboarding Guide */}
      <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          {/* Left: Slide Copy, Guide Steps & Controls */}
          <div className="lg:col-span-6 space-y-6">
            <div className="flex items-center gap-3">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow-sm"
                style={{ backgroundColor: slide.accent }}
              >
                <Sparkles className="h-3 w-3" />
                {slide.eyebrow}
              </span>
              <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
                {slide.stepLabel}
              </span>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={slide.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
                <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl lg:text-[2.6rem] lg:leading-[1.15]">
                  {slide.title}
                </h1>
                <p className="text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
                  {slide.description}
                </p>

                {/* Feature Chips */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {slide.chips.map((chip) => (
                    <span
                      key={chip.label}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-2xs"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: chip.color }}
                      />
                      {chip.label}
                    </span>
                  ))}
                </div>

                {/* Illustrated Step-by-Step Guide */}
                <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/85 dark:bg-slate-900/80 p-4 sm:p-5 shadow-xs space-y-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    How it works on Web &amp; iPhone
                  </p>
                  {slide.guideSteps.map((step, idx) => (
                    <div key={idx} className="flex items-start gap-2.5 text-xs sm:text-[13px]">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0"
                        style={{ color: slide.accent }}
                      />
                      <span className="text-slate-700 dark:text-slate-200 leading-relaxed">
                        {step}
                      </span>
                    </div>
                  ))}
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Carousel Controls */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrev}
                  disabled={activeIndex === 0}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  aria-label="Previous slide"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>

                <div className="flex items-center gap-1.5 px-2">
                  {ONBOARDING_SLIDES.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={`Go to slide ${idx + 1}: ${s.title}`}
                      className="h-2.5 rounded-full transition-all cursor-pointer"
                      style={{
                        width: idx === activeIndex ? 28 : 10,
                        backgroundColor:
                          idx === activeIndex ? slide.accent : "#cbd5e1",
                      }}
                    />
                  ))}
                </div>

                {activeIndex < ONBOARDING_SLIDES.length - 1 ? (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-md transition-opacity hover:opacity-95 cursor-pointer"
                    style={{ backgroundColor: slide.accent }}
                  >
                    Next Guide
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <Link
                    href={isSignedIn ? portalHref : "/auth/login"}
                    onClick={() => setOnboardingSeen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:from-indigo-500 hover:to-violet-500"
                  >
                    {isSignedIn ? "Open Workspace" : "Launch StudentSpark"}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIosModalOpen(true)}
                className="sm:hidden inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 cursor-pointer"
              >
                <Smartphone className="h-3.5 w-3.5" />
                Add to iPhone Home Screen
              </button>
            </div>
          </div>

          {/* Right: Illustrated Slide Frame */}
          <div className="lg:col-span-6">
            <div className="relative rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-slate-950 p-3 shadow-2xl">
              <AnimatePresence mode="wait">
                <motion.div
                  key={slide.image}
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.25 }}
                  className="overflow-hidden rounded-2xl bg-[#060B16] aspect-[4/3] relative"
                >
                  <img
                    src={slide.image}
                    alt={slide.title}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent p-4 flex items-center justify-between text-white">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                        {slide.eyebrow}
                      </p>
                      <p className="text-xs font-semibold">{slide.title}</p>
                    </div>
                    <span className="rounded-lg bg-white/15 px-2.5 py-1 font-mono text-[11px] font-bold backdrop-blur-md">
                      {slide.stepLabel}
                    </span>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Thumbnail Strip for All 6 Slides */}
            <div className="mt-4 grid grid-cols-6 gap-2">
              {ONBOARDING_SLIDES.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`group overflow-hidden rounded-xl border p-1 transition-all cursor-pointer ${
                    idx === activeIndex
                      ? "border-indigo-500 ring-2 ring-indigo-500/30 bg-white dark:bg-slate-900"
                      : "border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50 opacity-70 hover:opacity-100"
                  }`}
                  title={item.title}
                >
                  <img
                    src={item.image}
                    alt={item.title}
                    className="aspect-[4/3] w-full rounded-lg object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Role Entry Cards */}
        <section className="mt-12 border-t border-slate-200/80 dark:border-slate-800/80 pt-8">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {/* Tertiary (universities/polytechnics) — hidden while we focus on primary & secondary schools: "Built for every role on campus" */}
                Built for every role in your school
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose how you want to enter StudentSpark — each role stays strictly scoped to its workspace.
              </p>
            </div>
            {/* Tertiary (universities/polytechnics) — hidden while we focus on primary & secondary schools
            <Link
              href="/auth/sug-join"
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/20"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Have an SUG / Association Code? Fast Join →
            </Link>
            */}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                // Tertiary (universities/polytechnics) — hidden while we focus on primary & secondary schools
                // title: "Teachers & Lecturers",
                // desc: "Class rosters, AI CBT builder, Gradebook, Live Attendance PINs & Handout Royalties.",
                title: "Teachers",
                desc: "Class rosters, AI CBT builder, Gradebook, class attendance & lesson notes.",
                href: "/auth/login?mode=INSTITUTION",
                icon: UserCheck,
                accent: "from-sky-500 to-indigo-600",
              },
              {
                title: "School Admins & Bursars",
                desc: "Student/Staff onboarding, Broadsheets, Promotions, Circulars & Paystack Fee Reconciliation.",
                href: "/auth/login?mode=INSTITUTION",
                icon: Building2,
                accent: "from-emerald-500 to-teal-600",
              },
              {
                title: "Parents & Guardians",
                desc: "Link your child with School Code, track grades, attendance, circulars & pay school fees.",
                href: "/auth/login?mode=PARENT",
                icon: Users,
                accent: "from-pink-500 to-rose-600",
              },
              {
                title: "Students & Exam Candidates",
                // Tertiary (universities/polytechnics) — hidden while we focus on primary & secondary schools
                // desc: "AI Study Studio, Exam Tracks (JAMB/WAEC/Uni), Games Arcade, E-Library, Results & Fees.",
                desc: "AI Study Studio, Exam Tracks (BECE/WAEC/NECO/JAMB), Games Arcade, E-Library, Results & Fees.",
                href: "/auth/login?mode=PERSONAL",
                icon: GraduationCap,
                accent: "from-indigo-600 to-violet-600",
              },
            ].map((roleCard) => {
              const Icon = roleCard.icon;
              return (
                <Link
                  key={roleCard.title}
                  href={roleCard.href}
                  onClick={() => setOnboardingSeen(true)}
                  className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 shadow-xs hover:border-indigo-400 dark:hover:border-indigo-500/50 transition-all"
                >
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${roleCard.accent} text-white shadow-md`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-sm font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    {roleCard.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {roleCard.desc}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 py-5 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <ShieldCheck className="h-3.5 w-3.5 text-indigo-500" />
            StudentSpark 2.0 · Role-Protected Web &amp; PWA
          </span>
          <div className="flex items-center gap-4">
            <Link href="/schools" className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Schools Directory
            </Link>
            <Link href="/support" className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Support
            </Link>
            <Link href="/privacy" className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Terms
            </Link>
            <button
              type="button"
              onClick={() => setIosModalOpen(true)}
              className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
            >
              Install on iPhone
            </button>
            <Link href="/auth/signup" className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Create Account
            </Link>
            <Link href="/auth/login" className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Sign In
            </Link>
          </div>
        </div>
      </footer>

      <IosInstallGuideModal
        open={iosModalOpen}
        onClose={() => setIosModalOpen(false)}
      />
    </div>
  );
}
