import { queryOptions } from '@tanstack/react-query';
import {
  crmApi,
  type DealQueryFilter,
  type LeadQueryFilter,
  type PipelineQueryFilter,
} from '@yallabroker/core';

export const CRM_KEY = ['crm'] as const;

export const crmLeadsQuery = (filter: LeadQueryFilter = {}) =>
  queryOptions({
    queryKey: [...CRM_KEY, 'leads', filter] as const,
    queryFn: () => crmApi.listLeads({ pageSize: 50, ...filter }),
  });

export const crmLeadDetailQuery = (leadId: string) =>
  queryOptions({
    queryKey: [...CRM_KEY, 'lead', leadId] as const,
    queryFn: () => crmApi.getLead(leadId),
  });

export const crmDealsQuery = (filter: DealQueryFilter = {}) =>
  queryOptions({
    queryKey: [...CRM_KEY, 'deals', filter] as const,
    queryFn: () => crmApi.listDeals({ pageSize: 50, ...filter }),
  });

export const crmDealDetailQuery = (dealId: string) =>
  queryOptions({
    queryKey: [...CRM_KEY, 'deal', dealId] as const,
    queryFn: () => crmApi.getDeal(dealId),
  });

export const crmPipelineQuery = (filter: PipelineQueryFilter = {}) =>
  queryOptions({
    queryKey: [...CRM_KEY, 'pipeline', filter] as const,
    queryFn: () => crmApi.pipeline({ pageSize: 50, ...filter }),
  });
