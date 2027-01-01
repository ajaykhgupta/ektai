import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type PressableProps, type TextProps, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Settings } from './core/types.ts';

export const color = {
  ink: '#12312B', quiet: '#4A635C', brand: '#12463D', tint: '#E6F1EC', line: '#DCE6E1',
  edge: '#6F8A82', soft: '#9DB2AB', note: '#FFE9B0', accent: '#FFB800', danger: '#A32A1C', white: '#FFFFFF',
};
export const font = { body: 'Mukta_400Regular', bold: 'Mukta_600SemiBold', title: 'Baloo2_700Bold' };

/** Body text size for the person's setting; everything else is relative to it. */
export const bodySize = (size: Settings['size']) => [17, 20, 24][size];

export function T({ size = 19, bold, title, tone = color.ink, style, ...rest }:
  TextProps & { size?: number; bold?: boolean; title?: boolean; tone?: string }) {
  const family = title ? font.title : bold ? font.bold : font.body;
  // Very large phone-wide text still has to fit on buttons, and the app has its own size setting.
  return <Text maxFontSizeMultiplier={1.4} {...rest} style={[{ fontFamily: family, fontSize: size, lineHeight: size * 1.5, color: tone }, style]} />;
}

const icons = {
  back: 'M15 5l-7 7 7 7',
  check: 'M4 12.5l5 5L20 6.5',
  flag: 'M6 21V4h11l-2 4.5 2 4.5H6',
  edit: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z',
  mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3',
  stop: 'M7 7h10v10H7z',
  send: 'M12 20V5M5.5 11.5L12 5l6.5 6.5',
  settings: 'M4 7h9M19 7h1M4 17h1M11 17h9M13.4 7a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0M5.4 17a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0',
  speak: 'M4 9.5v5h4l5 4v-13l-5 4zM17 9a4.5 4.5 0 0 1 0 6',
  trash: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13',
};

export function Icon({ name, size = 24, tone = color.ink }: { name: keyof typeof icons; size?: number; tone?: string }) {
  return (
    <Svg width={size} height={size} style={{ flexShrink: 0 }} viewBox="0 0 24 24" fill="none" stroke={tone}
      strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Path d={icons[name]} />
    </Svg>
  );
}

export function IconButton({ name, label, ...rest }: PressableProps & { name: keyof typeof icons; label: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} style={s.icon} {...rest}>
      <Icon name={name} tone={color.brand} />
    </Pressable>
  );
}

export function Button({ label, icon, filled, ...rest }:
  PressableProps & { label: string; icon?: keyof typeof icons; filled?: boolean }) {
  const tone = filled ? color.white : color.brand;
  return (
    <Pressable accessibilityRole="button" {...rest}
      style={[s.button, filled && { backgroundColor: color.brand }, rest.disabled && { opacity: 0.6 }]}>
      {icon && <Icon name={icon} size={20} tone={tone} />}
      <T bold size={18} tone={tone}>{label}</T>
    </Pressable>
  );
}

/** One option out of several; the chosen one is outlined and tinted. */
export function Choice({ on, children, style, ...rest }:
  Omit<PressableProps, 'style'> & { on: boolean; children: ReactNode; style?: ViewStyle }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} {...rest}
      style={[s.choice, on && { borderColor: color.brand, backgroundColor: color.tint }, style]}>
      {children}
    </Pressable>
  );
}

export function Header({ title, backLabel, onBack }: { title: string; backLabel: string; onBack: () => void }) {
  return (
    <View style={[s.header, { paddingLeft: 8, gap: 4 }]}>
      <IconButton name="back" label={backLabel} onPress={onBack} />
      <T title size={26} accessibilityRole="header" numberOfLines={1} style={{ flex: 1, lineHeight: 40 }}>{title}</T>
    </View>
  );
}

export const s = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 20,
    borderBottomWidth: 1, borderBottomColor: color.line,
  },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  button: {
    minHeight: 48, paddingHorizontal: 20, borderRadius: 24, borderWidth: 2, borderColor: color.brand,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  choice: { padding: 14, borderWidth: 2, borderColor: color.soft, borderRadius: 16, backgroundColor: color.white },
  input: {
    minHeight: 56, paddingHorizontal: 16, borderWidth: 2, borderColor: color.edge, borderRadius: 16,
    backgroundColor: color.white, color: color.ink, fontFamily: font.body, fontSize: 19,
  },
});
