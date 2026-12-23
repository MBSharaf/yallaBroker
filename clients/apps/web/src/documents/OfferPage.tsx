import { useQuery } from '@tanstack/react-query';
import { formatCurrency, formatDay } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { useParams } from 'react-router';
import { unitDetailQuery } from '../marketplace/queries';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { useNow } from '../session/useNow';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { documentCopy } from './copy';
import { PrintSheet, type SheetFact } from './PrintSheet';

const MONTHS = 12;

/** A price offer that a broker gives a client. It names the project, the unit and the broker's company. */
export function OfferPage() {
  const { unitId = '' } = useParams();
  const { locale } = useLocale();
  const t = documentCopy[locale];
  const user = useUser();
  const now = useNow();
  const [client, setClient] = useState('');
  const detail = useQuery(unitDetailQuery(unitId));
  return (
    <QueryView query={detail}>
      {({ summary: unit, ...more }) => {
        const money = (amount: number) => formatCurrency(amount, unit.currencyCode, locale);
        const down = more.projectDownPaymentPercent ? (unit.price * more.projectDownPaymentPercent) / 100 : null;
        const years = more.projectInstallmentYears;
        const facts: (SheetFact | false)[] = [
          client.trim() !== '' && { label: t.offerFor, value: <bdi>{client.trim()}</bdi> },
          { label: t.offerBy, value: <bdi>{user.companyName}, {user.fullName}</bdi> },
          { label: t.offerDate, value: formatDay(new Date(now).toISOString(), locale) },
          { label: t.project, value: <bdi>{unit.projectName}</bdi> },
          { label: t.unit, value: <><bdi dir="ltr">{unit.code}</bdi> · {catalogCopy[locale].unitTypes[unit.unitType]}</> },
          { label: t.area, value: t.sqm(unit.areaSqm) },
          unit.bedrooms !== null && { label: t.rooms, value: unit.bedrooms },
          Boolean(unit.floor) && { label: t.floor, value: unit.floor },
          Boolean(unit.view) && { label: t.view, value: unit.view },
          Boolean(unit.finishing) && { label: t.finishing, value: unit.finishing },
          Boolean(more.projectDeliveryDate) && { label: t.delivery, value: formatDay(more.projectDeliveryDate ?? '', locale) },
        ];
        const totals: (SheetFact | false)[] = [
          { label: t.price, value: money(unit.price) },
          down !== null && { label: t.down, value: `${money(down)} (${more.projectDownPaymentPercent}%)` },
          Boolean(years) && { label: t.years, value: t.yearsCount(years ?? 0) },
          Boolean(years) && { label: t.monthly, value: money(Math.round((unit.price - (down ?? 0)) / ((years ?? 1) * MONTHS))) },
        ];
        return (
          <PrintSheet
            title={t.offer}
            actions={<TextField label={t.clientName} value={client} maxLength={120} onChange={(event) => setClient(event.target.value)} />}
            facts={facts.filter((fact) => fact !== false)}
            totals={totals.filter((fact) => fact !== false)}
            note={t.offerNote}
          >
            {unit.coverImageUrl && <PropertyPhoto src={unit.coverImageUrl} alt={`${unit.projectName}, ${unit.code}`} className="h-64 w-full rounded-2xl object-cover" />}
          </PrintSheet>
        );
      }}
    </QueryView>
  );
}
