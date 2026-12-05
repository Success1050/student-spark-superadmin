"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, KeyRound, Loader2, Lock, PauseCircle, PlayCircle, Plus, Share2, Trash2, UserCog } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import {
  schoolAdminsApi,
  type SchoolAdminCredentialSlip,
  type SchoolAdminRow,
} from "@/lib/api/school-admins.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { ADMIN_PERMISSION_OPTIONS, adminPermissionLabel, useAdminAccess } from "@/lib/auth/admin-access";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { DataTableSkeleton, EmptyState } from "@/components/ui/DataState";
import { REAL_EMAIL_HINT, validateRealEmail } from "@/lib/utils/email-validation";

const inputClass =
  "w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none";

function formatDate(value?: string | null) {
  if (!value) return "Never";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${label} copied`);
  } catch {
    toast.error("Could not copy. Please copy it by hand.");
  }
}

function slipText(slip: SchoolAdminCredentialSlip) {
  const access = slip.fullAccess
    ? "Full access"
    : (slip.permissionLabels?.length ? slip.permissionLabels : slip.permissions.map(adminPermissionLabel)).join(", ");
  return [
    `StudentSpark admin login for ${slip.schoolName}`,
    `Name: ${slip.fullName || ""}`,
    `Email: ${slip.email}`,
    slip.loginId ? `Login ID: ${slip.loginId}` : null,
    slip.schoolCode ? `School code: ${slip.schoolCode}` : null,
    `Password: ${slip.initialPassword}`,
    `Access: ${access}`,
    "You will be asked to set a new password when you first sign in.",
  ]
    .filter(Boolean)
    .join("\n");
}

function AreaPicker({
  fullAccess,
  setFullAccess,
  permissions,
  setPermissions,
}: {
  fullAccess: boolean;
  setFullAccess: (v: boolean) => void;
  permissions: string[];
  setPermissions: (v: string[]) => void;
}) {
  const toggle = (key: string) =>
    setPermissions(permissions.includes(key) ? permissions.filter((p) => p !== key) : [...permissions, key]);
  return (
    <div className="space-y-3">
      <label className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3 cursor-pointer">
        <input
          type="checkbox"
          className="mt-1"
          checked={fullAccess}
          onChange={(e) => setFullAccess(e.target.checked)}
        />
        <span>
          <span className="block text-sm font-bold text-slate-900 dark:text-white">Full access</span>
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            Can do everything you can, including managing admins.
          </span>
        </span>
      </label>
      {!fullAccess && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Choose what this admin can use:</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {ADMIN_PERMISSION_OPTIONS.map((opt) => (
              <label
                key={opt.key}
                className="flex items-start gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 cursor-pointer hover:border-indigo-300"
              >
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={permissions.includes(opt.key)}
                  onChange={() => toggle(opt.key)}
                />
                <span>
                  <span className="block text-xs font-bold text-slate-900 dark:text-white">{opt.label}</span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">{opt.description}</span>
                </span>
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function SchoolAdminsPage() {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";
  const access = useAdminAccess();

  const queryKey = ["web", "school-admin", "admins", schoolId];
  const { data, isLoading } = useQuery({
    queryKey,
    queryFn: () => schoolAdminsApi.list(schoolId),
    enabled: Boolean(schoolId) && access.canManageAdmins,
  });
  const admins: SchoolAdminRow[] = data?.admins || [];
  const refresh = () => queryClient.invalidateQueries({ queryKey });

  // Add admin
  const [addOpen, setAddOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullAccess, setFullAccess] = useState(false);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Edit access
  const [editing, setEditing] = useState<SchoolAdminRow | null>(null);
  const [editFull, setEditFull] = useState(false);
  const [editPerms, setEditPerms] = useState<string[]>([]);

  // Credentials shown once
  const [slip, setSlip] = useState<SchoolAdminCredentialSlip | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const resetAddForm = () => {
    setFullName("");
    setEmail("");
    setPassword("");
    setFullAccess(false);
    setPermissions([]);
  };

  const handleCreate = async () => {
    if (!fullName.trim()) return toast.error("Enter the admin's full name.");
    const emailError = validateRealEmail(email);
    if (emailError) return toast.error(emailError);
    if (password && password.trim().length < 8) return toast.error("Password must be at least 8 characters.");
    if (!fullAccess && permissions.length === 0) return toast.error("Pick at least one area, or give full access.");
    setSaving(true);
    try {
      const res = await schoolAdminsApi.create(schoolId, {
        fullName: fullName.trim(),
        email: email.trim(),
        password: password.trim() || undefined,
        fullAccess,
        permissions: fullAccess ? [] : permissions,
      });
      toast.success("Admin added");
      setAddOpen(false);
      resetAddForm();
      setSlip(res.credentialSlip);
      refresh();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (a: SchoolAdminRow) => {
    setEditing(a);
    setEditFull(a.fullAccess);
    setEditPerms(a.permissions || []);
  };

  const handleSaveAccess = async () => {
    if (!editing) return;
    if (!editFull && editPerms.length === 0) return toast.error("Pick at least one area, or give full access.");
    setSaving(true);
    try {
      await schoolAdminsApi.update(schoolId, editing.membershipId, {
        fullAccess: editFull,
        permissions: editFull ? [] : editPerms,
      });
      toast.success("Access updated");
      setEditing(null);
      refresh();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (a: SchoolAdminRow, action: "reset" | "suspend" | "reactivate" | "remove") => {
    const name = a.fullName || a.email || "this admin";
    const confirmText: Record<typeof action, string> = {
      reset: `Make a new password for ${name}? Their old password will stop working.`,
      suspend: `Suspend ${name}? They won't be able to sign in until you turn them back on.`,
      reactivate: `Let ${name} sign in again?`,
      remove: `Remove ${name} as an admin? This can't be undone.`,
    };
    if (!window.confirm(confirmText[action])) return;
    setBusyId(a.membershipId);
    try {
      if (action === "reset") {
        const res = await schoolAdminsApi.resetPassword(schoolId, a.membershipId);
        setSlip(res.credentialSlip);
        toast.success("New password made");
      } else if (action === "suspend") {
        await schoolAdminsApi.suspend(schoolId, a.membershipId);
        toast.success("Admin suspended");
      } else if (action === "reactivate") {
        await schoolAdminsApi.reactivate(schoolId, a.membershipId);
        toast.success("Admin can sign in again");
      } else {
        await schoolAdminsApi.remove(schoolId, a.membershipId);
        toast.success("Admin removed");
      }
      refresh();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleShare = async () => {
    if (!slip) return;
    const text = slipText(slip);
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({ title: "StudentSpark admin login", text });
        return;
      } catch {
        // Cancelled or not allowed: fall back to copy.
      }
    }
    void copyText(text, "Login details");
  };

  if (!access.canManageAdmins) {
    return (
      <div className="space-y-6">
        <PortalPageHeader backHref="/school-admin" title="Admins & Access" />
        <EmptyState icon={Lock} title="Only the main admin can manage admins" description="Ask the main admin for access." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="School team"
        title="Admins & Access"
        subtitle="Add other admins to help you. Choose what each one can use, then give them their email and password."
        actions={
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" /> Add admin
          </button>
        }
      />

      {isLoading ? (
        <DataTableSkeleton />
      ) : admins.length === 0 ? (
        <EmptyState icon={UserCog} title="No admins yet" description="Add an admin to help you run the school." />
      ) : (
        <div className="grid gap-3">
          {admins.map((a) => {
            const busy = busyId === a.membershipId;
            const suspended = a.status === "SUSPENDED";
            return (
              <div
                key={a.membershipId}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/80 p-4 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{a.fullName || a.email}</p>
                      {a.isYou && (
                        <span className="rounded-full bg-indigo-100 dark:bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                          You
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          a.fullAccess
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                        }`}
                      >
                        {a.fullAccess ? "Full access" : "Limited access"}
                      </span>
                      {suspended && (
                        <span className="rounded-full bg-rose-100 dark:bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                          Suspended
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {a.email}
                      {a.loginId ? ` · ${a.loginId}` : ""}
                    </p>
                    {!a.fullAccess && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {a.permissions.map((p) => (
                          <span
                            key={p}
                            className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300"
                          >
                            {adminPermissionLabel(p)}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="mt-2 text-[11px] text-slate-400">
                      Last sign-in: {formatDate(a.lastLoginAt)}
                      {a.createdByName ? ` · Added by ${a.createdByName}` : ""}
                    </p>
                  </div>
                  {!a.isYou && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {busy && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openEdit(a)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Edit access
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runAction(a, "reset")}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <KeyRound className="h-3.5 w-3.5" /> New password
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runAction(a, suspended ? "reactivate" : "suspend")}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {suspended ? <PlayCircle className="h-3.5 w-3.5" /> : <PauseCircle className="h-3.5 w-3.5" />}
                        {suspended ? "Turn on" : "Suspend"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runAction(a, "remove")}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-500/30 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ModalDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add admin"
        subtitle="They sign in with this email and password."
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Full name</label>
              <input className={inputClass} value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Email</label>
              <input
                className={inputClass}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@gmail.com"
              />
              <p className="mt-1 text-[11px] text-slate-400">{REAL_EMAIL_HINT}</p>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Password (optional)
            </label>
            <input
              className={inputClass}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Leave empty to make one for you"
            />
            <p className="mt-1 text-[11px] text-slate-400">They will set their own password when they first sign in.</p>
          </div>
          <AreaPicker
            fullAccess={fullAccess}
            setFullAccess={setFullAccess}
            permissions={permissions}
            setPermissions={setPermissions}
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleCreate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Add admin
            </button>
          </div>
        </div>
      </ModalDialog>

      <ModalDialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Edit access"
        subtitle={editing?.fullName || editing?.email || undefined}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          <AreaPicker
            fullAccess={editFull}
            setFullAccess={setEditFull}
            permissions={editPerms}
            setPermissions={setEditPerms}
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveAccess}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save
            </button>
          </div>
        </div>
      </ModalDialog>

      <ModalDialog
        open={Boolean(slip)}
        onClose={() => setSlip(null)}
        title="Login details"
        subtitle="This password is shown only once. Copy or share it now."
      >
        {slip && (
          <div className="space-y-3">
            {[
              { label: "Email", value: slip.email },
              ...(slip.loginId ? [{ label: "Login ID", value: slip.loginId }] : []),
              ...(slip.schoolCode ? [{ label: "School code", value: slip.schoolCode }] : []),
              { label: "Password", value: slip.initialPassword },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500">{row.label}</p>
                  <p className="truncate font-mono text-sm font-bold text-slate-900 dark:text-white">{row.value}</p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(row.value, row.label)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs font-semibold"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
              </div>
            ))}
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Access:{" "}
              {slip.fullAccess
                ? "Full access"
                : (slip.permissionLabels?.length ? slip.permissionLabels : slip.permissions.map(adminPermissionLabel)).join(", ")}
            </p>
            <p className="rounded-xl bg-indigo-50 dark:bg-indigo-500/10 px-3 py-2 text-xs text-indigo-700 dark:text-indigo-300">
              Send these details to the new admin in a private message (for example WhatsApp or SMS). They will set a new
              password when they first sign in.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => copyText(slipText(slip), "Login details")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-semibold"
              >
                <Copy className="h-4 w-4" /> Copy all
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-sm font-bold text-white hover:bg-indigo-500"
              >
                <Share2 className="h-4 w-4" /> Share
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
