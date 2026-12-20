"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CheckCircle2,
  Clock,
  Lock,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolFinanceApi } from "@/lib/api/finance-parent.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { ModalDialog } from "@/components/ui/ModalDialog";

function formatNaira(kobo?: number | null): string {
  return `₦${Number((kobo || 0) / 100).toLocaleString()}`;
}

export default function SchoolFinanceStructuresPage() {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const roleUpper = String(user?.role || "").toUpperCase();
  const isAdmin = roleUpper === "SCHOOL_ADMIN" || roleUpper === "SUPER_ADMIN";
  const isBursar = roleUpper === "SCHOOL_FINANCE";

  const [classFilter, setClassFilter] = useState("ALL");
  const [bulkApproving, setBulkApproving] = useState(false);

  // Create / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingFee, setEditingFee] = useState<any | null>(null);
  const [feeTitle, setFeeTitle] = useState("");
  const [feeCode, setFeeCode] = useState("");
  const [feeScope, setFeeScope] = useState("WHOLE_SCHOOL");
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState("");
  const [selectedDeptId, setSelectedDeptId] = useState("");
  const [feeLevelName, setFeeLevelName] = useState("");
  const [billingPeriod, setBillingPeriod] = useState<
    "PER_SESSION" | "PER_SEMESTER" | "PER_TERM" | "ONE_TIME"
  >("PER_TERM");
  const [feeSession, setFeeSession] = useState("2025/2026");
  const [feeSemester, setFeeSemester] = useState("First Term");
  const [selectedTermId, setSelectedTermId] = useState("");
  const [selectedPaymentAccountId, setSelectedPaymentAccountId] = useState("");
  const [feeItems, setFeeItems] = useState<Array<{ name: string; amountKobo: number }>>([
    { name: "Tuition Fee", amountKobo: 5000000 },
    { name: "ICT / Portal Access", amountKobo: 1500000 },
  ]);
  const [newItemName, setNewItemName] = useState("");
  const [newItemAmountNaira, setNewItemAmountNaira] = useState("");
  const [savingFee, setSavingFee] = useState(false);

  // Reject Modal state
  const [rejectingFee, setRejectingFee] = useState<any | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  const { data: configOptions } = useQuery({
    queryKey: ["web", "finance", "config-options"],
    queryFn: () => schoolFinanceApi.configOptions(),
  });

  const { data: structures = [], isLoading, refetch } = useQuery({
    queryKey: ["web", "finance", "fee-structures"],
    queryFn: () => schoolFinanceApi.feeStructures(),
  });

  const { data: accounts = [] } = useQuery({
    queryKey: ["web", "finance", "accounts"],
    queryFn: () => schoolFinanceApi.accounts(),
  });

  const isTertiary = Boolean(configOptions?.school?.isTertiary);
  const classesList: any[] = useMemo(() => configOptions?.classes || [], [configOptions]);
  const unitsList: any[] = useMemo(() => configOptions?.units || [], [configOptions]);
  const deptsList: any[] = useMemo(() => configOptions?.departments || [], [configOptions]);

  const activeTermObj = useMemo(() => {
    const sessions: any[] = configOptions?.sessions || [];
    for (const s of sessions) {
      const current = (s.terms || []).find((t: any) => t.isCurrent);
      if (current) return { ...current, sessionName: s.name };
    }
    const fallbackSess = sessions.find((s) => s.isCurrent) || sessions[0];
    const fallbackTerm = fallbackSess?.terms?.[0];
    return fallbackTerm
      ? { ...fallbackTerm, sessionName: fallbackSess?.name || "2025/2026" }
      : null;
  }, [configOptions]);

  const filteredStructures = useMemo(() => {
    if (classFilter === "ALL") return structures;
    if (classFilter === "WHOLE_SCHOOL") {
      return structures.filter((f: any) => f.targetScope === "WHOLE_SCHOOL");
    }
    return structures.filter(
      (f: any) => f.classId === classFilter || f.class?.id === classFilter,
    );
  }, [structures, classFilter]);

  const pendingFees = useMemo(
    () =>
      structures.filter(
        (f: any) =>
          f.approvalStatus === "PENDING_APPROVAL" ||
          (!f.isPublished && f.approvalStatus !== "REJECTED"),
      ),
    [structures],
  );

  const openCreateModal = () => {
    setEditingFee(null);
    setFeeTitle("");
    setFeeCode("");
    setFeeSession(activeTermObj?.sessionName || "2025/2026");
    setSelectedTermId(activeTermObj?.id || "");
    setFeeSemester(
      activeTermObj?.name || (isTertiary ? "First Semester" : "First Term"),
    );

    if (!isTertiary && classesList.length > 0) {
      setFeeScope("LEVEL_OR_CLASS");
      setBillingPeriod("PER_TERM");
      setSelectedClassIds([classesList[0].id]);
    } else {
      setFeeScope("WHOLE_SCHOOL");
      setBillingPeriod(isTertiary ? "PER_SESSION" : "PER_TERM");
      setSelectedClassIds([]);
    }

    setSelectedUnitId("");
    setSelectedDeptId("");
    setFeeLevelName("");
    setSelectedPaymentAccountId("");
    setFeeItems([
      { name: "Tuition Fee", amountKobo: 5000000 },
      { name: "ICT / Portal Access", amountKobo: 1500000 },
    ]);
    setNewItemName("");
    setNewItemAmountNaira("");
    setModalOpen(true);
  };

  const openEditModal = (fee: any) => {
    setEditingFee(fee);
    setFeeTitle(fee.title || "");
    setFeeCode(fee.code || "");
    setFeeScope(fee.targetScope || "WHOLE_SCHOOL");
    setBillingPeriod(fee.billingPeriod || "PER_TERM");
    setFeeSession(fee.sessionName || "2025/2026");
    setFeeSemester(fee.term?.name || fee.termOrSemester || "");
    setSelectedTermId(fee.termId || "");
    setSelectedClassIds(fee.classId ? [fee.classId] : []);
    setSelectedUnitId(fee.unitId || "");
    setSelectedDeptId(fee.departmentId || "");
    setFeeLevelName(fee.levelName || "");
    setSelectedPaymentAccountId(fee.paymentAccountId || "");
    setFeeItems(
      (fee.feeItems || []).map((it: any) => ({
        name: it.name,
        amountKobo: it.amountKobo,
      })),
    );
    setNewItemName("");
    setNewItemAmountNaira("");
    setModalOpen(true);
  };

  const handleAddItem = () => {
    if (!newItemName.trim() || !newItemAmountNaira.trim()) {
      toast.error("Enter item name and Naira amount.");
      return;
    }
    const amt = parseFloat(newItemAmountNaira);
    if (Number.isNaN(amt) || amt <= 0) {
      toast.error("Enter a valid positive amount.");
      return;
    }
    setFeeItems((prev) => [
      ...prev,
      { name: newItemName.trim(), amountKobo: Math.round(amt * 100) },
    ]);
    setNewItemName("");
    setNewItemAmountNaira("");
  };

  const handleSaveFee = async (approveAndPublish = false) => {
    if (savingFee) return;
    if (!feeTitle.trim() || !feeCode.trim() || feeItems.length === 0) {
      toast.error("Provide Title, Code, and at least one breakdown fee item.");
      return;
    }
    if (
      feeScope === "LEVEL_OR_CLASS" &&
      selectedClassIds.length === 0 &&
      !feeLevelName.trim()
    ) {
      toast.error("Select at least one Class or enter a Level Name.");
      return;
    }
    if (feeScope === "FACULTY" && !selectedUnitId) {
      toast.error("Select the target Faculty / Section.");
      return;
    }
    if (feeScope === "DEPARTMENT" && !selectedDeptId) {
      toast.error("Select the target Department.");
      return;
    }

    const dto: any = {
      title: feeTitle.trim(),
      code: feeCode.trim().toUpperCase(),
      sessionName: feeSession.trim() || undefined,
      termId: selectedTermId || undefined,
      termOrSemester: feeSemester.trim() || undefined,
      targetScope: feeScope,
      billingPeriod,
      classIds:
        feeScope === "LEVEL_OR_CLASS" && selectedClassIds.length > 0
          ? selectedClassIds
          : undefined,
      classId:
        feeScope === "LEVEL_OR_CLASS" && selectedClassIds.length === 1
          ? selectedClassIds[0]
          : undefined,
      levelName:
        feeScope === "LEVEL_OR_CLASS" && feeLevelName.trim()
          ? feeLevelName.trim()
          : undefined,
      unitId: feeScope === "FACULTY" ? selectedUnitId : undefined,
      departmentId: feeScope === "DEPARTMENT" ? selectedDeptId : undefined,
      paymentAccountId: selectedPaymentAccountId || undefined,
      items: feeItems.map((it, idx) => ({ ...it, sortOrder: idx })),
      autoGenerateInvoices: true,
    };

    setSavingFee(true);
    try {
      if (editingFee) {
        await schoolFinanceApi.updateFeeStructure(editingFee.id, {
          ...dto,
          approveAndPublish,
        });
        toast.success(
          approveAndPublish
            ? "Fee structure updated, approved & invoices published!"
            : isBursar
              ? "Fee revised & submitted for School Admin approval."
              : "Fee structure updated!",
        );
      } else {
        const res = await schoolFinanceApi.createFeeStructure(dto);
        toast.success(
          isBursar
            ? "Fee submitted to School Admin for approval."
            : `Fee created${res?.generatedInvoicesCount ? ` · ${res.generatedInvoicesCount} invoices generated` : ""}!`,
        );
      }
      setModalOpen(false);
      await refetch();
      queryClient.invalidateQueries({ queryKey: ["web", "finance"] });
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSavingFee(false);
    }
  };

  const handleApproveAllPending = async () => {
    if (!isAdmin || pendingFees.length === 0 || bulkApproving) return;
    setBulkApproving(true);
    try {
      for (const fee of pendingFees) {
        await schoolFinanceApi.approveFeeStructure(fee.id, true);
      }
      toast.success(`Approved & published ${pendingFees.length} pending fee structures!`);
      await refetch();
      queryClient.invalidateQueries({ queryKey: ["web", "finance"] });
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setBulkApproving(false);
    }
  };

  const totalPreviewKobo = feeItems.reduce((sum, it) => sum + (it.amountKobo || 0), 0);

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-finance"
        eyebrow={isTertiary ? "Faculty, Dept & Level Fee Models" : "Class & Term Fee Models"}
        title="Fee Structures"
        subtitle={
          isBursar
            ? "Create itemized fee schedules & revise pending fees before School Admin approval."
            : "Create school-wide or multi-class fee schedules, approve drafts, and issue student invoices."
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {isAdmin && pendingFees.length > 1 && (
              <button
                type="button"
                disabled={bulkApproving}
                onClick={handleApproveAllPending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {bulkApproving ? "Approving..." : `Approve All Pending (${pendingFees.length})`}
              </button>
            )}
            <button
              data-tour="fees-new"
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" /> New Fee
            </button>
          </div>
        }
      />

      {/* Class Filter Bar */}
      <div data-tour="fees-filter" className="flex flex-wrap gap-1.5 text-xs">
        <button
          type="button"
          onClick={() => setClassFilter("ALL")}
          className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer ${
            classFilter === "ALL"
              ? "bg-indigo-600 text-white"
              : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          }`}
        >
          All Fees ({structures.length})
        </button>
        <button
          type="button"
          onClick={() => setClassFilter("WHOLE_SCHOOL")}
          className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer ${
            classFilter === "WHOLE_SCHOOL"
              ? "bg-indigo-600 text-white"
              : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          }`}
        >
          Whole School
        </button>
        {classesList.map((cls: any) => (
          <button
            key={cls.id}
            type="button"
            onClick={() => setClassFilter(cls.id)}
            className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer ${
              classFilter === cls.id
                ? "bg-indigo-600 text-white"
                : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            }`}
          >
            {cls.name}
          </button>
        ))}
      </div>

      {/* Structures Grid */}
      {isLoading ? (
        <p className="text-xs text-slate-500">Loading fee structures...</p>
      ) : filteredStructures.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
          No fee structures match this filter. Click &ldquo;+ New Fee&rdquo; above to configure tuition or levies.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
          {filteredStructures.map((fs: any) => {
            const isPending =
              fs.approvalStatus === "PENDING_APPROVAL" ||
              (!fs.isPublished && fs.approvalStatus !== "REJECTED");
            const isRejected = fs.approvalStatus === "REJECTED";
            const isLive = !isPending && !isRejected;

            const targetText = fs.class?.name
              ? `Class: ${fs.class.name}`
              : fs.department?.name
                ? `Dept: ${fs.department.name}`
                : fs.unit?.name
                  ? `Faculty: ${fs.unit.name}`
                  : fs.levelName
                    ? `Level: ${fs.levelName}`
                    : "Whole School";

            return (
              <div
                key={fs.id}
                className={`rounded-2xl border bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3 flex flex-col justify-between ${
                  isPending ? "border-amber-400" : "border-slate-200/80 dark:border-slate-800/80"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                        isPending
                          ? "bg-amber-100 text-amber-800"
                          : isRejected
                            ? "bg-rose-100 text-rose-700"
                            : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {isPending ? (
                        <>
                          <Clock className="h-3 w-3" /> PENDING ADMIN APPROVAL
                        </>
                      ) : isRejected ? (
                        <>
                          <XCircle className="h-3 w-3" /> DECLINED BY ADMIN
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3 w-3" /> APPROVED & LIVE
                        </>
                      )}
                    </span>

                    <span className="rounded-lg bg-purple-50 dark:bg-purple-950/50 px-2 py-0.5 text-[10.5px] font-bold text-purple-700 dark:text-purple-300">
                      {fs.billingPeriod === "PER_TERM"
                        ? "Per Term"
                        : fs.billingPeriod === "PER_SEMESTER"
                          ? "Per Semester"
                          : fs.billingPeriod === "ONE_TIME"
                            ? "One-Time"
                            : "Per Session"}
                    </span>
                  </div>

                  <div>
                    <p className="font-mono text-[11px] font-bold text-indigo-600">{fs.code}</p>
                    <h3 className="text-sm font-extrabold">{fs.title}</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {targetText} · {fs.term?.name || fs.termOrSemester || fs.sessionName || "Active Period"}
                    </p>
                  </div>

                  <p className="text-xl font-black text-emerald-600">
                    {formatNaira(fs.totalAmountKobo)}
                  </p>

                  {Array.isArray(fs.feeItems) && fs.feeItems.length > 0 && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 space-y-1">
                      {fs.feeItems.map((item: any, idx: number) => (
                        <div key={idx} className="flex justify-between text-[11px]">
                          <span className="text-slate-600 dark:text-slate-300">{item.name}</span>
                          <strong>{formatNaira(item.amountKobo)}</strong>
                        </div>
                      ))}
                    </div>
                  )}

                  {fs.rejectionReason && isRejected && (
                    <p className="rounded-lg bg-rose-50 dark:bg-rose-950/40 p-2 text-[11px] text-rose-700 dark:text-rose-300">
                      Decline Note: {fs.rejectionReason}
                    </p>
                  )}

                  <p className="text-[11px] text-slate-400">
                    {fs._count?.invoices ?? 0} Invoices Issued
                  </p>
                </div>

                {/* Role-based Actions */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  {isAdmin && (isPending || isRejected) && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(fs)}
                        className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 font-bold text-indigo-700 cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" /> Review & Modify
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await schoolFinanceApi.approveFeeStructure(fs.id, true);
                          toast.success("Approved & published!");
                          await refetch();
                          queryClient.invalidateQueries({ queryKey: ["web", "finance"] });
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 py-1.5 font-bold text-white cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Go Live
                      </button>
                      {isPending && (
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingFee(fs);
                            setRejectionReason("");
                          }}
                          className="rounded-xl border border-rose-200 px-3 py-1.5 font-bold text-rose-600 cursor-pointer"
                        >
                          Decline
                        </button>
                      )}
                    </div>
                  )}

                  {isAdmin && isLive && (
                    <button
                      type="button"
                      onClick={() => openEditModal(fs)}
                      className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 px-3 py-1.5 font-bold text-indigo-600 cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" /> Modify Fee
                    </button>
                  )}

                  {isBursar && (isPending || isRejected) && (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(fs)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 py-2 font-bold text-indigo-700 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit / Revise Fee
                      </button>
                      {isPending && (
                        <p className="rounded-lg bg-amber-50 p-2 text-center text-[11px] text-amber-800">
                          Submitted to School Admin for approval before invoices publish.
                        </p>
                      )}
                    </div>
                  )}

                  {isBursar && isLive && (
                    <p className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/30 p-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      Approved & Live — Locked (Bursar cannot edit approved fee structures)
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE / EDIT FEE STRUCTURE MODAL */}
      <ModalDialog
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingFee(null);
        }}
        title={
          editingFee
            ? isAdmin
              ? "Review & Modify Fee Structure"
              : "Edit Pending Fee Structure"
            : "Create Fee Structure"
        }
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4 text-xs">
          <div data-tour="fees-title" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200">Fee Title *</label>
              <input
                required
                value={feeTitle}
                onChange={(e) => setFeeTitle(e.target.value)}
                placeholder={isTertiary ? "e.g. 2025/2026 Tuition Fee" : "e.g. JSS 1 First Term Fees"}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200">Fee Code *</label>
              <input
                required
                value={feeCode}
                onChange={(e) => setFeeCode(e.target.value.toUpperCase())}
                placeholder="e.g. JSS1-T1-2026"
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono uppercase"
              />
            </div>
          </div>

          {/* Target Scope */}
          <div data-tour="fees-scope" className="space-y-1.5">
            <label className="font-bold text-slate-700 dark:text-slate-200">Target Scope *</label>
            <div className="flex flex-wrap gap-1.5">
              {(isTertiary
                ? [
                    { key: "WHOLE_SCHOOL", label: "Whole School" },
                    { key: "LEVEL_OR_CLASS", label: "Specific Class / Level" },
                    { key: "FACULTY", label: "Faculty / Section" },
                    { key: "DEPARTMENT", label: "Department" },
                  ]
                : [
                    { key: "WHOLE_SCHOOL", label: "Whole School" },
                    { key: "LEVEL_OR_CLASS", label: "Specific Class(es)" },
                  ]
              ).map((sc) => (
                <button
                  key={sc.key}
                  type="button"
                  onClick={() => setFeeScope(sc.key)}
                  className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer ${
                    feeScope === sc.key
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>

          {/* Multi-Class / Level Picker */}
          {feeScope === "LEVEL_OR_CLASS" && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-bold">
                  Select Class(es) Sharing This Fee ({selectedClassIds.length} checked)
                </label>
                {classesList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const allIds = classesList.map((c: any) => c.id);
                      const allSelected = allIds.every((id) => selectedClassIds.includes(id));
                      setSelectedClassIds(allSelected ? [] : allIds);
                    }}
                    className="font-bold text-indigo-600 hover:underline cursor-pointer"
                  >
                    {classesList.every((c: any) => selectedClassIds.includes(c.id))
                      ? "Clear All"
                      : "Select All"}
                  </button>
                )}
              </div>
              {classesList.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {classesList.map((cls: any) => {
                    const active = selectedClassIds.includes(cls.id);
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() =>
                          setSelectedClassIds((prev) =>
                            prev.includes(cls.id)
                              ? prev.filter((id) => id !== cls.id)
                              : [...prev, cls.id],
                          )
                        }
                        className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer ${
                          active
                            ? "bg-indigo-600 text-white"
                            : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                        }`}
                      >
                        {cls.name}
                      </button>
                    );
                  })}
                </div>
              )}
              {selectedClassIds.length > 1 && (
                <p className="rounded-lg bg-indigo-50 dark:bg-indigo-950/40 p-2 text-[11px] text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  Stretching this fee across {selectedClassIds.length} classes at once.
                </p>
              )}
              {(isTertiary || classesList.length === 0) && (
                <input
                  value={feeLevelName}
                  onChange={(e) => setFeeLevelName(e.target.value)}
                  placeholder="Or enter Level Name (e.g. 100L, 200L)"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
              )}
            </div>
          )}

          {isTertiary && feeScope === "FACULTY" && (
            <select
              value={selectedUnitId}
              onChange={(e) => setSelectedUnitId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            >
              <option value="">Select Faculty / Section *</option>
              {unitsList.map((u: any) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.code})
                </option>
              ))}
            </select>
          )}

          {isTertiary && feeScope === "DEPARTMENT" && (
            <select
              value={selectedDeptId}
              onChange={(e) => setSelectedDeptId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            >
              <option value="">Select Department *</option>
              {deptsList.map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          )}

          {/* Billing Period */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 dark:text-slate-200">
              Billing Frequency *
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(isTertiary
                ? [
                    { key: "PER_SESSION", label: "Per Session (Annual)" },
                    { key: "PER_SEMESTER", label: "Per Semester" },
                    { key: "ONE_TIME", label: "One-Time Levy" },
                  ]
                : [
                    { key: "PER_TERM", label: "Per Term" },
                    { key: "ONE_TIME", label: "One-Time Levy" },
                  ]
              ).map((bp) => (
                <button
                  key={bp.key}
                  type="button"
                  onClick={() => setBillingPeriod(bp.key as any)}
                  className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer ${
                    billingPeriod === bp.key
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  }`}
                >
                  {bp.label}
                </button>
              ))}
            </div>
          </div>

          {/* Locked Active Term Banner */}
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 p-3 flex items-center gap-2.5">
            <Lock className="h-4 w-4 text-indigo-600 shrink-0" />
            <div>
              <p className="font-extrabold text-indigo-900 dark:text-indigo-200">
                {isTertiary
                  ? `Active Period: ${feeSession} • ${feeSemester}`
                  : `Active Term: ${feeSemester}`}
              </p>
              <p className="text-[11px] text-slate-500">
                Locked to current active {isTertiary ? "semester / session" : "term"}.
              </p>
            </div>
          </div>

          {/* Settlement Bank Account */}
          {accounts.length > 0 && (
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200">
                Settlement Bank Account
              </label>
              <select
                value={selectedPaymentAccountId}
                onChange={(e) => setSelectedPaymentAccountId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              >
                <option value="">Auto (Default Account)</option>
                {accounts.map((acc: any) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.bankName} · {acc.accountNumber} ({acc.accountName})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Fee Items Breakdown Builder */}
          <div data-tour="fees-items" className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold">
                Fee Items Breakdown ({feeItems.length})
              </span>
              <span className="font-black text-emerald-600 text-sm">
                Total: {formatNaira(totalPreviewKobo)}
              </span>
            </div>

            {feeItems.map((it, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-950 px-3 py-2"
              >
                <span className="font-semibold">
                  {idx + 1}. {it.name}
                </span>
                <div className="flex items-center gap-3">
                  <strong className="text-indigo-600">{formatNaira(it.amountKobo)}</strong>
                  <button
                    type="button"
                    onClick={() => setFeeItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-rose-500 hover:text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="Item Name (e.g. Exam & Lab Fee)"
                className="flex-[2] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
              <input
                type="number"
                value={newItemAmountNaira}
                onChange={(e) => setNewItemAmountNaira(e.target.value)}
                placeholder="₦ Amount"
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono"
              />
              <button
                type="button"
                onClick={handleAddItem}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 font-bold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          </div>

          {editingFee &&
          isAdmin &&
          (editingFee.approvalStatus === "PENDING_APPROVAL" ||
            editingFee.approvalStatus === "REJECTED") ? (
            <div data-tour="fees-save" className="flex gap-2">
              <button
                type="button"
                disabled={savingFee}
                onClick={() => handleSaveFee(false)}
                className="flex-1 rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer"
              >
                Save Modifications
              </button>
              <button
                type="button"
                disabled={savingFee}
                onClick={() => handleSaveFee(true)}
                className="flex-[1.3] rounded-xl bg-emerald-600 py-2.5 font-bold text-white cursor-pointer"
              >
                Save & Approve Live
              </button>
            </div>
          ) : (
            <button
              data-tour="fees-save"
              type="button"
              disabled={savingFee}
              onClick={() => handleSaveFee(false)}
              className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 py-2.5 font-bold text-white cursor-pointer disabled:opacity-60"
            >
              {savingFee
                ? "Saving..."
                : editingFee
                  ? isBursar
                    ? "Update & Resubmit for Approval"
                    : "Save Fee Modifications"
                  : isBursar
                    ? "Submit Fee for School Admin Approval"
                    : "Publish & Auto-Generate Invoices"}
            </button>
          )}
        </div>
      </ModalDialog>

      {/* REJECT REASON MODAL */}
      <ModalDialog
        open={Boolean(rejectingFee)}
        onClose={() => setRejectingFee(null)}
        title="Decline Fee Structure"
        subtitle={
          rejectingFee
            ? `${rejectingFee.title} (${formatNaira(rejectingFee.totalAmountKobo)})`
            : undefined
        }
      >
        <div className="space-y-3 text-xs">
          <textarea
            rows={4}
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            placeholder="Specify what needs to be corrected by the Bursar..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setRejectingFee(null)}
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!rejectionReason.trim()) {
                  toast.error("Please enter a reason for declining.");
                  return;
                }
                await schoolFinanceApi.rejectFeeStructure(
                  rejectingFee.id,
                  rejectionReason.trim(),
                );
                setRejectingFee(null);
                toast.info("Fee structure declined & Bursar notified.");
                await refetch();
              }}
              className="flex-1 rounded-xl bg-rose-600 py-2 font-bold text-white cursor-pointer"
            >
              Confirm Decline
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
