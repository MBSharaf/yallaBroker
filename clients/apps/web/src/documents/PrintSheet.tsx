import { GlassButton, useLocale } from '@yallabroker/ui';
import { Printer } from '@yallabroker/ui/icons';
import type { ReactNode } from 'react';
import { brand } from '../brand';

export interface SheetFact {
  label: string;
  value: ReactNode;
}

interface PrintSheetProps {
  title: string;
  number?: string;
  facts: SheetFact[];
  table?: { headers: string[]; rows: ReactNode[][]; keys: string[] };
  totals?: SheetFact[];
  note?: string;
  /** More buttons beside the print button. They are not printed. */
  actions?: ReactNode;
  children?: ReactNode;
}

const TEXT = { en: { print: 'Print or save as PDF' }, ar: { print: 'اطبع أو احفظ PDF' } };

/** A document on paper: only the sheet itself is printed, always dark on white. */
export function PrintSheet({ title, number, facts, table, totals, note, actions, children }: PrintSheetProps) {
  const { locale } = useLocale();
  return (
    <div className="s-row">
      <div className="s-chips">
        <GlassButton onClick={() => window.print()}><Printer aria-hidden className="size-4" />{TEXT[locale].print}</GlassButton>
        {actions}
      </div>
      <article className="s-sheet">
        <header>
          <div>
            <h2>{title}</h2>
            {number && <p><bdi dir="ltr">{number}</bdi></p>}
          </div>
          <strong>{brand[locale].name}</strong>
        </header>
        <dl>
          {facts.map((fact) => (
            <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>
          ))}
        </dl>
        {children}
        {table && (
          <table>
            <thead><tr>{table.headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead>
            <tbody>
              {table.rows.map((row, index) => (
                <tr key={table.keys[index]}>{row.map((cell, column) => <td key={table.headers[column]} data-label={table.headers[column]}>{cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
        )}
        {totals && (
          <dl className="totals">
            {totals.map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}
          </dl>
        )}
        {note && <footer>{note}</footer>}
      </article>
    </div>
  );
}
