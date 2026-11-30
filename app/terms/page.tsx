import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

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

        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm space-y-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-2 text-slate-900 dark:text-white">
            <FileText className="h-6 w-6 text-indigo-500" />
            <h1 className="text-2xl font-extrabold">Terms of Service</h1>
          </div>
          <p>
            By using StudentSpark Web, PWA, or Mobile applications, you agree to uphold academic integrity during proctored CBT exams, tournaments, and attendance check-ins.
          </p>
          <p>
            Digital textbooks and handouts purchased in the E-Library are watermarked and licensed solely for personal study. Unauthorized redistribution is prohibited.
          </p>
        </div>
      </div>
    </div>
  );
}
