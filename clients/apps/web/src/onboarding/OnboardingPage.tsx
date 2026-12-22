import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';
import { errorMessage, type CompanyRole } from '@yallabroker/core';
import { onboardingCopy } from '@yallabroker/core/copy';
import { cn, Stepper, useLocale } from '@yallabroker/ui';
import { Building2, Handshake } from '@yallabroker/ui/icons';
import { useRef } from 'react';
import { ClosedNote } from '../public/contacts';
import { isClosed } from '../public/pages';
import { buttonLook } from '../public/parts';
import { PageHead, SiteFrame } from '../public/SiteFrame';
import { AccountStep } from './AccountStep';
import { ActivationStep } from './ActivationStep';
import { ApplicationConsent } from './ApplicationConsent';
import { applyCopy } from './applyCopy';
import { CompanyStep } from './CompanyStep';
import { ONBOARDING_STEPS, useOnboardingWizard } from './useOnboardingWizard';

export function OnboardingPage() {
  const { locale } = useLocale();
  const t = onboardingCopy[locale];
  const site = applyCopy[locale];
  const headingRef = useRef<HTMLHeadingElement>(null);
  const {
    step,
    role,
    form,
    requirements,
    goeicRequired,
    documents,
    submitError,
    registration,
    isSubmitting,
    handleChooseRole,
    handleDocumentSelect,
    handleSubmit,
    handleBack,
  } = useOnboardingWizard(headingRef);

  const isAccountStep = step === ONBOARDING_STEPS.ACCOUNT;
  const isCompanyStep = step === ONBOARDING_STEPS.COMPANY;
  const isActivationStep = step === ONBOARDING_STEPS.ACTIVATION;

  return (
    <SiteFrame title={site.title}>
      <PageHead title={site.title} lead={site.lead} view="entrance" />
      <section className="pub-wrap pub-section max-w-[980px] pt-2.5">
        <div className="mb-6 flex justify-center">
          <Stepper label={t.stepsLabel} steps={t.steps} current={step} />
        </div>
        {registration && isActivationStep ? (
          <ActivationStep copy={t} headingRef={headingRef} {...registration} />
        ) : (
          <>
            <RoleChoice label={t.role} role={role} onChoose={handleChooseRole} />
            <form noValidate onSubmit={handleSubmit} className="pub-box flex flex-col gap-7">
              {isClosed && <ClosedNote />}
              <h2 ref={headingRef} tabIndex={-1} className="scroll-mt-6 text-[25px] outline-none">
                {isAccountStep ? t.accountHeading : t.companyHeading}
              </h2>
              {isAccountStep ? (
                <AccountStep copy={t} form={form} />
              ) : (
                <CompanyStep
                  copy={t}
                  form={form}
                  requirements={requirements}
                  goeicRequired={goeicRequired}
                  documents={documents}
                  onDocument={handleDocumentSelect}
                />
              )}
              {isCompanyStep && <ApplicationConsent />}
              {submitError && (
                <p role="alert" className="pub-note is-bad">
                  {errorMessage(submitError, locale)}
                </p>
              )}
              <div className="flex flex-wrap-reverse items-center justify-between gap-3 max-sm:*:grow">
                <button type="button" disabled={isSubmitting} onClick={handleBack} className={buttonLook('plain')}>
                  {t.back}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || (isCompanyStep && (isClosed || !requirements.data))}
                  className={buttonLook()}
                >
                  {isSubmitting ? t.submitting : isAccountStep ? t.next : t.submit}
                </button>
              </div>
            </form>
          </>
        )}
      </section>
    </SiteFrame>
  );
}

const ROLES = [
  { value: 'brokerage', icon: Handshake, lavender: true },
  { value: 'developer', icon: Building2, lavender: false },
] as const;

interface RoleChoiceProps {
  label: string;
  role: CompanyRole;
  onChoose: (role: CompanyRole) => void;
}

function RoleChoice({ label, role, onChoose }: RoleChoiceProps) {
  const { locale } = useLocale();
  const names = applyCopy[locale].roles;
  return (
    <RadioGroup aria-label={label} value={role} onValueChange={(value: CompanyRole) => onChoose(value)} className="pub-row is-2 mt-0 mb-[22px]">
      {ROLES.map(({ value, icon: Icon, lavender }) => (
        <Radio.Root key={value} value={value} aria-label={names[value].title} className="pub-box pub-choice">
          <span className={cn('pub-badge', lavender && 'is-lavender')}>
            <Icon aria-hidden className="pub-icon" />
          </span>
          <span className="block text-[21px] font-bold">{names[value].title}</span>
          <span className="block text-ink-soft">{names[value].text}</span>
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
