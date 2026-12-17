import { webApiClient } from "./web-client";

export const schoolFinanceApi = {
  analytics: () => webApiClient.get<any>("/finance/analytics"),
  configOptions: () => webApiClient.get<any>("/finance/config-options"),
  pendingTransfers: () => webApiClient.get<any[]>("/finance/transfer-evidence/pending"),
  reviewTransfer: (id: string, body: { status: "APPROVED" | "REJECTED"; reviewNotes?: string }) =>
    webApiClient.post<any>(`/finance/transfer-evidence/${encodeURIComponent(id)}/review`, body),
  reconcileCsv: (body: {
    fileName?: string;
    csvText?: string;
    csvBase64?: string;
    paymentAccountId?: string;
  }) => webApiClient.post<any>("/finance/reconciliation/csv", body),

  invoices: (params?: {
    status?: string;
    search?: string;
    classId?: string;
    feeStructureId?: string;
    termId?: string;
    sessionId?: string;
    paidDateFrom?: string;
    paidDateTo?: string;
    page?: number;
    limit?: number;
  }) => {
    const q = new URLSearchParams();
    if (params?.status && params.status !== "ALL") q.set("status", params.status);
    if (params?.search) q.set("search", params.search);
    if (params?.classId && params.classId !== "ALL") q.set("classId", params.classId);
    if (params?.feeStructureId) q.set("feeStructureId", params.feeStructureId);
    if (params?.termId) q.set("termId", params.termId);
    if (params?.sessionId) q.set("sessionId", params.sessionId);
    if (params?.paidDateFrom) q.set("paidDateFrom", params.paidDateFrom);
    if (params?.paidDateTo) q.set("paidDateTo", params.paidDateTo);
    if (params?.page) q.set("page", String(params.page));
    if (params?.limit) q.set("limit", String(params.limit));
    const qs = q.toString() ? `?${q.toString()}` : "";
    return webApiClient.get<{ total: number; page: number; limit: number; invoices: any[] }>(
      `/finance/students/invoices${qs}`,
    );
  },

  receipts: (params?: {
    search?: string;
    channel?: string;
    classId?: string;
    termId?: string;
    sessionId?: string;
    paidDateFrom?: string;
    paidDateTo?: string;
    page?: number;
    limit?: number;
  }) => {
    const q = new URLSearchParams();
    if (params?.search) q.set("search", params.search);
    if (params?.channel && params.channel !== "ALL") q.set("channel", params.channel);
    if (params?.classId && params.classId !== "ALL") q.set("classId", params.classId);
    if (params?.termId) q.set("termId", params.termId);
    if (params?.sessionId) q.set("sessionId", params.sessionId);
    if (params?.paidDateFrom) q.set("paidDateFrom", params.paidDateFrom);
    if (params?.paidDateTo) q.set("paidDateTo", params.paidDateTo);
    if (params?.page) q.set("page", String(params.page));
    if (params?.limit) q.set("limit", String(params.limit));
    const qs = q.toString() ? `?${q.toString()}` : "";
    return webApiClient.get<{ total: number; page: number; limit: number; receipts: any[] }>(
      `/finance/receipts${qs}`,
    );
  },

  classPaymentReport: (
    classId: string,
    params: {
      paymentStatus: "PAID" | "PARTIALLY_PAID" | "UNPAID";
      paidDateFrom?: string;
      paidDateTo?: string;
      search?: string;
      termId?: string;
      sessionId?: string;
    },
  ) => {
    const q = new URLSearchParams();
    q.set("paymentStatus", params.paymentStatus);
    if (params.termId) q.set("termId", params.termId);
    if (params.sessionId) q.set("sessionId", params.sessionId);
    if (params.paidDateFrom) q.set("paidDateFrom", params.paidDateFrom);
    if (params.paidDateTo) q.set("paidDateTo", params.paidDateTo);
    if (params.search) q.set("search", params.search);
    return webApiClient.get<any>(
      `/finance/classes/${encodeURIComponent(classId)}/payment-report?${q.toString()}`,
    );
  },

  recordWalkIn: (body: {
    invoiceId: string;
    amountKobo: number;
    channel: "CASH" | "POS" | "BANK_TRANSFER";
    posTerminalRef?: string;
    bankTellerNo?: string;
    notes?: string;
  }) => webApiClient.post<any>("/finance/walk-in", body),

  feeStructures: (params?: { targetScope?: string; classId?: string; unitId?: string; departmentId?: string }) => {
    const q = new URLSearchParams();
    if (params?.targetScope) q.set("targetScope", params.targetScope);
    if (params?.classId) q.set("classId", params.classId);
    if (params?.unitId) q.set("unitId", params.unitId);
    if (params?.departmentId) q.set("departmentId", params.departmentId);
    const qs = q.toString() ? `?${q.toString()}` : "";
    return webApiClient.get<any[]>(`/finance/fee-structures${qs}`);
  },
  createFeeStructure: (body: any) => webApiClient.post<any>("/finance/fee-structures", body),
  updateFeeStructure: (id: string, body: any) =>
    webApiClient.patch<any>(`/finance/fee-structures/${encodeURIComponent(id)}`, body),
  approveFeeStructure: (id: string, autoGenerateInvoices = true) =>
    webApiClient.patch<any>(`/finance/fee-structures/${encodeURIComponent(id)}/approve`, {
      autoGenerateInvoices,
    }),
  rejectFeeStructure: (id: string, reason: string) =>
    webApiClient.patch<any>(`/finance/fee-structures/${encodeURIComponent(id)}/reject`, {
      reason,
    }),

  accounts: () => webApiClient.get<any[]>("/finance/accounts"),
  banks: () => webApiClient.get<any[]>("/finance/banks"),
  resolveAccount: (bankCode: string, accountNumber: string) =>
    webApiClient.get<any>(
      `/finance/resolve-account?bankCode=${encodeURIComponent(bankCode)}&accountNumber=${encodeURIComponent(accountNumber)}`,
    ),
  createAccount: (body: any) => webApiClient.post<any>("/finance/accounts", body),
  updateAccount: (id: string, body: any) =>
    webApiClient.patch<any>(`/finance/accounts/${encodeURIComponent(id)}`, body),
  setDefaultAccount: (id: string) =>
    webApiClient.patch<any>(`/finance/accounts/${encodeURIComponent(id)}/default`, {}),
  deleteAccount: (id: string) =>
    webApiClient.delete<any>(`/finance/accounts/${encodeURIComponent(id)}`),

  verifyReceiptQr: (token: string) =>
    webApiClient.get<any>(`/finance/receipt/verify/${encodeURIComponent(token)}`),
  verifyClearanceToken: (token: string) =>
    webApiClient.get<any>(`/finance/clearance/verify/${encodeURIComponent(token)}`),

  adminBroadcasts: () => webApiClient.get<any>("/portals/admin-broadcasts"),
};

export const parentPortalApi = {
  dashboard: () => webApiClient.getRaw<any>("/portals/parent/dashboard"),
  /** Link another child using the parent code printed on the child's login slip. */
  linkChildByCode: (code: string) =>
    webApiClient.post<any>("/parent/link-child-by-code", { code }),
  linkChild: (body: { schoolCode: string; matricOrAdmissionNo: string }) =>
    webApiClient.post<any>("/portals/parent/link-child", body),
  childReport: (studentId: string, termId?: string) =>
    webApiClient.get<any>(
      `/portals/parent/children/${encodeURIComponent(studentId)}/report${termId ? `?termId=${encodeURIComponent(termId)}` : ""}`,
    ),
  circulars: () => webApiClient.getRaw<any>("/portals/circulars"),
  myApplications: () => webApiClient.getRaw<any>("/portals/admissions/my-applications"),
  initPaystack: (invoiceId: string) =>
    webApiClient.post<any>("/finance/paystack/init", { invoiceId }),
  verifyPaystack: (invoiceId: string, paystackReference: string) =>
    webApiClient.post<any>("/finance/paystack/verify", { invoiceId, paystackReference }),
};
