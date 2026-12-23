import { useQuery } from '@tanstack/react-query';
import { admin, AdminUserStatus, formatAgo, formatDate, type AdminCompanyUser } from '@yallabroker/core';
import { GlassButton, GlassCard, Modal, Notice, StatusPill, TextField, useLocale, Who } from '@yallabroker/ui';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { controlCopy } from './controlCopy';

export function CompanyUsersCard({ companyId }: { companyId: string }) {
  const { locale } = useLocale();
  const t = controlCopy[locale];
  const { can } = usePermissions();
  const key = ['company', companyId, 'users'];
  const users = useQuery({ queryKey: key, queryFn: () => admin.users(companyId) });
  const [blocking, setBlocking] = useState<AdminCompanyUser>();
  const change = useAction(({ id, blocked, reason }: { id: string; blocked: boolean; reason?: string }) => admin.setUserBlocked(companyId, id, blocked, reason), {
    refresh: [key], onDone: () => setBlocking(undefined),
  });
  return (
    <GlassCard>
      <h3 className="s-h2 mb-2">{t.users}</h3>
      {change.error && !blocking && <Notice tone="danger">{change.error}</Notice>}
      <QueryView query={users}>
        {(items) =>
          items.length === 0 ? <p className="s-sub">{t.noUsers}</p> : (
            <ul className="divide-y divide-hairline">
              {items.map((user) => {
                const isBlocked = user.status === AdminUserStatus.Blocked;
                return (
                  <li key={user.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1 basis-52">
                      <Who name={user.fullName}>
                        <span className="s-sub block wrap-anywhere"><bdi dir="ltr">{user.email}</bdi></span>
                        <span className="s-sub block">{user.lastLoginAtUtc ? t.lastLogin(formatAgo(user.lastLoginAtUtc, locale)) : t.never}</span>
                      </Who>
                    </div>
                    {user.isCompanyOwner && <StatusPill tone="vip">{t.owner}</StatusPill>}
                    <StatusPill tone={isBlocked ? 'danger' : user.status === AdminUserStatus.Active ? 'success' : 'neutral'}>{t.userStatus[user.status]}</StatusPill>
                    {can('platform.companies.suspend') && (isBlocked
                      ? <GlassButton size="sm" variant="glass" disabled={change.busy} aria-label={`${t.unblock}: ${user.fullName}`} onClick={() => change.run({ id: user.id, blocked: false })}>{t.unblock}</GlassButton>
                      : <GlassButton size="sm" variant="glass" className="text-danger" aria-label={`${t.block}: ${user.fullName}`} onClick={() => setBlocking(user)}>{t.block}</GlassButton>)}
                  </li>
                );
              })}
            </ul>
          )
        }
      </QueryView>
      {blocking && (
        <Modal open onClose={() => setBlocking(undefined)} closeLabel={t.close} title={t.blockTitle(blocking.fullName)} description={t.blockText}>
          <form className="flex flex-col gap-5" onSubmit={onFields<'reason'>(({ reason }) => change.run({ id: blocking.id, blocked: true, reason }))}>
            {change.error && <Notice tone="danger">{change.error}</Notice>}
            <TextField name="reason" maxLength={300} required autoFocus label={t.reason} />
            <GlassButton type="submit" variant="danger" disabled={change.busy}>{t.block}</GlassButton>
          </form>
        </Modal>
      )}
    </GlassCard>
  );
}

export function CompanyNotesCard({ companyId }: { companyId: string }) {
  const { locale } = useLocale();
  const t = controlCopy[locale];
  const key = ['company', companyId, 'notes'];
  const notes = useQuery({ queryKey: key, queryFn: () => admin.notes(companyId) });
  const write = useAction((body: string) => admin.writeNote(companyId, body), { refresh: [key] });
  return (
    <GlassCard>
      <h3 className="s-h2">{t.notes}</h3>
      <p className="s-sub mb-3">{t.notesText}</p>
      {write.error && <Notice tone="danger">{write.error}</Notice>}
      <QueryView query={notes}>
        {(items) => (
          <>
            <form key={items.length} className="mb-3 flex items-end gap-2" onSubmit={onFields<'body'>(({ body }) => write.run(body))}>
              <TextField name="body" className="flex-1" maxLength={2000} required label={t.write} />
              <GlassButton type="submit" variant="glass" disabled={write.busy}>{t.add}</GlassButton>
            </form>
            {items.length === 0 ? <p className="s-sub">{t.noNotes}</p> : (
              <ul className="divide-y divide-hairline">
                {items.map((note) => (
                  <li key={note.id} className="py-2.5 text-sm">
                    <p className="wrap-anywhere">{note.body}</p>
                    <p className="s-sub">{note.authorName} · {formatDate(note.createdAtUtc, locale)}</p>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </QueryView>
    </GlassCard>
  );
}
