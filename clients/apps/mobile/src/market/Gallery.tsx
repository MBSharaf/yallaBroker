import { marketCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useLocale } from '../session/locale';
import { Photo } from '../ui/Photo';
import { colors } from '../ui/theme';

/** One large photo with the others below it. */
export function Gallery({ photos, label }: { photos: (string | null)[]; label: string }) {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const all = [...new Set(photos.filter((url) => url !== null))];
  const [chosen, setChosen] = useState(0);
  return (
    <View style={{ gap: 10 }}>
      <Photo key={all[chosen]} url={all[chosen]} label={label} style={{ aspectRatio: 4 / 3, borderRadius: 20 }} />
      {all.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {all.map((url, index) => (
            <Pressable key={url} accessibilityRole="button" accessibilityLabel={t.photo(index + 1)} accessibilityState={{ selected: index === chosen }} onPress={() => setChosen(index)} style={{ width: 78, borderRadius: 16, borderWidth: 2, padding: 2, borderColor: index === chosen ? colors.green : 'transparent' }}>
              <Photo url={url} label="" style={{ aspectRatio: 4 / 3, borderRadius: 12 }} />
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
