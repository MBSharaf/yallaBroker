import { Tabs } from '@base-ui/react/tabs';
import { CompanyStatus } from '@yallabroker/core';
import { GlassCard, SegmentedTabs, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { CompanyTable } from './CompanyTable';
import { adminCopy } from '@yallabroker/core/copy';

const STAGES = { pending: CompanyStatus.Pending, review: CompanyStatus.UnderReview } as const;
type Stage = keyof typeof STAGES;

export function VerificationPage() {
  const { locale } = useLocale();
  const t = adminCopy[locale];
  const [stage, setStage] = useState<Stage>('pending');
  const [page, setPage] = useState(1);

  return (
    <GlassCard>
      <Tabs.Root
        value={stage}
        onValueChange={(next: Stage) => {
          setStage(next);
          setPage(1);
        }}
      >
        <SegmentedTabs
          label={t.filterStatus}
          options={(Object.keys(STAGES) as Stage[]).map((value) => ({
            value,
            label: t.status[STAGES[value]] ?? value,
          }))}
        />
        <Tabs.Panel value={stage} className="mt-6">
          <CompanyTable label={t.queue} filter={{ status: STAGES[stage], page }} onPage={setPage} />
        </Tabs.Panel>
      </Tabs.Root>
    </GlassCard>
  );
}
