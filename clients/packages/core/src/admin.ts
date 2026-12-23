import { api, query } from './client';
import type { DocumentRequirement, UploadedDocument } from './onboarding';

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  hasNextPage: boolean;
}

export interface CompanyListItem {
  id: string;
  name: string;
  legalName: string;
  companyType: number;
  status: number;
  commercialRegisterNo: string;
  goeicRegistryNo: string | null;
  officialEmail: string;
  isPlatformVip: boolean;
  uploadedDocumentsCount: number;
  createdAtUtc: string;
}

export interface CompanyDetail extends CompanyListItem {
  countryCode?: string;
  taxCardNo: string;
  phoneNumber: string;
  address: string;
  contactPersonName: string;
  rejectionReason: string | null;
  suspensionReason: string | null;
  requirements: DocumentRequirement[];
  /** Newest first. A document that was sent again appears once per upload. */
  documents: UploadedDocument[];
  missingRequiredDocumentCodes: string[];
}

export interface CompanyFilter {
  status?: number;
  companyType?: number;
  search?: string;
  page?: number;
  pageSize?: number;
}

const company = (id: string) => `/admin/companies/${id}`;

export const AdminUserStatus = { Active: 1, Deactivated: 2, Deleted: 3, Blocked: 4 } as const;

export interface AdminCompanyUser {
  id: string;
  fullName: string;
  email: string;
  isCompanyOwner: boolean;
  status: (typeof AdminUserStatus)[keyof typeof AdminUserStatus];
  emailConfirmed: boolean;
  mfaEnabled: boolean;
  lastLoginAtUtc: string | null;
  createdAtUtc: string;
}

export interface CompanyNote {
  id: string;
  authorName: string;
  body: string;
  createdAtUtc: string;
}

export const admin = {
  users: (companyId: string) => api.get<AdminCompanyUser[]>(`${company(companyId)}/users`),
  setUserBlocked: (companyId: string, userId: string, blocked: boolean, reason?: string) =>
    api.post<AdminCompanyUser>(`${company(companyId)}/users/${userId}/block`, { blocked, reason }),
  notes: (companyId: string) => api.get<CompanyNote[]>(`${company(companyId)}/notes`),
  writeNote: (companyId: string, body: string) => api.post<CompanyNote>(`${company(companyId)}/notes`, { body }),
  companies: (filter: CompanyFilter) =>
    api.get<Page<CompanyListItem>>(`/admin/companies${query({ ...filter })}`),
  company: (id: string) => api.get<CompanyDetail>(company(id)),
  startReview: (id: string) => api.post(`${company(id)}/under-review`),
  approve: (id: string) => api.post(`${company(id)}/approve`),
  reject: (id: string, reason: string, allowResubmission: boolean) =>
    api.post(`${company(id)}/reject`, { reason, allowResubmission }),
  suspend: (id: string, reason: string) => api.post(`${company(id)}/suspend`, { reason }),
  reactivate: (id: string) => api.post(`${company(id)}/reactivate`),
  setVip: (id: string, isPlatformVip: boolean) =>
    api.patch(`${company(id)}/platform-vip`, { isPlatformVip }),
  requirements: () => api.get<DocumentRequirement[]>('/admin/verification-requirements'),
  saveRequirement: (requirement: DocumentRequirement) =>
    api.put<DocumentRequirement>('/admin/verification-requirements', requirement),
};
