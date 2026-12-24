import { LinearGradient } from 'expo-linear-gradient';
import type { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, gradients } from './theme';
import { Txt } from './Txt';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** The floating bar of the website on a phone: the open section is mint. */
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const open = state.routes[state.index]?.key;
  const shown = state.routes.filter(({ key }) => descriptors[key]?.options.tabBarIcon !== undefined);
  // A page behind the menu lights the menu.
  const active = shown.some(({ key }) => key === open) ? open : shown.find(({ name }) => name === 'menu')?.key;
  return (
    <View pointerEvents="box-none" style={[styles.place, { bottom: Math.max(insets.bottom, 10) }]}>
      <View accessibilityRole="tablist" style={styles.bar}>
        {shown.map(({ key, name }) => {
          const { title = name, tabBarIcon } = descriptors[key]?.options ?? {};
          const isActive = key === active;
          const ink = isActive ? '#002C14' : '#474B53';
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityLabel={title}
              accessibilityState={{ selected: isActive }}
              aria-selected={isActive}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: key, canPreventDefault: true });
                if (key !== open && !event.defaultPrevented) navigateToTab(key);
              }}
              style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.7 : 1 }]}
            >
              {isActive && <LinearGradient colors={gradients.mint} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
              {tabBarIcon?.({ focused: isActive, color: ink, size: 21 })}
              <Txt look="small" bold={isActive} color={ink} numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.label}>{title}</Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  bar: { width: '100%', maxWidth: 560, flexDirection: 'row', padding: 5, borderRadius: 26, borderWidth: 1, borderColor: colors.white, backgroundColor: '#E5E5E3', boxShadow: '0 18px 34px -18px rgba(17, 19, 24, 0.5)' },
  tab: { flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', gap: 1, borderRadius: 20, overflow: 'hidden' },
  label: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
});
