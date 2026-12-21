import { DealStatus, LeadStatus, type DealStatusValue, type LeadStatusValue } from '@yallabroker/core';
import type { StatusPillProps } from '@yallabroker/ui';

type PillTone = NonNullable<StatusPillProps['tone']>;

export const LEAD_STATUS_TONE: Record<LeadStatusValue, PillTone> = {
  [LeadStatus.Pending]: 'gold',
  [LeadStatus.UnderReview]: 'neutral',
  [LeadStatus.Accepted]: 'success',
  [LeadStatus.Rejected]: 'danger',
  [LeadStatus.UpdateRequested]: 'gold',
  [LeadStatus.Converted]: 'success',
  [LeadStatus.Archived]: 'neutral',
};

export const DEAL_STATUS_TONE: Record<DealStatusValue, PillTone> = {
  [DealStatus.NewLead]: 'neutral',
  [DealStatus.UnderReview]: 'neutral',
  [DealStatus.Accepted]: 'success',
  [DealStatus.Contacted]: 'neutral',
  [DealStatus.Viewing]: 'gold',
  [DealStatus.Negotiation]: 'gold',
  [DealStatus.Reserved]: 'success',
  [DealStatus.Contracted]: 'success',
  [DealStatus.Sold]: 'success',
  [DealStatus.Lost]: 'danger',
  [DealStatus.Rejected]: 'danger',
};

export function leadStatusTone(status: number): PillTone {
  return LEAD_STATUS_TONE[status as LeadStatusValue] ?? 'neutral';
}

export function dealStatusTone(status: number): PillTone {
  return DEAL_STATUS_TONE[status as DealStatusValue] ?? 'neutral';
}
