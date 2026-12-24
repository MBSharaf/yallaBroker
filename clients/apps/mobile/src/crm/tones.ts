import { DealStatus, LeadStatus } from '@yallabroker/core';
import type { Tone } from '../ui/Pill';

export const leadTone = (status: number): Tone =>
  status === LeadStatus.Accepted || status === LeadStatus.Converted
    ? 'success'
    : status === LeadStatus.Rejected
      ? 'danger'
      : status === LeadStatus.Pending || status === LeadStatus.UpdateRequested
        ? 'gold'
        : 'neutral';

const GOOD: number[] = [DealStatus.Accepted, DealStatus.Reserved, DealStatus.Contracted, DealStatus.Sold];
export const dealTone = (status: number): Tone =>
  GOOD.includes(status) ? 'success' : status === DealStatus.Lost || status === DealStatus.Rejected ? 'danger' : status === DealStatus.Viewing || status === DealStatus.Negotiation ? 'gold' : 'neutral';
