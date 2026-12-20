import { zodResolver } from '@hookform/resolvers/zod';
import { GlassButton, GlassCard, Notice, RoleCards, useLocale } from '@yallabroker/ui';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, BriefcaseBusiness, Building2 } from 'lucide-react';
import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';
import {
  ACCOUNT_FIELDS,
  ApiError,
  type ApplicationForm,
  applicationSchema,
  type CompanyRole,
  errorMessage,
  flagMissing,
  GOEIC_DOCUMENT,
  onboarding,
  type SelectedDocuments,
} from '@yallabroker/core';
import { AccountStep } from './AccountStep';
import { ActivationStep, type PendingUpload } from './ActivationStep';
import { BenefitsCard } from './BenefitsCard';
import { CompanyStep } from './CompanyStep';
import { onboardingCopy } from '@yallabroker/core/copy';
import { OnboardingHeader } from './OnboardingHeader';

const ACCOUNT = 0;
const COMPANY = 1;
const ACTIVATION = 2;

interface Registration {
  companyId: string;
  uploads: PendingUpload[];
  credentials: { email: string; password: string };
}

const EMPTY_FORM: Omit<ApplicationForm, 'role'> = {
  ownerFullName: '',
  ownerEmail: '',
  ownerPassword: '',
  officialEmail: '',
  address: '',
  legalName: '',
  commercialRegisterNo: '',
  taxCardNo: '',
  phoneNumber: '',
  hasGoeic: false,
  goeicRegistryNo: '',
};

export function OnboardingPage() {
  const { locale } = useLocale();
  const t = onboardingCopy[locale];
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [step, setStep] = useState(ACCOUNT);
  const [documents, setDocuments] = useState<SelectedDocuments>({});
  const [submitError, setSubmitError] = useState<ApiError>();
  const [registration, setRegistration] = useState<Registration>();
  const headingRef = useRef<HTMLHeadingElement>(null);

  const [role, setRole] = useState<CompanyRole>(
    params.get('role') === 'brokerage' ? 'brokerage' : 'developer',
  );
  const requirements = useQuery({
    queryKey: ['document-requirements', role],
    queryFn: () => onboarding.requirements(role),
  });
  const goeicRequired =
    requirements.data?.some((item) => item.documentCode === GOEIC_DOCUMENT && item.isRequired) ??
    false;

  const form = useForm<ApplicationForm>({
    resolver: zodResolver(applicationSchema(goeicRequired)) as Resolver<ApplicationForm>,
    defaultValues: { ...EMPTY_FORM, role },
  });
  const { isSubmitting } = form.formState;

  // Move keyboard and screen-reader users to the new step, but not on first load.
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  const chooseRole = (next: CompanyRole) => {
    setRole(next);
    form.setValue('role', next);
  };

  const showRejection = (error: ApiError) => {
    const taken = {
      DUPLICATE_EMAIL: ['ownerEmail', 'emailTaken'],
      DUPLICATE_COMMERCIAL_REGISTER: ['commercialRegisterNo', 'registerTaken'],
    } as const;
    const conflict = taken[error.code as keyof typeof taken];
    const rejected = conflict
      ? [conflict[0]]
      : error.invalidFields.filter((name): name is keyof ApplicationForm => name in EMPTY_FORM);

    if (rejected.length === 0) {
      setSubmitError(error);
      return;
    }
    for (const name of rejected) form.setError(name, { message: conflict?.[1] ?? 'rejected' });
    if (rejected.some((name) => (ACCOUNT_FIELDS as readonly string[]).includes(name))) {
      setStep(ACCOUNT);
    }
  };

  const submitApplication = async ({ hasGoeic, ...application }: ApplicationForm) => {
    const goeicIncluded = goeicRequired || hasGoeic;
    const wanted = (requirements.data ?? []).filter(
      (item) => item.documentCode !== GOEIC_DOCUMENT || goeicIncluded,
    );
    const missing = flagMissing(wanted, documents);
    if (Object.keys(missing).length > 0) {
      setDocuments((current) => ({ ...current, ...missing }));
      return;
    }

    try {
      const companyId = await onboarding.register({
        ...application,
        goeicRegistryNo: goeicIncluded ? application.goeicRegistryNo : null,
      });
      setRegistration({
        companyId,
        credentials: { email: application.ownerEmail, password: application.ownerPassword },
        uploads: wanted.flatMap((requirement) => {
          const file = documents[requirement.documentCode]?.file;
          return file ? [{ requirement, file }] : [];
        }),
      });
      setStep(ACTIVATION);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      showRejection(error);
    }
  };

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    setSubmitError(undefined);
    if (step === ACCOUNT) {
      if (await form.trigger(ACCOUNT_FIELDS, { shouldFocus: true })) setStep(COMPANY);
      return;
    }
    // Flag missing files together with the field errors, not one round later.
    await form.handleSubmit(submitApplication, () => {
      setDocuments((current) => ({
        ...current,
        ...flagMissing(requirements.data ?? [], current),
      }));
    })();
  };

  return (
    <div className="mx-auto flex max-w-[1500px] flex-col gap-8 p-4 lg:p-8">
      <title>{`${t.pageTitle} · YallaBroker`}</title>
      <OnboardingHeader copy={t} step={step} />
      <main className="mx-auto grid w-full max-w-[1200px] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {registration && step === ACTIVATION ? (
          <ActivationStep copy={t} headingRef={headingRef} {...registration} />
        ) : (
          <GlassCard className="sm:p-8">
            <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-extrabold outline-none">
              {step === ACCOUNT ? t.accountHeading : t.companyHeading}
            </h1>
            <p className="mt-2 text-ink-soft">{t.subtitle}</p>

            <form noValidate onSubmit={handleSubmit} className="mt-8 flex flex-col gap-8">
              <section className="flex flex-col gap-3">
                <h2 className="text-base font-bold">{t.role}</h2>
                <RoleCards
                  label={t.role}
                  value={role}
                  onValueChange={chooseRole}
                  options={[
                    { value: 'developer', icon: Building2, ...t.roles.developer },
                    { value: 'brokerage', icon: BriefcaseBusiness, ...t.roles.brokerage },
                  ]}
                />
              </section>

              {step === ACCOUNT ? (
                <AccountStep copy={t} form={form} />
              ) : (
                <CompanyStep
                  copy={t}
                  form={form}
                  requirements={requirements}
                  goeicRequired={goeicRequired}
                  documents={documents}
                  onDocument={(code, selected) =>
                    setDocuments((current) => ({ ...current, [code]: selected }))
                  }
                />
              )}

              {submitError && <Notice tone="danger">{errorMessage(submitError, locale)}</Notice>}

              <div className="flex flex-wrap-reverse items-center justify-between gap-3 max-sm:*:grow">
                <GlassButton
                  variant="glass"
                  disabled={isSubmitting}
                  onClick={() => (step === ACCOUNT ? void navigate('/') : setStep(ACCOUNT))}
                >
                  <ArrowLeft aria-hidden className="size-4 rtl:rotate-180" />
                  {t.back}
                </GlassButton>
                <GlassButton
                  type="submit"
                  disabled={isSubmitting || (step === COMPANY && !requirements.data)}
                >
                  {isSubmitting ? t.submitting : step === ACCOUNT ? t.next : t.submit}
                  <ArrowRight aria-hidden className="size-4 rtl:rotate-180" />
                </GlassButton>
              </div>
            </form>
          </GlassCard>
        )}
        <BenefitsCard copy={t.benefits} />
      </main>
    </div>
  );
}
