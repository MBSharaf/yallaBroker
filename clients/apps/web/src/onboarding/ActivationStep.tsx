import { buttonClass, GlassButton, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { CircleCheck, FileText, RotateCw, TriangleAlert, UploadCloud } from '@yallabroker/ui/icons';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router';
import {
  auth,
  type DocumentRequirement,
  onboarding,
  toUploadFile,
} from '@yallabroker/core';
import type { OnboardingCopy } from '@yallabroker/core/copy';

export interface PendingUpload {
  requirement: DocumentRequirement;
  file: File;
}

type UploadStatus = 'uploading' | 'done' | 'failed';

interface ActivationStepProps {
  copy: OnboardingCopy;
  headingRef: RefObject<HTMLHeadingElement | null>;
  companyId: string;
  credentials: { email: string; password: string };
  uploads: PendingUpload[];
}

const TONE = { uploading: 'neutral', done: 'success', failed: 'danger' } as const;
const ICON = { uploading: UploadCloud, done: CircleCheck, failed: TriangleAlert } as const;

/** The company exists by now, so a failed upload is retried here and never registers again. */
export function ActivationStep({
  copy,
  headingRef,
  companyId,
  credentials,
  uploads,
}: ActivationStepProps) {
  const { locale } = useLocale();
  const [status, setStatus] = useState<Record<string, UploadStatus>>({});
  const signedIn = useRef(false);
  const started = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const send = useCallback(
    async (batch: PendingUpload[]) => {
      const mark = (items: PendingUpload[], next: UploadStatus) => {
        if (!mounted.current) return;
        setStatus((current) => ({
          ...current,
          ...Object.fromEntries(items.map((item) => [item.requirement.documentCode, next])),
        }));
      };

      mark(batch, 'uploading');
      try {
        if (!signedIn.current) await auth.login(credentials.email, credentials.password, 'Web browser');
        signedIn.current = true;
      } catch {
        mark(batch, 'failed');
        return;
      }
      await Promise.all(
        batch.map((item) =>
          onboarding.uploadDocument(companyId, item.requirement.documentCode, toUploadFile(item.file)).then(
            () => mark([item], 'done'),
            () => mark([item], 'failed'),
          ),
        ),
      );
    },
    [companyId, credentials],
  );

  useEffect(() => {
    // StrictMode runs effects twice in development; documents must be sent once.
    if (started.current) return;
    started.current = true;
    void send(uploads);
  }, [send, uploads]);

  const statusOf = (item: PendingUpload) => status[item.requirement.documentCode] ?? 'uploading';
  const failed = uploads.filter((item) => statusOf(item) === 'failed');
  const busy = uploads.some((item) => statusOf(item) === 'uploading');
  const overall = busy ? 'uploading' : failed.length > 0 ? 'failed' : 'done';
  const t = copy.activation;
  const Icon = ICON[overall];

  return (
    <GlassCard className="sm:p-8">
      <div className="flex items-start gap-4">
        <span
          className={
            overall === 'failed'
              ? 'grid size-12 shrink-0 place-items-center rounded-panel bg-danger-bg text-danger'
              : 'grid size-12 shrink-0 place-items-center rounded-panel bg-mint-tint text-emerald-deep'
          }
        >
          <Icon aria-hidden className="size-6" />
        </span>
        <div role="status">
          <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-semibold outline-none">
            {t[overall]}
          </h1>
          <p className="mt-2 max-w-prose text-ink-soft">
            {{ uploading: t.uploadingText, failed: t.failedText, done: t.doneText }[overall]}
          </p>
        </div>
      </div>

      <ul className="mt-8 flex flex-col divide-y divide-ink/10">
        {uploads.map((item) => {
          const { documentCode, displayNameAr, displayNameEn } = item.requirement;
          const state = statusOf(item);
          return (
            <li key={documentCode} className="flex items-center gap-3 py-4">
              <FileText aria-hidden className="size-5 shrink-0 text-ink-soft" strokeWidth={1.75} />
              <div className="me-auto min-w-0">
                <p className="text-sm font-semibold">
                  {locale === 'ar' ? displayNameAr : displayNameEn}
                </p>
                <p className="truncate text-sm text-ink-soft">
                  <bdi>{item.file.name}</bdi>
                </p>
              </div>
              <StatusPill tone={TONE[state]}>{t.status[state]}</StatusPill>
            </li>
          );
        })}
      </ul>

      <div className="mt-6">
        {overall === 'failed' && (
          <GlassButton onClick={() => void send(failed)}>
            <RotateCw aria-hidden className="size-4" />
            {t.retry}
          </GlassButton>
        )}
        {overall === 'done' && (
          <Link to="/application" className={buttonClass()}>
            {t.follow}
          </Link>
        )}
      </div>
    </GlassCard>
  );
}
