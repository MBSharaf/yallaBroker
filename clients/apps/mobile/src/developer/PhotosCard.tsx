import { useQuery } from '@tanstack/react-query';
import { catalog, CatalogAssetRole, type CatalogAsset } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import Camera from 'lucide-react-native/icons/camera';
import Images from 'lucide-react-native/icons/images';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocale, useTr } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { useAction } from '../session/useAction';
import { Button, IconButton } from '../ui/Button';
import { Card } from '../ui/Card';
import { ConfirmModal } from '../ui/ConfirmModal';
import { Photo } from '../ui/Photo';
import { pickPhotos } from '../ui/pickPhotos';
import { Notice } from '../ui/Pill';
import { QueryView } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { DEVELOPER_KEY } from './queries';

interface PhotosCardProps {
  ownerKind: number;
  ownerId: string;
}

/** The photos of a project or a unit. The first one becomes the cover that brokers see in the market. */
export function PhotosCard({ ownerKind, ownerId }: PhotosCardProps) {
  const { locale } = useLocale();
  const tr = useTr();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const [refused, setRefused] = useState(false);
  const [removing, setRemoving] = useState<CatalogAsset>();
  const assets = useQuery({ queryKey: [...DEVELOPER_KEY, 'assets', ownerKind, ownerId], queryFn: () => catalog.assets(ownerKind, ownerId) });
  const photos = (assets.data ?? []).filter((asset) => asset.contentType.startsWith('image/'));
  const refresh = [[...DEVELOPER_KEY]];
  const add = useAction(
    async (from: 'camera' | 'album') => {
      const picked = await pickPhotos(from);
      setRefused(picked === null);
      let hasCover = photos.some(({ role }) => role === CatalogAssetRole.Cover);
      for (const file of picked ?? []) {
        await catalog.uploadAsset(ownerKind, ownerId, hasCover ? CatalogAssetRole.GalleryImage : CatalogAssetRole.Cover, file);
        hasCover = true;
      }
    },
    { refresh },
  );
  const remove = useAction((id: string) => catalog.deleteAsset(id), { refresh, onDone: () => setRemoving(undefined) });
  const mayEdit = can('projects.edit');
  if (!mayEdit && assets.isSuccess && photos.length === 0) return null;
  return (
    <Card>
      <Txt look="heading">{tr('Photos', 'الصور')}</Txt>
      {add.error && <Notice tone="danger">{add.error}</Notice>}
      {refused && <Notice tone="gold">{tr('Allow the camera in the settings of your phone first.', 'اسمح للتطبيق يستخدم الكاميرا من إعدادات التليفون الأول.')}</Notice>}
      {assets.data ? photos.length === 0 && <Txt look="small" color={colors.slate600}>{t.media.none}</Txt> : <QueryView query={assets} shape="photo">{() => null}</QueryView>}
      {photos.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {photos.map((photo) => (
            <View key={photo.id} style={{ width: 170 }}>
              <Photo url={photo.signedUrl} label={photo.fileName} />
              {mayEdit && (
                <View style={{ position: 'absolute', top: 6, end: 6 }}>
                  <IconButton icon={Trash2} color={colors.danger} label={`${t.delete}: ${photo.fileName}`} onPress={() => setRemoving(photo)} />
                </View>
              )}
            </View>
          ))}
        </ScrollView>
      )}
      {mayEdit && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Button small variant="glass" icon={Images} label={tr('From the album', 'من المعرض')} busy={add.busy} onPress={() => add.run('album')} />
          <Button small variant="glass" icon={Camera} label={tr('Take a photo', 'صوّر دلوقتي')} busy={add.busy} onPress={() => add.run('camera')} />
        </View>
      )}
      {removing && (
        <ConfirmModal danger title={tr('Delete this photo?', 'تمسح الصورة دي؟')} confirm={t.delete} cancel={t.cancel} busy={remove.busy} onClose={() => setRemoving(undefined)} onConfirm={() => remove.run(removing.id)}>
          <Photo url={removing.signedUrl} label={removing.fileName} />
          {remove.error && <Notice tone="danger">{remove.error}</Notice>}
        </ConfirmModal>
      )}
    </Card>
  );
}
