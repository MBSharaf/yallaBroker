import { queryOptions } from '@tanstack/react-query';
import { commissionsApi, type CommissionRecordQueryFilter } from '@yallabroker/core';

export const COMMISSIONS_KEY = ['commissions'] as const;

export const commissionsSummaryQuery = queryOptions({
  queryKey: [...COMMISSIONS_KEY, 'summary'] as const,
  queryFn: () => commissionsApi.summary(),
});

export const commissionsRecordsQuery = (filter: CommissionRecordQueryFilter = {}) =>
  queryOptions({
    queryKey: [...COMMISSIONS_KEY, 'records', filter] as const,
    queryFn: () => commissionsApi.listRecords({ pageSize: 50, ...filter }),
  });

export const commissionRecordDetailQuery = (recordId: string) =>
  queryOptions({
    queryKey: [...COMMISSIONS_KEY, 'record', recordId] as const,
    queryFn: () => commissionsApi.getRecord(recordId),
  });

export const commissionPlansQuery = queryOptions({
  queryKey: [...COMMISSIONS_KEY, 'plans'] as const,
  queryFn: () => commissionsApi.listPlans(),
});

export const commissionPlanDetailQuery = (planId: string) =>
  queryOptions({
    queryKey: [...COMMISSIONS_KEY, 'plan', planId] as const,
    queryFn: () => commissionsApi.getPlan(planId),
  });
