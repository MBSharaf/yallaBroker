import { useQuery } from '@tanstack/react-query';
import {
  checkFile,
  CompanyStatus,
  formatNames,
  megabytes,
  onboarding,
  type ApplicationStatus,
  type DocumentRequirement,
} from '@yallabroker/core';
import { applicationCopy, onboardingCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale, useTr } from '../../session/locale';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Notice, Pill } from '../../ui/Pill';
import { pickDocument } from '../../ui/pickDocument';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

const APPLICATION = ['application'];

export default function ApplicationScreen() {
  const { locale } = useLocale();
  const t = applicationCopy[locale];
  const application = useQuery({ queryKey: APPLICATION, queryFn: onboarding.status, refetchInterval: 30_000 });
  return (
    <Screen title={t.pageTitle} subtitle={application.data?.companyName} onRefresh={application.refetch} refreshing={application.isRefetching}>
      <QueryView query={application}>{(data) => <Application application={data} />}</QueryView>
    </Screen>
  );
}

function Application({ application }: { application: ApplicationStatus }) {
  const { locale } = useLocale();
  const tr = useTr();
  const t = applicationCopy[locale];
  const rejected = application.status === CompanyStatus.Rejected;
  const canCorrect = rejected && application.allowResubmission;
  const missing = application.missingRequiredDocumentCodes.length > 0;
  const incomplete = application.status === CompanyStatus.Pending && missing;
  const copy = t.status[application.status];
  // The documents are corrected here. Company details that also changed are edited on the web.
  const resubmit = useAction(() => onboarding.resubmit(application), { refresh: [APPLICATION, ['me']] });
  if (!copy) return <Notice tone="success">{tr('Your company is approved. Pull to refresh.', 'تم اعتماد شركتك. اسحب للتحديث.')}</Notice>;

  return (
    <>
      <Card hero={!rejected && !incomplete}>
        <Pill tone={rejected ? 'danger' : incomplete ? 'gold' : 'success'} label={copy.label} />
        <Txt look="heading" color={rejected || incomplete ? colors.slate900 : colors.white}>
          {incomplete ? t.missingTitle : copy.title}
        </Txt>
        <Txt color={rejected || incomplete ? colors.slate600 : colors.mintTint}>
          {rejected ? `${t.reason}: ${application.rejectionReason}` : incomplete ? t.missingText : copy.text}
        </Txt>
      </Card>
      {application.requirements.map((requirement) => (
        <DocumentCard
          key={requirement.documentCode}
          application={application}
          requirement={requirement}
          editable={application.status === CompanyStatus.Pending || canCorrect}
        />
      ))}
      {resubmit.error && <Notice tone="danger">{resubmit.error}</Notice>}
      {canCorrect && <Button label={t.resubmit} busy={resubmit.busy} disabled={missing} onPress={() => resubmit.run()} />}
    </>
  );
}

interface DocumentCardProps {
  application: ApplicationStatus;
  requirement: DocumentRequirement;
  editable: boolean;
}

function DocumentCard({ application, requirement, editable }: DocumentCardProps) {
  const { locale } = useLocale();
  const t = applicationCopy[locale];
  const form = onboardingCopy[locale];
  const [fileError, setFileError] = useState<string>();
  const name = locale === 'ar' ? requirement.displayNameAr : requirement.displayNameEn;
  const current = application.uploadedDocuments.find((item) => item.documentCode === requirement.documentCode);

  const upload = useAction(
    async () => {
      setFileError(undefined);
      const file = await pickDocument(requirement.allowedMimeTypes);
      if (!file) return;
      const { error } = checkFile(file, requirement);
      if (error) setFileError(form.documentErrors[error]);
      else await onboarding.uploadDocument(application.companyId, requirement.documentCode, file);
    },
    { refresh: [APPLICATION] },
  );
  const error = fileError ?? upload.error;

  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Txt bold>{name}</Txt>
          <Txt look="small" color={colors.slate600}>
            {current?.originalFileName ?? form.upTo(formatNames(requirement.allowedMimeTypes), megabytes(requirement.maxFileSizeBytes))}
          </Txt>
        </View>
        <Pill
          tone={current ? 'success' : requirement.isRequired ? 'gold' : 'neutral'}
          label={current ? t.received : requirement.isRequired ? t.missing : t.optional}
        />
      </View>
      {error && <Notice tone="danger">{error}</Notice>}
      {editable && (
        <Button
          small
          variant="glass"
          busy={upload.busy}
          label={current ? form.replace : locale === 'ar' ? 'اختر ملفًا' : 'Choose File'}
          accessibilityLabel={`${current ? form.replace : locale === 'ar' ? 'اختر ملفًا' : 'Choose File'}: ${name}`}
          onPress={() => upload.run()}
        />
      )}
    </Card>
  );
}
