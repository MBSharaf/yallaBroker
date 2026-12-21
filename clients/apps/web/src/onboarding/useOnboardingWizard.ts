import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import {
  ACCOUNT_FIELDS,
  ApiError,
  type ApplicationForm,
  applicationSchema,
  type CompanyRole,
  flagMissing,
  GOEIC_DOCUMENT,
  onboarding,
  type SelectedDocument,
  type SelectedDocuments,
} from '@yallabroker/core';
import { useEffect, useRef, useState, type RefObject, type SubmitEvent } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';
import type { PendingUpload } from './ActivationStep';

export const ONBOARDING_STEPS = {
  ACCOUNT: 0,
  COMPANY: 1,
  ACTIVATION: 2,
} as const;

export interface OnboardingRegistration {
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

const DUPLICATE_FIELD_MAP = {
  DUPLICATE_EMAIL: ['ownerEmail', 'emailTaken'],
  DUPLICATE_COMMERCIAL_REGISTER: ['commercialRegisterNo', 'registerTaken'],
} as const;

export function useOnboardingWizard(headingRef: RefObject<HTMLHeadingElement | null>) {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [step, setStep] = useState<number>(ONBOARDING_STEPS.ACCOUNT);
  const [documents, setDocuments] = useState<SelectedDocuments>({});
  const [submitError, setSubmitError] = useState<ApiError>();
  const [registration, setRegistration] = useState<OnboardingRegistration>();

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

  // Move keyboard and screen-reader users to the new step, but not on first load.
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [headingRef, step]);

  const handleChooseRole = (next: CompanyRole) => {
    setRole(next);
    form.setValue('role', next);
  };

  const handleDocumentSelect = (code: string, selected: SelectedDocument) =>
    setDocuments((current) => ({ ...current, [code]: selected }));

  const showRejection = (error: ApiError) => {
    const conflict = DUPLICATE_FIELD_MAP[error.code as keyof typeof DUPLICATE_FIELD_MAP];
    const rejected = conflict
      ? [conflict[0]]
      : error.invalidFields.filter((name): name is keyof ApplicationForm => name in EMPTY_FORM);

    if (rejected.length === 0) {
      setSubmitError(error);
      return;
    }
    for (const name of rejected) form.setError(name, { message: conflict?.[1] ?? 'rejected' });
    if (rejected.some((name) => (ACCOUNT_FIELDS as readonly string[]).includes(name))) {
      setStep(ONBOARDING_STEPS.ACCOUNT);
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
      setStep(ONBOARDING_STEPS.ACTIVATION);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      showRejection(error);
    }
  };

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    setSubmitError(undefined);
    if (step === ONBOARDING_STEPS.ACCOUNT) {
      if (await form.trigger(ACCOUNT_FIELDS, { shouldFocus: true })) setStep(ONBOARDING_STEPS.COMPANY);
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

  const handleBack = () => {
    if (step === ONBOARDING_STEPS.ACCOUNT) {
      void navigate('/');
    } else {
      setStep(ONBOARDING_STEPS.ACCOUNT);
    }
  };

  return {
    step,
    role,
    form,
    requirements,
    goeicRequired,
    documents,
    submitError,
    registration,
    isSubmitting: form.formState.isSubmitting,
    handleChooseRole,
    handleDocumentSelect,
    handleSubmit,
    handleBack,
  };
}
