import React from "react";
import { Loader2 } from "lucide-react";

export default function ConsoleLoading() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-center py-4">
        <div className="inline-flex items-center gap-2.5 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-xs">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
          <span>Loading section...</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={idx}
            className="h-28 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60 animate-pulse"
          />
        ))}
      </div>

      <div className="h-72 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60 animate-pulse" />
    </div>
  );
}
