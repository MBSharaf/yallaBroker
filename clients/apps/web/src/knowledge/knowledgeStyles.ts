import {
  KnowledgeDocumentStatus,
  KnowledgeVisibilityMode,
  type KnowledgeDocumentStatusValue,
  type KnowledgeVisibilityModeValue,
} from '@yallabroker/core';

export type PillTone = 'neutral' | 'success' | 'gold' | 'danger';

export const VISIBILITY_TONE: Record<KnowledgeVisibilityModeValue, PillTone> = {
  [KnowledgeVisibilityMode.InternalOnly]: 'danger',
  [KnowledgeVisibilityMode.PublicApprovedBrokerages]: 'success',
  [KnowledgeVisibilityMode.MyVipPartnersOnly]: 'gold',
  [KnowledgeVisibilityMode.PlatformVipOnly]: 'gold',
};

export const DOC_STATUS_TONE: Record<KnowledgeDocumentStatusValue, PillTone> = {
  [KnowledgeDocumentStatus.Draft]: 'neutral',
  [KnowledgeDocumentStatus.Active]: 'success',
  [KnowledgeDocumentStatus.Archived]: 'danger',
};

export function formatFileSize(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
