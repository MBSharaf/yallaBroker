import { api } from './client';

export interface ClientRules {
  protectionDays: number;
  responseHours: number;
}

export interface FollowUp {
  id: string;
  leadId: string;
  leadReferenceCode: string;
  customerFullName: string;
  assignedUserId: string;
  assignedDisplayName: string;
  title: string;
  dueAtUtc: string;
  doneAtUtc: string | null;
}

export const UnitHoldStatus = { Requested: 1, Active: 2, Refused: 3, Released: 4, Ended: 5, TurnedIntoDeal: 6 } as const;
export type UnitHoldStatusValue = (typeof UnitHoldStatus)[keyof typeof UnitHoldStatus];

export interface UnitHold {
  id: string;
  developerName: string;
  brokerageTenantId: string;
  brokerageName: string;
  requestedByName: string;
  projectId: string;
  projectName: string;
  unitId: string;
  unitCode: string;
  leadId: string | null;
  customerFullName: string | null;
  hours: number;
  note: string | null;
  status: UnitHoldStatusValue;
  decisionReason: string | null;
  decidedByName: string | null;
  requestedAtUtc: string;
  endsAtUtc: string | null;
}

/** Client protection, follow-ups and unit holds, for developers and brokerages. */
export const clientControl = {
  rules: () => api.get<ClientRules>('/crm/client-rules'),
  saveRules: (rules: ClientRules) => api.put<ClientRules>('/crm/client-rules', rules),
  /** Without `leadIds`, every client and deal of the employee moves. */
  moveClients: (body: { fromUserId: string; toUserId: string; leadIds?: string[] }) =>
    api.post<{ clients: number; deals: number }>('/crm/clients/move', body),
  followUps: (leadId?: string) => api.get<FollowUp[]>(`/crm/follow-ups${leadId ? `?leadId=${leadId}` : ''}`),
  planFollowUp: (leadId: string, body: { title: string; dueAtUtc: string }) => api.post<FollowUp>(`/crm/leads/${leadId}/follow-ups`, body),
  completeFollowUp: (id: string) => api.post<FollowUp>(`/crm/follow-ups/${id}/done`),
  removeFollowUp: (id: string) => api.delete(`/crm/follow-ups/${id}`),
  holds: () => api.get<UnitHold[]>('/crm/unit-holds'),
  requestHold: (body: { unitId: string; hours: number; leadId?: string | null; note?: string | null }) => api.post<UnitHold>('/crm/unit-holds', body),
  decideHold: (id: string, body: { approve: boolean; reason?: string }) => api.post<UnitHold>(`/crm/unit-holds/${id}/decision`, body),
  releaseHold: (id: string) => api.post<UnitHold>(`/crm/unit-holds/${id}/release`),
};
