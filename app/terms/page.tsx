import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, FileText, Mail } from "lucide-react";
import {
  LEGAL_LAST_UPDATED,
  LEGAL_SUPPORT_EMAIL,
  TERMS_SECTIONS,
} from "@/lib/legal/content";

export const metadata: Metadata = {
  title: "Terms of Service | StudentSpark",
  description: "The rules for using StudentSpark on the app and the website.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-slate-100 px-4 py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to StudentSpark
        </Link>

        <article className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm space-y-8 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          <header className="space-y-3">
            <div className="flex items-center gap-2 text-slate-900 dark:text-white">
              <FileText className="h-6 w-6 text-indigo-500" />
              <h1 className="text-2xl font-extrabold">Terms of Service</h1>
            </div>
            <p>
              Welcome to StudentSpark! These Terms apply to everyone who uses StudentSpark, on the
              app or the website: students, teachers and lecturers, school administrators and
              finance staff, SUG officials, parents and guardians. Please read them carefully.
            </p>
            <p className="text-xs italic text-slate-400 dark:text-slate-500">
              Last updated: {LEGAL_LAST_UPDATED}
            </p>
          </header>

          <nav aria-label="Sections" className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Contents
            </p>
            <ol className="grid gap-1 sm:grid-cols-2 list-decimal list-inside text-xs">
              {TERMS_SECTIONS.map((s, i) => (
                <li key={s.title}>
                  <a href={`#section-${i + 1}`} className="hover:text-indigo-600 dark:hover:text-indigo-400">
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          {TERMS_SECTIONS.map((s, i) => (
            <section key={s.title} id={`section-${i + 1}`} className="space-y-3 scroll-mt-6">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {i + 1}. {s.title}
              </h2>
              {s.intro && <p>{s.intro}</p>}
              {s.bullets && (
                <ul className="list-disc space-y-2 pl-5 marker:text-indigo-500">
                  {s.bullets.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              )}
              {s.paragraphs?.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </section>
          ))}

          <footer className="flex items-start gap-3 rounded-2xl border border-indigo-100 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 p-4">
            <Mail className="mt-0.5 h-5 w-5 shrink-0 text-indigo-500" />
            <p>
              Questions? Contact us through Help &amp; Support in the app, or email{" "}
              <a
                href={`mailto:${LEGAL_SUPPORT_EMAIL}?subject=Terms%20Question`}
                className="font-bold text-indigo-600 dark:text-indigo-400"
              >
                {LEGAL_SUPPORT_EMAIL}
              </a>
              . See also our{" "}
              <Link href="/privacy" className="font-bold text-indigo-600 dark:text-indigo-400">
                Privacy Policy
              </Link>
              .
            </p>
          </footer>
        </article>
      </div>
    </div>
  );
}
