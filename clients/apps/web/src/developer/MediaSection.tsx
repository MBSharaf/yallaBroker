import { useQuery } from '@tanstack/react-query';
import { catalog, CatalogAssetRole, resolveUrl, toUploadFile } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, Notice, SelectField, StatusPill, useLocale } from '@yallabroker/ui';
import { FileText, Image as ImageIcon, Trash2, Upload } from '@yallabroker/ui/icons';
import { useRef, useState } from 'react';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { lightPhoto } from './photoFiles';
import { assetsQuery, DEVELOPER_KEY } from './queries';

interface MediaSectionProps {
  ownerKind: number;
  ownerId: string;
  roles: number[];
}

export function MediaSection({ ownerKind, ownerId, roles }: MediaSectionProps) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const inputRef = useRef<HTMLInputElement>(null);
  const [role, setRole] = useState(String(roles[0] ?? CatalogAssetRole.GalleryImage));
  const assets = useQuery(assetsQuery(ownerKind, ownerId));
  const upload = useAction(
    async (file: File) => catalog.uploadAsset(ownerKind, ownerId, Number(role), toUploadFile(await lightPhoto(file))),
    { done: t.saved, refresh: [DEVELOPER_KEY] },
  );
  const remove = useAction((id: string) => catalog.deleteAsset(id), { done: t.deleted, refresh: [DEVELOPER_KEY] });

  return (
    <GlassCard className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t.media.title}</h2>
          <p className="text-xs text-ink-soft">{t.media.hint}</p>
        </div>
        {can('projects.edit') && (
          <div className="flex flex-wrap items-end gap-2">
            <SelectField
              label={t.type}
              value={role}
              onChange={(event) => setRole(event.target.value)}
              options={roles.map((r) => ({ value: String(r), label: t.media.roles[r] ?? String(r) }))}
              className="min-w-40"
            />
            <input
              ref={inputRef}
              type="file"
              aria-label={t.media.upload}
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) upload.run(file);
              }}
            />
            <GlassButton size="sm" variant="glass" disabled={upload.busy} onClick={() => inputRef.current?.click()}>
              <Upload aria-hidden className="size-4" />
              {t.media.upload}
            </GlassButton>
          </div>
        )}
      </div>
      {(upload.error || remove.error) && <Notice tone="danger">{upload.error ?? remove.error}</Notice>}
      <QueryView query={assets}>
        {(items) =>
          items.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-soft">{t.media.none}</p>
          ) : (
            <div className="s-row s-g3">
              {items.map((asset) => (
                <div key={asset.id} className="flex min-w-0 flex-col gap-2 rounded-panel border border-hairline bg-surface/90 p-3">
                  {asset.contentType.startsWith('image/') ? (
                    <div className="aspect-video w-full overflow-hidden rounded-input bg-ink/5">
                      <img
                        src={resolveUrl(asset.signedUrl)}
                        alt={asset.fileName}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    </div>
                  ) : (
                    <a
                      href={resolveUrl(asset.signedUrl)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={asset.fileName}
                      className="flex aspect-video items-center justify-center rounded-input bg-mint-tint/40 text-emerald-deep"
                    >
                      <FileText aria-hidden className="size-8" />
                    </a>
                  )}
                  <div className="flex items-center gap-2">
                    <ImageIcon aria-hidden className="size-3.5 shrink-0 text-ink-soft" />
                    <span className="min-w-0 truncate text-xs font-medium">{asset.fileName}</span>
                    <span className="ms-auto"><StatusPill>{t.media.roles[asset.role]}</StatusPill></span>
                    {can('projects.edit') && (
                      <GlassButton
                        size="icon"
                        variant="ghost"
                        disabled={remove.busy}
                        aria-label={`${t.delete}: ${asset.fileName}`}
                        onClick={() => remove.run(asset.id)}
                      >
                        <Trash2 aria-hidden className="size-3.5 text-danger" />
                      </GlassButton>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        }
      </QueryView>
    </GlassCard>
  );
}
