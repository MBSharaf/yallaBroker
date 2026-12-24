import { queryOptions } from '@tanstack/react-query';
import { clientControl, companyControl, crmApi, team } from '@yallabroker/core';

/** Every client, deal, hold and reminder. Refreshing it reloads all of them. */
export const CRM_KEY = ['mobile', 'crm'];
export const HOLDS_KEY = [...CRM_KEY, 'holds'];
export const FOLLOW_UPS_KEY = [...CRM_KEY, 'follow-ups'];
export const RULES_KEY = [...CRM_KEY, 'rules'];
export const TARGETS_KEY = [...CRM_KEY, 'targets'];
export const APPROVALS_KEY = ['developer', 'price-approvals'];
export const PRICE_RULE_KEY = ['developer', 'price-rule'];

/** The other company changes these at any moment, so every visit asks for them again. */
const staleTime = 0;

export const holdsQuery = queryOptions({ staleTime, queryKey: HOLDS_KEY, queryFn: clientControl.holds });
export const followUpsQuery = (leadId?: string) => queryOptions({ staleTime, queryKey: [...FOLLOW_UPS_KEY, leadId ?? 'mine'], queryFn: () => clientControl.followUps(leadId) });
export const rulesQuery = queryOptions({ queryKey: RULES_KEY, queryFn: clientControl.rules });
export const targetsQuery = (month: string) => queryOptions({ queryKey: [...TARGETS_KEY, month], queryFn: () => companyControl.targets(month) });
export const approvalsQuery = queryOptions({ staleTime, queryKey: APPROVALS_KEY, queryFn: companyControl.priceApprovals });
export const priceRuleQuery = queryOptions({ queryKey: PRICE_RULE_KEY, queryFn: companyControl.priceRule });
export const objectionsQuery = (recordId: string) => queryOptions({ staleTime, queryKey: ['mobile', 'commissions', 'objections', recordId], queryFn: () => companyControl.objections(recordId) });
export const projectLeadsQuery = (projectId: string) => queryOptions({ staleTime, queryKey: [...CRM_KEY, 'project-leads', projectId], queryFn: () => crmApi.listLeads({ projectId, pageSize: 100 }) });
export const allLeadsQuery = queryOptions({ queryKey: [...CRM_KEY, 'all-leads'], queryFn: () => crmApi.listLeads({ pageSize: 100 }) });
export const membersQuery = queryOptions({ queryKey: ['team', 'members'], queryFn: () => team.members() });
