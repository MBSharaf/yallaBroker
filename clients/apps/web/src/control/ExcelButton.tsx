import { companyControlCopy } from '@yallabroker/core/copy';
import { GlassButton, Notice, useLocale } from '@yallabroker/ui';
import { Download } from '@yallabroker/ui/icons';
import { useDownload } from '../session/useDownload';

export function ExcelButton({ load, name }: { load: (lang: string) => Promise<Blob>; name: string }) {
  const { locale } = useLocale();
  const download = useDownload(() => load(locale), name);
  return (
    <>
      <GlassButton type="button" variant="glass" disabled={download.busy} onClick={() => download.run()}>
        <Download aria-hidden className="size-4" />
        {companyControlCopy[locale].excel}
      </GlassButton>
      {download.error && <Notice tone="danger">{download.error}</Notice>}
    </>
  );
}
