import { businessDetails, type BusinessDetails } from '@yallabroker/core';
import { publicPagesCopy } from '@yallabroker/core/copy';
import { GlassCard, useLocale } from '@yallabroker/ui';

const digits = (phone: string) => phone.replace(/\D/g, '');

const LINKS: Partial<Record<keyof BusinessDetails, (value: string) => string>> = {
  email: (value) => `mailto:${value}`,
  phone: (value) => `tel:+${digits(value)}`,
  whatsapp: (value) => `https://wa.me/${digits(value)}`,
};
const ORDER: (keyof BusinessDetails)[] = [
  'phone',
  'whatsapp',
  'email',
  'address',
  'legalName',
  'commercialRegisterNo',
  'taxCardNo',
];

/** Shows only the details that the owner has filled in, and nothing when there are none. */
export function BusinessDetailsCard({ details = businessDetails }: { details?: BusinessDetails }) {
  const { locale } = useLocale();
  const t = publicPagesCopy[locale].contact;
  const rows = ORDER.flatMap((name) => {
    const value = details[name];
    if (!value) return [];
    const text = typeof value === 'string' ? value : value[locale];
    return [{ name, text, href: LINKS[name]?.(text), code: typeof value === 'string' }];
  });
  if (rows.length === 0) return null;

  return (
    <GlassCard>
      <h2 className="text-lg font-bold">{t.details}</h2>
      <dl className="mt-4 flex flex-col gap-4">
        {rows.map(({ name, text, href, code }) => (
          <div key={name}>
            <dt className="text-sm text-ink-soft">{t.detail[name]}</dt>
            <dd className="mt-0.5 font-semibold wrap-anywhere">
              <bdi dir={code ? 'ltr' : undefined}>
                {href ? (
                  <a href={href} className="text-emerald-deep hover:underline">
                    {text}
                  </a>
                ) : (
                  text
                )}
              </bdi>
            </dd>
          </div>
        ))}
      </dl>
    </GlassCard>
  );
}
