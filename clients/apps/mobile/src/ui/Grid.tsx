import { Children, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { TABLET } from './theme';

/** One column on a phone, two on a tablet. */
export function Grid({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  if (width < TABLET) return <View style={{ gap: 12 }}>{children}</View>;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6, rowGap: 12 }}>
      {Children.map(children, (child) => child && <View style={{ width: '50%', paddingHorizontal: 6 }}>{child}</View>)}
    </View>
  );
}
