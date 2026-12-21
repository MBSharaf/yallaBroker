import { useQuery } from '@tanstack/react-query';
import { catalog } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { buttonClass, GlassButton, Modal, SelectField, useLocale, useToast } from '@yallabroker/ui';
import { useState } from 'react';
import { QueryView } from '../session/QueryView';
import { DEVELOPER_KEY } from './queries';

export function WhatsAppDialog({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const notify = useToast();
  const [language, setLanguage] = useState<string>(locale);
  const message = useQuery({
    queryKey: [...DEVELOPER_KEY, 'whatsapp', projectId, language],
    queryFn: () => catalog.whatsApp(projectId, language),
    retry: false,
  });
  const copy = (text: string) =>
    navigator.clipboard.writeText(text).then(
      () => notify(t.whatsApp.copied),
      () => notify(t.whatsApp.blocked, 'danger'),
    );

  return (
    <Modal open onClose={onClose} closeLabel={t.close} title={t.whatsApp.title} description={t.whatsApp.text}>
      <div className="flex flex-col gap-5">
        <SelectField
          label={t.whatsApp.language}
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
          options={[{ value: 'ar', label: t.whatsApp.arabic }, { value: 'en', label: t.whatsApp.english }]}
        />
        <QueryView query={message}>
          {({ text }) => (
            <>
              <p dir={language === 'ar' ? 'rtl' : 'ltr'} className="rounded-panel border border-emerald-deep/15 bg-mint-tint/60 p-4 text-sm leading-relaxed wrap-anywhere whitespace-pre-line">{text}</p>
              <div className="flex flex-wrap gap-3">
                <GlassButton className="flex-1" onClick={() => void copy(text)}>{t.whatsApp.copy}</GlassButton>
                <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className={`${buttonClass({ variant: 'glass' })} flex-1`}>
                  {t.whatsApp.openApp}
                </a>
              </div>
            </>
          )}
        </QueryView>
      </div>
    </Modal>
  );
}
