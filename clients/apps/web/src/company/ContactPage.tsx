import { publicPagesCopy } from '@yallabroker/core/copy';
import { GlassCard, useLocale } from '@yallabroker/ui';
import { BusinessDetailsCard } from './BusinessDetailsCard';
import { ContactForm } from './ContactForm';
import { PublicPage } from './PublicPage';

export function ContactPage() {
  const { locale } = useLocale();
  const t = publicPagesCopy[locale].contact;
  return (
    <PublicPage title={t.title} lead={t.lead}>
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <GlassCard className="sm:p-8">
          <ContactForm />
        </GlassCard>
        <BusinessDetailsCard />
      </div>
    </PublicPage>
  );
}
