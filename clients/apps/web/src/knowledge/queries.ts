import { queryOptions } from '@tanstack/react-query';
import {
  knowledgeApi,
  reportsApi,
  type KnowledgeFilter,
  type ReportDateRange,
} from '@yallabroker/core';

export const KNOWLEDGE_KEY = ['knowledge'] as const;
export const REPORTS_KEY = ['reports'] as const;

export const developerKnowledgeQuery = (filter: KnowledgeFilter = {}) =>
  queryOptions({
    queryKey: [...KNOWLEDGE_KEY, 'developer', filter],
    queryFn: () => knowledgeApi.listDeveloperDocuments(filter),
  });

export const libraryKnowledgeQuery = (filter: KnowledgeFilter = {}) =>
  queryOptions({
    queryKey: [...KNOWLEDGE_KEY, 'library', filter],
    queryFn: () => knowledgeApi.listLibrary(filter),
  });

export const knowledgeDetailQuery = (documentId: string, isDeveloper: boolean) =>
  queryOptions({
    queryKey: [...KNOWLEDGE_KEY, isDeveloper ? 'dev-detail' : 'lib-detail', documentId],
    queryFn: () =>
      isDeveloper
        ? knowledgeApi.getDeveloperDocument(documentId)
        : knowledgeApi.getLibraryDocument(documentId),
    enabled: documentId.length > 0,
  });

export const developerReportQuery = (range: ReportDateRange = {}) =>
  queryOptions({
    queryKey: [...REPORTS_KEY, 'developer', range],
    queryFn: () => reportsApi.getDeveloperReport(range),
  });

export const brokerageReportQuery = (range: ReportDateRange = {}) =>
  queryOptions({
    queryKey: [...REPORTS_KEY, 'brokerage', range],
    queryFn: () => reportsApi.getBrokerageReport(range),
  });
