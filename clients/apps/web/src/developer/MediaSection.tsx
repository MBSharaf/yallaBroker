import { useQuery } from '@tanstack/react-query';
import { catalog, CatalogAssetRole, resolveUrl } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, Notice, SelectField, StatusPill, useLocale } from '@yallabroker/ui';
import { FileText, Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { DEVELOPER_KEY } from './queries';

export function MediaSection({
  ownerKind, ownerId, roles,
}: { ownerKind: number; ownerId: string; roles: number[] }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const inputRef = useRef<HTMLInputElement>(null);
  const [role, setRole] = useState(String(roles[0] ?? CatalogAssetRole.GalleryImage));
  const assets = useQuery({
    queryKey: [...DEVELOPER_KEY, 'assets', ownerKind, ownerId],
    queryFn: () => catalog.assets(ownerKind, ownerId),
  });
  const upload = useAction(
    async (file: File) => {
      const presigned = await catalog.presignAsset({
        ownerKind,
        ownerId,
        role: Number(role),
        fileName: file.name,
        contentType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
      });
      const put = await fetch(resolveUrl(presigned.uploadUrl), {
        method: presigned.method,
        headers: presigned.requiredHeaders,
        body: file,
      });
      if (!put.ok) throw new Error('UPLOAD_FAILED');
      return catalog.attachAsset({
        ownerKind,
        ownerId,
        role: Number(role),
        fileName: file.name,
        storageKey: presigned.storageKey,
        contentType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
      });
    },
    { done: t.saved, refresh: [DEVELOPER_KEY] },
  );
  const remove = useAction((id: string) => catalog.deleteAsset(id), { done: t.deleted, refresh: [DEVELOPER_KEY] });

  return (
    <GlassCard className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">{t.media.title}</h2>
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
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((asset) => (
                <div key={asset.id} className="flex flex-col gap-2 rounded-panel border border-hairline bg-white/80 p-3">
                  {asset.contentType.startsWith('image/') ? (
                    <img src={resolveUrl(asset.signedUrl)} alt={asset.fileName} className="h-32 w-full rounded-input object-cover" />
                  ) : (
                    <a
                      href={resolveUrl(asset.signedUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-32 items-center justify-center rounded-input bg-mint-tint/40 text-emerald-deep"
                    >
                      <FileText className="size-8" />
                    </a>
                  )}
                  <div className="flex items-center gap-2">
                    <ImageIcon aria-hidden className="size-3.5 shrink-0 text-ink-soft" />
                    <span className="truncate text-xs font-semibold">{asset.fileName}</span>
                    <span className="ms-auto"><StatusPill>{t.media.roles[asset.role]}</StatusPill></span>
                    {can('projects.edit') && (
                      <GlassButton size="icon" variant="ghost" aria-label={t.delete} onClick={() => remove.run(asset.id)}>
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
