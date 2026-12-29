import { marketCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useLocale } from '../session/locale';
import { Photo } from '../ui/Photo';
import { colors } from '../ui/theme';

/** The same photo can be the cover and also in the list. */
export const eachOnce = (photos: (string | null)[]) => [...new Set(photos.filter((url) => url !== null))];

/** One large photo with the others below it. */
export function Gallery({ photos, label }: { photos: (string | null)[]; label: string }) {
  const all = eachOnce(photos);
  const [chosen, setChosen] = useState(0);
  return (
    <View style={{ gap: 10 }}>
      <Photo key={all[chosen]} url={all[chosen]} label={label} style={{ aspectRatio: 4 / 3, borderRadius: 20 }} />
      <Thumbs photos={all} chosen={chosen} onChoose={setChosen} />
    </View>
  );
}

/** Small photos in a row. The chosen one has a green frame. Nothing shows when there is only one. */
export function Thumbs({ photos, chosen, onChoose }: { photos: string[]; chosen: number; onChoose: (index: number) => void }) {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  if (photos.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {photos.map((url, index) => (
        <Pressable key={url} accessibilityRole="button" accessibilityLabel={t.photo(index + 1)} accessibilityState={{ selected: index === chosen }} onPress={() => onChoose(index)} style={{ width: 78, borderRadius: 16, borderWidth: 2, padding: 2, borderColor: index === chosen ? colors.green : 'transparent' }}>
          <Photo url={url} label="" style={{ aspectRatio: 4 / 3, borderRadius: 12 }} />
        </Pressable>
      ))}
    </ScrollView>
  );
}
