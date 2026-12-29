import { useQuery } from '@tanstack/react-query';
import { catalog, formatDate, PostStatus, PostType } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { View } from 'react-native';
import { DEVELOPER_KEY } from '../developer/queries';
import { useLocale } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Choices } from '../ui/Choices';
import { ConfirmModal } from '../ui/ConfirmModal';
import { Field } from '../ui/Field';
import { Notice, Pill } from '../ui/Pill';
import { QueryView, Screen } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

export default function PostsScreen() {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const posts = useQuery({ queryKey: [...DEVELOPER_KEY, 'posts'], queryFn: () => catalog.posts() });
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [type, setType] = useState<number>(PostType.ProjectUpdate);
  const create = useAction(
    async () => {
      const created = await catalog.createPost({ title: title.trim(), body: body.trim(), type });
      return catalog.setPostStatus(created.id, PostStatus.Published);
    },
    { refresh: [DEVELOPER_KEY], onDone: () => { setTitle(''); setBody(''); } },
  );
  const remove = useAction((id: string) => catalog.deletePost(id), { refresh: [DEVELOPER_KEY], onDone: () => setRemoving(undefined) });
  const [removing, setRemoving] = useState<{ id: string; title: string }>();

  return (
    <Screen title={t.posts.title} onRefresh={posts.refetch} refreshing={posts.isRefetching}>
      {can('posts.create') && (
        <Card>
          <Txt look="heading">{t.posts.newPost}</Txt>
          {create.error && <Notice tone="danger">{create.error}</Notice>}
          <Field label={t.posts.fieldTitle} value={title} onChangeText={setTitle} />
          <Choices
            label={t.posts.fieldType}
            value={type}
            options={Object.entries(t.posts.types).map(([value, label]) => ({ value: Number(value), label }))}
            onChange={setType}
          />
          <Field label={t.posts.fieldBody} value={body} onChangeText={setBody} multiline />
          <Button label={t.posts.publishNow} busy={create.busy} disabled={!title.trim() || !body.trim()} onPress={() => create.run()} />
        </Card>
      )}
      <QueryView query={posts} shape="cards">
        {(items) =>
          items.length === 0 ? (
            <Txt color={colors.slate600}>{t.posts.none}</Txt>
          ) : (
            items.map((post) => (
              <Card key={post.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Pill tone={post.status === PostStatus.Published ? 'success' : 'neutral'} label={t.posts.statuses[post.status] ?? ''} />
                  <Txt look="small" color={colors.slate600}>{formatDate(post.publishedAtUtc ?? post.createdAtUtc, locale)}</Txt>
                </View>
                <Txt bold>{post.title}</Txt>
                <Txt look="small" color={colors.slate600}>{post.body}</Txt>
                {can('posts.delete') && (
                  <Button small variant="danger" label={t.delete} busy={remove.busy} onPress={() => setRemoving(post)} />
                )}
              </Card>
            ))
          )
        }
      </QueryView>
      {removing && (
        <ConfirmModal danger title={`${t.delete}: ${removing.title}`} confirm={t.delete} cancel={t.cancel} busy={remove.busy} onClose={() => setRemoving(undefined)} onConfirm={() => remove.run(removing.id)}>
          {remove.error && <Notice tone="danger">{remove.error}</Notice>}
        </ConfirmModal>
      )}
    </Screen>
  );
}
