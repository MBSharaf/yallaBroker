import type { CSSProperties, ReactNode } from 'react';
import { cn } from '../lib/cn';
import { RollingNumber } from './RollingNumber';

const AVATAR_LOOKS = ['', 'w', 'k'] as const;

/** Letters that stand for a person or a company. The same name always gets the same colour. */
export function Avatar({ name, large = false }: { name: string; large?: boolean }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = `${parts[0]?.charAt(0) ?? ''}${parts.length > 1 ? (parts.at(-1)?.charAt(0) ?? '') : ''}`.toUpperCase();
  const look = AVATAR_LOOKS[[...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % AVATAR_LOOKS.length];
  return (
    <span aria-hidden className={cn('s-av', look, large && 'xl')}>
      {letters}
    </span>
  );
}

/** An avatar with the name beside it. */
export function Who({ name, children }: { name: string; children?: ReactNode }) {
  return (
    <span className="s-who">
      <Avatar name={name} />
      <span className="min-w-0">
        <bdi className="wrap-break-word">{name}</bdi>
        {children}
      </span>
    </span>
  );
}

export function Meter({ percent, color }: { percent: number; color?: string }) {
  return (
    <span aria-hidden className="s-meter">
      <i style={{ width: `${Math.min(100, Math.max(0, percent))}%`, background: color }} />
    </span>
  );
}

/** The one number a page is about, before everything else. Its digits are large and its words small: "6.18 million". */
export function BigFigure({ label, value }: { label: string; value: string | number }) {
  const text = String(value);
  return (
    <p className={cn('s-figure', text.replace(/[^\d.,]/g, '').length > 7 && 'long')}>
      <span>{label}</span>{' '}
      <strong>
        {text.split(/([\d.,]*\d)/).map((part, index) =>
          index % 2 === 1 ? <RollingNumber key={part}>{part}</RollingNumber> : part.trim() && <small key={part}>{part}</small>,
        )}
      </strong>
    </p>
  );
}

export interface Figure {
  label: string;
  value: ReactNode;
  note?: ReactNode;
}

/** The row of small cards at the top of a page. */
export function Kpis({ items }: { items: Figure[] }) {
  return (
    <dl className="s-kpis">
      {items.map(({ label, value, note }) => (
        <div key={label} className="s-card flex flex-col-reverse justify-end">
          {note && <dd><small>{note}</small></dd>}
          <dt><span>{label}</span></dt>
          <dd><b><RollingNumber>{value}</RollingNumber></b></dd>
        </div>
      ))}
    </dl>
  );
}

/** Two to four soft boxes with a number over its name. */
export function Pairs({ items, columns = 2, className }: { items: Figure[]; columns?: 2 | 3 | 4; className?: string }) {
  return (
    <dl className={cn('s-pair', columns === 3 && 'p3', columns === 4 && 'p4', className)}>
      {items.map(({ label, value }) => (
        <div key={label} className="flex flex-col-reverse justify-end">
          <dt>{label}</dt>
          <dd><b><RollingNumber>{value}</RollingNumber></b></dd>
        </div>
      ))}
    </dl>
  );
}

export interface LineItem extends Figure {
  percent?: number;
  color?: string;
}

/** Name and value on one line, with a meter below it when a share is known. */
export function Lines({ items, ruled = false, className }: { items: LineItem[]; ruled?: boolean; className?: string }) {
  return (
    <dl className={cn('s-lines', ruled && 'rule', className)}>
      {items.map(({ label, value, percent, color }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd><b>{value}</b></dd>
          {percent !== undefined && <Meter percent={percent} color={color} />}
        </div>
      ))}
    </dl>
  );
}

export interface BarItem {
  key: string;
  label: string;
  value: number;
  text: string;
}

/** Column chart. The last column is the current one. */
export function Bars({ label, items }: { label: string; items: BarItem[] }) {
  const top = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul aria-label={label} className="s-bars">
      {items.map((item, index) => (
        <li key={item.key} className={cn(index === items.length - 1 && 'now')}>
          <span className="v">{item.text}</span>
          <i aria-hidden style={{ height: `${(item.value / top) * 62}%` }} />
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

/** Steps that get narrower: messages, clients, deals, sales. */
export function Funnel({ items }: { items: { label: string; value: number }[] }) {
  const top = Math.max(1, ...items.map((item) => item.value));
  return (
    <dl className="s-fun">
      {items.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <i aria-hidden style={{ width: `${(value / top) * 100}%` }} />
          <dd><b><RollingNumber>{value.toLocaleString('en-US')}</RollingNumber></b></dd>
        </div>
      ))}
    </dl>
  );
}

const GAUGE_TICKS = 26;

/** Half-circle gauge for one share. */
export function Gauge({ percent, label }: { percent: number; label: string }) {
  const on = Math.round((Math.min(100, Math.max(0, percent)) / 100) * GAUGE_TICKS);
  return (
    <svg role="img" aria-label={`${Math.round(percent)}% ${label}`} viewBox="0 0 250 134" className="mx-auto block w-full max-w-56">
      {Array.from({ length: GAUGE_TICKS }, (_, i) => {
        const angle = Math.PI * (1 - i / (GAUGE_TICKS - 1));
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        return (
          <path
            key={i}
            d={`M${125 + 78 * cos} ${118 - 78 * sin}L${125 + 108 * cos} ${118 - 108 * sin}`}
            stroke={i < on ? `hsl(158 ${60 + i}% ${34 + i * 1.4}%)` : 'var(--s-dim)'}
            strokeWidth="8.5"
            strokeLinecap="round"
            className={i < on ? 'yb-tick' : undefined}
            style={{ '--i': i } as CSSProperties}
          />
        );
      })}
      <text x="125" y="108" textAnchor="middle" fontSize="38" fontWeight="600" fill="currentColor">
        {Math.round(percent)}%
      </text>
    </svg>
  );
}

interface EmptyStateProps {
  title: string;
  text?: string;
  icon?: ReactNode;
  children?: ReactNode;
}

/** What a page says when there is nothing in it yet. */
export function EmptyState({ title, text, icon, children }: EmptyStateProps) {
  return (
    <div className="s-card s-drop">
      {icon && <span aria-hidden className="s-drop-icon">{icon}</span>}
      <h2 className="s-h2">{title}</h2>
      {text && <p className="s-sub max-w-md">{text}</p>}
      {children && <div className="s-chips justify-center">{children}</div>}
    </div>
  );
}
