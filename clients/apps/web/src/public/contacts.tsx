import { businessDetails, type BusinessDetails } from '@yallabroker/core';
import { useLocale } from '@yallabroker/ui';
import { Mail, Phone, WhatsApp } from '@yallabroker/ui/icons';
import type { ReactNode } from 'react';
import { siteCopy } from './copy';
import { buttonLook } from './parts';

const digits = (phone: string) => phone.replace(/\D/g, '');

export function contactLinks({ email, phone, whatsapp }: BusinessDetails = businessDetails) {
  return {
    whatsapp: whatsapp && { href: `https://wa.me/${digits(whatsapp)}`, text: whatsapp },
    phone: phone && { href: `tel:+${digits(phone)}`, text: phone },
    email: email && { href: `mailto:${email}`, text: email },
  };
}

const ICONS = { whatsapp: WhatsApp, phone: Phone, email: Mail };

/** WhatsApp, phone and email. A detail that the company has not given yet is left out. */
export function ContactList({ details, whatsappName }: { details?: BusinessDetails; whatsappName?: string }) {
  const { locale } = useLocale();
  const t = siteCopy[locale];
  const links = contactLinks(details);
  return (
    <div className="pub-contacts">
      {(['whatsapp', 'phone', 'email'] as const).map((kind) => {
        const link = links[kind];
        if (!link) return null;
        const Icon = ICONS[kind];
        const name = kind === 'whatsapp' ? whatsappName : undefined;
        return (
          <a key={kind} href={link.href} {...(kind === 'whatsapp' && { target: '_blank', rel: 'noopener' })}>
            <span className="pub-contacts-icon">
              <Icon aria-hidden className="pub-icon" />
            </span>
            {name ?? (
              <>
                <span className="sr-only">{t[kind]} </span>
                <span className="pub-ltr pub-num wrap-anywhere">{link.text}</span>
              </>
            )}
          </a>
        );
      })}
    </div>
  );
}

/** Nothing is shown when the company has no WhatsApp number. */
export function WhatsAppButton({ small, children }: { small?: boolean; children: ReactNode }) {
  const { whatsapp } = contactLinks();
  if (!whatsapp) return null;
  return (
    <a href={whatsapp.href} target="_blank" rel="noopener" className={buttonLook('mint', small)}>
      <WhatsApp aria-hidden className="pub-icon" />
      {children}
    </a>
  );
}

export function CallButton({ look = 'plain', small, children }: { look?: 'main' | 'plain'; small?: boolean; children?: ReactNode }) {
  const { phone } = contactLinks();
  if (!phone) return null;
  return (
    <a href={phone.href} className={buttonLook(look, small)}>
      <Phone aria-hidden className="pub-icon" />
      {children ?? <span className="pub-ltr pub-num">{phone.text}</span>}
    </a>
  );
}

/** Says plainly that a form cannot send yet, and where to write instead. */
export function ClosedNote() {
  const { locale } = useLocale();
  const t = siteCopy[locale];
  const { whatsapp } = contactLinks();
  return (
    <p role="status" className="pub-note is-wide">
      {t.closed}{' '}
      {whatsapp ? (
        <a href={whatsapp.href} target="_blank" rel="noopener">
          {t.whatsapp}
        </a>
      ) : (
        t.phone
      )}
      .
    </p>
  );
}
