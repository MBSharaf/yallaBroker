import { queryOptions } from '@tanstack/react-query';
import { clientControl, companyControl } from '@yallabroker/core';
import { CRM_KEY } from '../crm/queries';

export const FOLLOW_UPS_KEY = [...CRM_KEY, 'follow-ups'] as const;
export const HOLDS_KEY = [...CRM_KEY, 'holds'] as const;
export const RULES_KEY = [...CRM_KEY, 'rules'] as const;

export const followUpsQuery = (leadId?: string) =>
  queryOptions({ queryKey: [...FOLLOW_UPS_KEY, leadId ?? 'mine'], queryFn: () => clientControl.followUps(leadId) });

export const holdsQuery = queryOptions({ queryKey: HOLDS_KEY, queryFn: clientControl.holds });

export const rulesQuery = queryOptions({ queryKey: RULES_KEY, queryFn: clientControl.rules });

export const TARGETS_KEY = [...CRM_KEY, 'targets'] as const;
export const APPROVALS_KEY = ['developer', 'price-approvals'] as const;
export const PRICE_RULE_KEY = ['developer', 'price-rule'] as const;

export const targetsQuery = (month: string) => queryOptions({ queryKey: [...TARGETS_KEY, month], queryFn: () => companyControl.targets(month) });

export const approvalsQuery = queryOptions({ queryKey: APPROVALS_KEY, queryFn: companyControl.priceApprovals });

export const priceRuleQuery = queryOptions({ queryKey: PRICE_RULE_KEY, queryFn: companyControl.priceRule });

export const objectionsQuery = (recordId: string) =>
  queryOptions({ queryKey: ['commissions', 'objections', recordId], queryFn: () => companyControl.objections(recordId) });
