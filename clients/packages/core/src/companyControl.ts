import { api } from './client';
import type { PagedList } from './marketplace';

export interface CommissionObjection {
  id: string;
  openedByName: string;
  message: string;
  createdAtUtc: string;
  reply: string | null;
  repliedByName: string | null;
  repliedAtUtc: string | null;
}

export const LOG_AREAS = ['units', 'clients', 'money', 'team'] as const;
export type LogArea = (typeof LOG_AREAS)[number];

export interface CompanyLogItem {
  id: number;
  timestampUtc: string;
  action: string;
  entityType: string;
  entityId: string;
  actorName: string | null;
  /** JSON objects of the changed values. */
  before: string | null;
  after: string | null;
  refused: boolean;
}

export const TargetSubject = { Employee: 1, Brokerage: 2 } as const;
export type TargetSubjectValue = (typeof TargetSubject)[keyof typeof TargetSubject];

export interface SaveSalesTarget {
  /** First day of the month, as yyyy-mm-dd. */
  month: string;
  subject: TargetSubjectValue;
  subjectId: string;
  deals: number;
  salesValue: number;
}

export interface SalesTarget extends SaveSalesTarget {
  id: string;
  subjectName: string;
  dealsDone: number;
  salesDone: number;
}

export const PriceApprovalStatus = { Waiting: 1, Approved: 2, Refused: 3 } as const;
export type PriceApprovalStatusValue = (typeof PriceApprovalStatus)[keyof typeof PriceApprovalStatus];

export interface PriceApproval {
  id: string;
  projectId: string;
  projectName: string;
  unitId: string;
  unitCode: string;
  currentPrice: number;
  newPrice: number;
  currencyCode: string;
  note: string | null;
  requestedByName: string | null;
  createdAtUtc: string;
  status: PriceApprovalStatusValue;
  decidedByName: string | null;
  decidedAtUtc: string | null;
  decisionReason: string | null;
}

/** Objections, Excel files, the company log, targets and price approvals. */
export const companyControl = {
  objections: (recordId: string) => api.get<CommissionObjection[]>(`/commissions/records/${recordId}/objections`),
  object: (recordId: string, text: string) => api.post<CommissionObjection>(`/commissions/records/${recordId}/objections`, { text }),
  answerObjection: (id: string, text: string) => api.post<CommissionObjection>(`/commissions/objections/${id}/answer`, { text }),
  clientsFile: (lang: string) => api.file(`/crm/leads/export?lang=${lang}`),
  unitsFile: (projectId: string, lang: string) => api.file(`/developer/units/export?projectId=${projectId}&lang=${lang}`),
  log: (page: number, area?: LogArea) => api.get<PagedList<CompanyLogItem>>(`/team/company-log?page=${page}${area ? `&area=${area}` : ''}`),
  targets: (month: string) => api.get<SalesTarget[]>(`/crm/targets?month=${month}`),
  saveTarget: (target: SaveSalesTarget) => api.put<SalesTarget[]>('/crm/targets', target),
  removeTarget: (id: string) => api.delete(`/crm/targets/${id}`),
  /** Null: no limit, so nobody has to ask. */
  priceRule: () => api.get<{ maxDropPercent: number | null }>('/developer/price-rule'),
  savePriceRule: (maxDropPercent: number | null) => api.put<{ maxDropPercent: number | null }>('/developer/price-rule', { maxDropPercent }),
  priceApprovals: () => api.get<PriceApproval[]>('/developer/price-approvals'),
  askPriceApproval: (unitId: string, body: { price: number; note?: string }) => api.post<PriceApproval>(`/developer/units/${unitId}/price-approvals`, body),
  decidePriceApproval: (id: string, body: { approve: boolean; reason?: string }) => api.post<PriceApproval>(`/developer/price-approvals/${id}/decision`, body),
};
