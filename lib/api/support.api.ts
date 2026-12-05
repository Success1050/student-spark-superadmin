import { apiClient } from "./client";
import { webApiClient, WEB_API_BASE_URL } from "./web-client";

export type SupportTicketStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
export type SupportTicketChannel = "PLATFORM" | "SCHOOL";

export interface SupportMessage {
  id: string;
  isStaffReply: boolean;
  isMine: boolean;
  authorName: string;
  authorAvatarUrl?: string | null;
  body: string;
  imageUrls: string[];
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  reference: string;
  channel: SupportTicketChannel;
  status: SupportTicketStatus;
  statusLabel: string;
  title: string;
  description: string;
  imageUrls: string[];
  creatorRole: string;
  creatorRoleLabel: string;
  handledBy: string;
  school: { id: string; name: string } | null;
  createdBy: { id: string; fullName: string | null; email?: string; avatarUrl?: string | null };
  messageCount: number;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  messages?: SupportMessage[];
}

export interface PlatformSupportContact {
  email: string;
  phone: string;
  whatsapp: string;
  whatsappUrl: string | null;
  isDefault?: boolean;
}

export interface SupportContactResponse {
  success: boolean;
  channel: SupportTicketChannel;
  platform: PlatformSupportContact | null;
  school: { id: string; name: string; email: string | null; phone: string | null; logoUrl: string | null } | null;
  message?: string;
}

export interface StaffTicketList {
  success: boolean;
  tickets: SupportTicket[];
  total: number;
  page: number;
  limit: number;
  counts: Record<SupportTicketStatus, number>;
}

export interface TicketListParams {
  status?: string;
  search?: string;
  page?: number;
}

export interface CreateTicketPayload {
  title: string;
  description: string;
  imageUrls: string[];
}

function qs(params: TicketListParams = {}) {
  const q = new URLSearchParams();
  if (params.status) q.set("status", params.status);
  if (params.search) q.set("search", params.search);
  if (params.page) q.set("page", String(params.page));
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** Public contact (no sign-in) for the public support page. */
export async function fetchPublicSupportContact(): Promise<SupportContactResponse | null> {
  try {
    const res = await fetch(`${WEB_API_BASE_URL}/support/contact`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as SupportContactResponse;
  } catch {
    return null;
  }
}

/** Signed-in web portal users (students, teachers, parents, finance, school admins). */
export const supportApi = {
  contact: () => webApiClient.get<SupportContactResponse>("/support/contact"),
  uploadImage: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return webApiClient.post<{ success: boolean; url: string }>("/support/uploads", form, { timeoutMs: 60_000 });
  },
  create: (payload: CreateTicketPayload) =>
    webApiClient.post<{ success: boolean; ticket: SupportTicket; message: string }>("/support/tickets", payload),
  listMine: (status?: string) =>
    webApiClient.get<{ success: boolean; tickets: SupportTicket[] }>(`/support/tickets${qs({ status })}`),
  getMine: (id: string) => webApiClient.get<{ success: boolean; ticket: SupportTicket }>(`/support/tickets/${id}`),
  reply: (id: string, body: string, imageUrls: string[] = []) =>
    webApiClient.post<{ success: boolean; ticket: SupportTicket }>(`/support/tickets/${id}/messages`, { body, imageUrls }),
  close: (id: string) => webApiClient.post<{ success: boolean; ticket: SupportTicket }>(`/support/tickets/${id}/close`),

  // School admin inbox (tickets from people in the school)
  schoolList: (params: TicketListParams) => webApiClient.get<StaffTicketList>(`/support/school/tickets${qs(params)}`),
  schoolGet: (id: string) => webApiClient.get<{ success: boolean; ticket: SupportTicket }>(`/support/school/tickets/${id}`),
  schoolReply: (id: string, body: string, imageUrls: string[] = []) =>
    webApiClient.post<{ success: boolean; ticket: SupportTicket }>(`/support/school/tickets/${id}/messages`, {
      body,
      imageUrls,
    }),
  schoolStatus: (id: string, status: SupportTicketStatus) =>
    webApiClient.patch<{ success: boolean; ticket: SupportTicket }>(`/support/school/tickets/${id}/status`, { status }),
};

/** Super admin console (StudentSpark support inbox + contact settings). */
export const superAdminSupportApi = {
  list: async (params: TicketListParams) => {
    const { data } = await apiClient.get<StaffTicketList>(`/super-admin/support/tickets${qs(params)}`);
    return data;
  },
  get: async (id: string) => {
    const { data } = await apiClient.get<{ success: boolean; ticket: SupportTicket }>(`/super-admin/support/tickets/${id}`);
    return data;
  },
  reply: async (id: string, body: string, imageUrls: string[] = []) => {
    const { data } = await apiClient.post<{ success: boolean; ticket: SupportTicket }>(
      `/super-admin/support/tickets/${id}/messages`,
      { body, imageUrls },
    );
    return data;
  },
  setStatus: async (id: string, status: SupportTicketStatus) => {
    const { data } = await apiClient.patch<{ success: boolean; ticket: SupportTicket }>(
      `/super-admin/support/tickets/${id}/status`,
      { status },
    );
    return data;
  },
  uploadImage: async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    const { data } = await apiClient.post<{ success: boolean; url: string }>("/support/uploads", form, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 60_000,
    });
    return data;
  },
  getContact: async () => {
    const { data } = await apiClient.get<{ success: boolean; contact: PlatformSupportContact }>(
      "/super-admin/settings/support-contact",
    );
    return data;
  },
  saveContact: async (payload: { email: string; phone: string; whatsapp: string }) => {
    const { data } = await apiClient.put<{ success: boolean; contact: PlatformSupportContact; message: string }>(
      "/super-admin/settings/support-contact",
      payload,
    );
    return data;
  },
};
