import Link from "next/link";
import { ArrowLeft, HelpCircle, Mail, ShieldCheck } from "lucide-react";

export default function SupportPage() {
  const faqs = [
    {
      q: "How do iPhone users install StudentSpark as an app?",
      a: "Open StudentSpark in Safari on your iPhone, tap the Share button at the bottom toolbar, then select 'Add to Home Screen'. It launches full-screen like a native app.",
    },
    {
      q: "Why was I signed out on another device?",
      a: "For account & exam security, StudentSpark allows one active session per account per school. Signing in on a new browser or phone automatically signs out the older session.",
    },
    {
      q: "How does exam anti-cheat protection work?",
      a: "Timed Quizzes, Mock CBTs, and Olympiads monitor tab switches, window focus loss, copy/paste, and DevTools shortcuts. Exceeding the warning limit auto-submits or disqualifies the attempt.",
    },
  ];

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

        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-center gap-3">
            <HelpCircle className="h-7 w-7 text-indigo-500" />
            <div>
              <h1 className="text-2xl font-extrabold">Help &amp; Support</h1>
              <p className="text-xs text-slate-500">
                Frequently asked questions for students, educators, parents &amp; admins.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {faqs.map((f) => (
              <div
                key={f.q}
                className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-1.5"
              >
                <h2 className="text-sm font-bold">{f.q}</h2>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {f.a}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-4 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <Mail className="h-4 w-4 text-indigo-500" />
              support@studentspark.ng
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <Link href="/privacy" className="hover:underline">Privacy</Link> ·{" "}
              <Link href="/terms" className="hover:underline">Terms</Link>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
