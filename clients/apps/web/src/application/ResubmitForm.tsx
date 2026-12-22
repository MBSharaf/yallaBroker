import { onboarding, type ApplicationStatus, type CompanyDetails } from '@yallabroker/core';
import { GlassButton, GlassCard, Notice, TextField, useLocale } from '@yallabroker/ui';
import { onFields } from '../account/onFields';
import { onboardingCopy } from '@yallabroker/core/copy';
import { useAction } from '../session/useAction';
import { applicationCopy } from '@yallabroker/core/copy';

export function ResubmitForm({ application }: { application: ApplicationStatus }) {
  const { locale } = useLocale();
  const t = applicationCopy[locale];
  const { fields } = onboardingCopy[locale];
  const send = useAction(onboarding.resubmit, {
    done: t.resubmitted,
    refresh: [['application'], ['me']],
  });
  const incomplete = application.missingRequiredDocumentCodes.length > 0;

  return (
    <GlassCard className="sm:p-8">
      <h2 className="text-lg font-semibold">{t.details}</h2>
      <form
        className="mt-5 flex flex-col gap-6"
        onSubmit={onFields<keyof CompanyDetails>((values) =>
          send.run({ ...values, goeicRegistryNo: values.goeicRegistryNo || null }),
        )}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField name="legalName" label={fields.legalName} defaultValue={application.legalName} maxLength={200} required />
          <TextField name="contactPersonName" label={t.contactPersonName} defaultValue={application.contactPersonName} maxLength={200} required />
          <TextField name="commercialRegisterNo" dir="ltr" label={fields.commercialRegisterNo} defaultValue={application.commercialRegisterNo} maxLength={100} required />
          <TextField name="taxCardNo" dir="ltr" label={fields.taxCardNo} defaultValue={application.taxCardNo} maxLength={100} required />
          <TextField name="goeicRegistryNo" dir="ltr" label={fields.goeicRegistryNo} defaultValue={application.goeicRegistryNo ?? ''} maxLength={100} />
          <TextField name="phoneNumber" dir="ltr" type="tel" label={fields.phoneNumber} defaultValue={application.phoneNumber} maxLength={50} required />
          <TextField name="address" label={fields.address} defaultValue={application.address} maxLength={500} required className="sm:col-span-2" />
        </div>
        {send.error && <Notice tone="danger">{send.error}</Notice>}
        {incomplete && <Notice tone="gold">{t.missingText}</Notice>}
        <GlassButton type="submit" className="self-start" disabled={send.busy || incomplete}>
          {t.resubmit}
        </GlassButton>
      </form>
    </GlassCard>
  );
}
