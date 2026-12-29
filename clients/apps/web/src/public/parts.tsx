import { cn, RollingNumber, useLocale } from '@yallabroker/ui';
import { ArrowLeft, Check, Plus, type Icon } from '@yallabroker/ui/icons';
import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { siteCopy } from './copy';

type Tone = 'mint' | 'lavender' | 'lime';

interface HeadlineProps {
  /** `|` breaks the line and `[words]` get the marker: "One place|[for both sides]". */
  text: string;
  tone?: Tone;
}

export function Headline({ text, tone = 'mint' }: HeadlineProps) {
  // Whole words move, never letters: Arabic letters are joined. `--w` is the word's turn.
  const lines = text.split('|').map((line) => line.split(/(\[[^\]]+\]|\s+)/).filter(Boolean));
  return lines.map((parts, index) => {
    const before = lines.slice(0, index).flat().length;
    return (
      <Fragment key={parts.join('')}>
        {index > 0 && <br />}
        {parts.map((part, at) => {
          if (!part.trim()) return ' ';
          const marked = part.startsWith('[');
          return (
            <span
              key={`${part}${at}`}
              className={marked ? cn('pub-mark', tone !== 'mint' && `is-${tone}`) : 'pub-word'}
              style={{ '--w': (before + at) / 2 } as CSSProperties}
            >
              {marked ? part.slice(1, -1) : part}
            </span>
          );
        })}
      </Fragment>
    );
  });
}

/** The same words without the signs, for the title of the browser tab. */
export const plainText = (text: string) => text.replaceAll('|', ' ').replace(/[[\]]/g, '');

interface PageLinkProps {
  to: string;
  look?: 'main' | 'mint' | 'dark' | 'plain';
  small?: boolean;
  icon?: Icon;
  children: ReactNode;
}

export const buttonLook = (look: 'main' | 'mint' | 'dark' | 'plain' = 'main', small = false) =>
  cn('pub-btn', look !== 'plain' && `is-${look}`, small && 'is-small');

export function ButtonLink({ to, look, small, icon: Icon, children }: PageLinkProps) {
  return (
    <Link to={to} className={buttonLook(look, small)}>
      {Icon && <Icon aria-hidden className="pub-icon" />}
      {children}
    </Link>
  );
}

export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="pub-link">
      {children}
      <ArrowLeft aria-hidden className="pub-icon pub-flip" />
    </Link>
  );
}

export function Checks({ items }: { items: string[] }) {
  return (
    <ul className="pub-checks">
      {items.map((item) => (
        <li key={item}>
          <Check aria-hidden className="pub-icon" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export interface Question {
  question: string;
  answer: string;
}

export function Questions({ items, openFirst = false }: { items: Question[]; openFirst?: boolean }) {
  return (
    <div className="pub-faq">
      {items.map(({ question, answer }, index) => (
        <details key={question} open={openFirst && index === 0}>
          <summary>
            {question}
            <Plus aria-hidden className="pub-icon" />
          </summary>
          <p>{answer}</p>
        </details>
      ))}
    </div>
  );
}

/** The receipt that a brokerage gets when it registers a client. */
export function Receipt() {
  const { locale } = useLocale();
  const { receipt: t, example } = siteCopy[locale];
  return (
    <div className="pub-receipt pub-floating">
      <div className="pub-receipt-head">
        <span>{t.title}</span>
        <span className="pub-tag">{example}</span>
      </div>
      <small>{t.fixed}</small>
      <b className="pub-num"><RollingNumber>10:14:32</RollingNumber></b>
      <small className="pub-num">{t.day}</small>
      <small className="mt-3.5">{t.client}</small>
      <small>
        {t.unit}: <bdi>A-501</bdi>
      </small>
    </div>
  );
}
