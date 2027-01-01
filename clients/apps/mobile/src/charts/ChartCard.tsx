import type { ReactNode } from 'react';
import { Card } from '../ui/Card';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

interface ChartCardProps {
  title: string;
  /** Shown instead of the chart while every value is zero. */
  empty: string;
  isEmpty: boolean;
  children: ReactNode;
}

export function ChartCard({ title, empty, isEmpty, children }: ChartCardProps) {
  return (
    <Card>
      <Txt look="heading">{title}</Txt>
      {isEmpty ? <Txt look="small" color={colors.slate600}>{empty}</Txt> : children}
    </Card>
  );
}
