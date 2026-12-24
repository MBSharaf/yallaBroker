import { formatMoney } from '@yallabroker/core';
import { Pairs, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { marketCopy } from './copy';

const PAYMENTS_PER_YEAR = 4;
const MAX_DOWN = 50;
const MAX_YEARS = 12;

interface InstallmentCardProps {
  price: number;
  /** The down payment of the unit itself. It wins over the share that its project asks for. */
  downPayment?: number | null;
  /** The developer's own terms, used as the starting point. */
  downPercent: number | null;
  years: number | null;
}

export function InstallmentCard({ price, downPayment, downPercent, years }: InstallmentCardProps) {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const [down, setDown] = useState(Math.min(MAX_DOWN, Math.round(downPayment && price > 0 ? (downPayment / price) * 100 : (downPercent ?? 10))));
  const [length, setLength] = useState(Math.min(MAX_YEARS, years ?? 8));
  const first = (price * down) / 100;
  const quarterly = (price - first) / (length * PAYMENTS_PER_YEAR);
  return (
    <section className="s-card grid gap-4">
      <h2 className="s-h2">{t.calculator}</h2>
      <label className="s-range">
        <span className="flex justify-between"><span>{t.down}</span><b className="font-semibold">{down}%</b></span>
        <input type="range" min={0} max={MAX_DOWN} step={1} value={down} onChange={(event) => setDown(Number(event.target.value))} />
      </label>
      <label className="s-range">
        <span className="flex justify-between"><span>{t.years}</span><b className="font-semibold">{length}</b></span>
        <input type="range" min={1} max={MAX_YEARS} value={length} onChange={(event) => setLength(Number(event.target.value))} />
      </label>
      <Pairs
        items={[
          { label: t.firstPayment, value: formatMoney(Math.round(first), locale) },
          { label: t.quarterly, value: formatMoney(Math.round(quarterly), locale) },
        ]}
      />
      <p className="s-sub">{t.calcNote}</p>
    </section>
  );
}
