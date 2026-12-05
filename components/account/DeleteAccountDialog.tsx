"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2, X } from "lucide-react";
import { webAuthApi } from "@/lib/api/web-auth.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { useWebAuthStore } from "@/store/web-auth.store";

/** Asks for the password (when the account has one) and "DELETE", then deletes and signs out. */
export function DeleteAccountDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const user = useWebAuthStore((s) => s.user);
  const logout = useWebAuthStore((s) => s.logout);
  const needsPassword = user?.hasPassword !== false;
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  const close = () => {
    if (deleting) return;
    setPassword("");
    setConfirmText("");
    setError("");
    onClose();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (needsPassword && !password) {
      setError("Enter your password.");
      return;
    }
    if (confirmText.trim() !== "DELETE") {
      setError("Type DELETE to confirm.");
      return;
    }
    setError("");
    setDeleting(true);
    try {
      await webAuthApi.deleteAccount({ password: needsPassword ? password : undefined, confirm: "DELETE" });
      toast.success("Your account has been deleted.");
      logout();
      router.replace("/auth/login");
    } catch (err) {
      setError(extractWebApiError(err));
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/60" onClick={close} />
      <form
        onSubmit={submit}
        className="relative w-full max-w-md space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-sm shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <p className="flex items-center gap-2 text-base font-bold text-rose-600 dark:text-rose-300">
            <Trash2 className="h-4 w-4" />
            Delete account
          </p>
          <button type="button" onClick={close} aria-label="Close" className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-slate-600 dark:text-slate-300">
          This removes your name, email, photo and personal study content (notes, quizzes, plans). You
          can&apos;t undo this. Your school keeps its records, such as grades and fees.
        </p>
        {needsPassword && (
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">Password</label>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>
        )}
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Type <strong>DELETE</strong> to confirm
          </label>
          <input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="DELETE"
            className="w-full rounded-xl border border-rose-300 dark:border-rose-500/40 bg-white dark:bg-slate-950 px-3 py-2"
          />
        </div>
        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={close}
            disabled={deleting}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={deleting || confirmText.trim() !== "DELETE"}
            className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white disabled:opacity-40 cursor-pointer"
          >
            {deleting ? "Deleting..." : "Delete my account"}
          </button>
        </div>
      </form>
    </div>
  );
}
