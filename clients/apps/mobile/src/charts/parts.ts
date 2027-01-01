export interface ChartItem {
  label: string;
  value: number;
  color: string;
  /** The value in words, such as an amount of money. Without it, the number itself. */
  text?: string;
}

/** A value that an older server does not send, or not yet, is left out: a zero would be an invented number. */
export const known = <Item extends { value: number | null | undefined }>(items: Item[]) =>
  items.filter((item): item is Item & { value: number } => typeof item.value === 'number' && Number.isFinite(item.value));

const FULL = 100;
/** Keeps the arithmetic of a share readable in the drawing. */
const DIGITS = 2;

export const sumOf = (items: { value: number }[]) => items.reduce((sum, { value }) => sum + value, 0);
export const textOf = ({ value, text }: ChartItem) => text ?? value.toLocaleString('en-US');
/** What a screen reader says instead of the drawing. */
export const spoken = (title: string, items: ChartItem[], comma: string) => `${title}. ${items.map((item) => `${item.label}: ${textOf(item)}`).join(comma)}`;

const percent = (share: number) => `${Number((share * FULL).toFixed(DIGITS))}%`;

/** Where a piece stands, from the left. A drawing does not turn around by itself, so in Arabic it starts from the right. */
export const placeOf = (start: number, size: number, rtl: boolean) => ({ x: percent(rtl ? 1 - start - size : start), width: percent(size) });

/** The pieces of one whole, one after the other. */
export function piecesOf(items: ChartItem[], rtl: boolean) {
  const total = sumOf(items);
  if (total <= 0) return [];
  let start = 0;
  return items
    .filter(({ value }) => value > 0)
    .map(({ label, value, color }) => {
      const size = value / total;
      const piece = { label, color, ...placeOf(start, size, rtl), edge: percent(rtl ? 1 - start : start), first: start === 0 };
      start += size;
      return piece;
    });
}
