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

export const admin = {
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
