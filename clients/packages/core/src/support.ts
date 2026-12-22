import type { Page } from './admin';
import { api, query } from './client';

export const SupportTicketStatus = { Open: 1, Answered: 2, Solved: 3 } as const;
export type SupportTicketStatusValue = (typeof SupportTicketStatus)[keyof typeof SupportTicketStatus];

/** The server refuses any other topic. */
export const SUPPORT_TOPICS = ['projects', 'clients', 'chats', 'billing', 'team', 'other'] as const;
export type SupportTopic = (typeof SUPPORT_TOPICS)[number];

export interface SupportTicket {
  id: string;
  reference: string;
  subject: string;
  topic: SupportTopic;
  status: SupportTicketStatusValue;
  companyName: string;
  companyType: number;
  openedByName: string;
  createdAtUtc: string;
  lastMessageAtUtc: string;
}

export interface SupportMessage {
  id: string;
  isFromPlatform: boolean;
  /** Null for a customer when the platform team wrote it. */
  authorName: string | null;
  body: string;
  createdAtUtc: string;
}

export interface SupportTicketDetail {
  ticket: SupportTicket;
  messages: SupportMessage[];
}

export interface SupportQueue {
  tickets: Page<SupportTicket>;
  openCount: number;
}

export interface OpenSupportTicket {
  subject: string;
  topic: SupportTopic;
  message: string;
}

export const supportApi = {
  list: () => api.get<SupportTicket[]>('/support/tickets'),
  get: (id: string) => api.get<SupportTicketDetail>(`/support/tickets/${id}`),
  open: (body: OpenSupportTicket) => api.post<SupportTicketDetail>('/support/tickets', body),
  send: (id: string, message: string) => api.post<SupportTicketDetail>(`/support/tickets/${id}/messages`, { message }),
};

/** The platform team's side of the same tickets. */
export const adminSupportApi = {
  list: (status?: SupportTicketStatusValue) => api.get<SupportQueue>(`/admin/support/tickets${query({ status, pageSize: 100 })}`),
  get: (id: string) => api.get<SupportTicketDetail>(`/admin/support/tickets/${id}`),
  send: (id: string, message: string) => api.post<SupportTicketDetail>(`/admin/support/tickets/${id}/messages`, { message }),
  solve: (id: string) => api.post<SupportTicketDetail>(`/admin/support/tickets/${id}/solve`),
};
