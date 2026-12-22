import { errorMessage } from '@yallabroker/core';
import { onboardingCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, Notice, RoleCards, useLocale } from '@yallabroker/ui';
import { ArrowLeft, ArrowRight, BriefcaseBusiness, Building2 } from '@yallabroker/ui/icons';
import { useRef } from 'react';
import { AccountStep } from './AccountStep';
import { SiteFooter } from '../company/SiteFooter';
import { ActivationStep } from './ActivationStep';
import { ApplicationConsent } from './ApplicationConsent';
import { BenefitsCard } from './BenefitsCard';
import { CompanyStep } from './CompanyStep';
import { OnboardingHeader } from './OnboardingHeader';
import { ONBOARDING_STEPS, useOnboardingWizard } from './useOnboardingWizard';

export function OnboardingPage() {
  const { locale } = useLocale();
  const t = onboardingCopy[locale];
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
    <div className="mx-auto flex max-w-[1500px] flex-col gap-8 p-4 lg:p-8">
      <title>{`${t.pageTitle} · YallaBroker`}</title>
      <OnboardingHeader copy={t} step={step} />
      <main className="mx-auto grid w-full max-w-[1200px] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {registration && isActivationStep ? (
          <ActivationStep copy={t} headingRef={headingRef} {...registration} />
        ) : (
          <GlassCard className="sm:p-8">
            <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-semibold outline-none">
              {isAccountStep ? t.accountHeading : t.companyHeading}
            </h1>
            <p className="mt-2 text-ink-soft">{t.subtitle}</p>

            <form noValidate onSubmit={handleSubmit} className="mt-8 flex flex-col gap-8">
              <section className="flex flex-col gap-3">
                <h2 className="text-base font-semibold">{t.role}</h2>
                <RoleCards
                  label={t.role}
                  value={role}
                  onValueChange={handleChooseRole}
                  options={[
                    { value: 'developer', icon: Building2, ...t.roles.developer },
                    { value: 'brokerage', icon: BriefcaseBusiness, ...t.roles.brokerage },
                  ]}
                />
              </section>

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
              {submitError && <Notice tone="danger">{errorMessage(submitError, locale)}</Notice>}

              <div className="flex flex-wrap-reverse items-center justify-between gap-3 max-sm:*:grow">
                <GlassButton variant="glass" disabled={isSubmitting} onClick={handleBack}>
                  <ArrowLeft aria-hidden className="size-4 rtl:rotate-180" />
                  {t.back}
                </GlassButton>
                <GlassButton
                  type="submit"
                  disabled={isSubmitting || (isCompanyStep && !requirements.data)}
                >
                  {isSubmitting ? t.submitting : isAccountStep ? t.next : t.submit}
                  <ArrowRight aria-hidden className="size-4 rtl:rotate-180" />
                </GlassButton>
              </div>
            </form>
          </GlassCard>
        )}
        <BenefitsCard copy={t.benefits} />
      </main>
      <SiteFooter />
    </div>
  );
}
