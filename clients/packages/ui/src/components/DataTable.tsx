import type { ReactNode } from 'react';

export interface Column<Row> {
  key: string;
  header: string;
  /** Keeps the header for screen readers only, for a column of checkboxes or buttons. */
  headerHidden?: boolean;
  cell: (row: Row) => ReactNode;
}

export interface DataTableProps<Row> {
  /** Names the table for screen readers. */
  label: string;
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
}

/** Plain table that scrolls sideways inside its own box on small screens. */
export function DataTable<Row>({ label, columns, rows, rowKey }: DataTableProps<Row>) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="overflow-x-auto rounded-panel border border-hairline bg-surface/90"
    >
      <table className="w-full min-w-max border-collapse text-start text-sm">
        <thead>
          <tr className="bg-surface-muted/80">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className="px-5 py-3.5 text-start text-xs font-semibold tracking-wide text-ink-soft"
              >
                {column.headerHidden ? <span className="sr-only">{column.header}</span> : column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="border-t border-hairline transition-colors hover:bg-surface-muted/45">
              {columns.map((column) => (
                <td key={column.key} className="px-5 py-4 align-middle">
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
