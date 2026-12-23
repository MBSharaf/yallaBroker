import { queryOptions } from '@tanstack/react-query';
import { clientControl } from '@yallabroker/core';
import { CRM_KEY } from '../crm/queries';

export const FOLLOW_UPS_KEY = [...CRM_KEY, 'follow-ups'] as const;
export const HOLDS_KEY = [...CRM_KEY, 'holds'] as const;
export const RULES_KEY = [...CRM_KEY, 'rules'] as const;

export const followUpsQuery = (leadId?: string) =>
  queryOptions({ queryKey: [...FOLLOW_UPS_KEY, leadId ?? 'mine'], queryFn: () => clientControl.followUps(leadId) });

export const holdsQuery = queryOptions({ queryKey: HOLDS_KEY, queryFn: clientControl.holds });

export const rulesQuery = queryOptions({ queryKey: RULES_KEY, queryFn: clientControl.rules });
