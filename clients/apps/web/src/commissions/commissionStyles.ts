import { CommissionStatus, type CommissionStatusValue } from '@yallabroker/core';
import type { StatusPillProps } from '@yallabroker/ui';

type PillTone = NonNullable<StatusPillProps['tone']>;

export const COMMISSION_STATUS_TONE: Record<CommissionStatusValue, PillTone> = {
  [CommissionStatus.Pending]: 'neutral',
  [CommissionStatus.Eligible]: 'gold',
  [CommissionStatus.Approved]: 'success',
  [CommissionStatus.PartiallyPaid]: 'gold',
  [CommissionStatus.Paid]: 'success',
  [CommissionStatus.Cancelled]: 'danger',
};

export function commissionStatusTone(status: number): PillTone {
  return COMMISSION_STATUS_TONE[status as CommissionStatusValue] ?? 'neutral';
}
