export interface ColorTokens {
  primary: string;
  primaryDark: string;
  primaryLight: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  borderLight: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;
  success: string;
  warning: string;
  error: string;
  info: string;
  card: string;
  cardBorder: string;
}

export const LightColors: ColorTokens = {
  primary: '#092653', // Official KAMPUS Deep Navy
  primaryDark: '#061B3B',
  primaryLight: '#FFF7ED', // Warm Golden-Ivory Highlight
  secondary: '#092653',
  accent: '#F7941D', // Official KAMPUS Gold
  background: '#FFFFFF', // Pure Crisp White
  surface: '#FFFFFF',
  surfaceElevated: '#F8FAFC',
  border: '#E2E8F0',
  borderLight: '#F1F5F9',
  text: '#092653',
  textSecondary: '#667085',
  textMuted: '#94A3B8',
  textInverse: '#FFFFFF',
  success: '#10B981',
  warning: '#F7941D',
  error: '#EF4444',
  info: '#2864CE',
  card: '#FFFFFF',
  cardBorder: '#E2E8F0',
};

export const DarkColors: ColorTokens = {
  primary: '#2864CE',
  primaryDark: '#1D4ED8',
  primaryLight: '#1E293B',
  secondary: '#F7941D',
  accent: '#F7941D',
  background: '#0D131F',
  surface: '#141C2B',
  surfaceElevated: '#1C2538',
  border: '#27324A',
  borderLight: '#1E293B',
  text: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  textInverse: '#FFFFFF',
  success: '#34D399',
  warning: '#F7941D',
  error: '#F87171',
  info: '#60A5FA',
  card: '#141C2B',
  cardBorder: '#27324A',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const Typography = {
  titleLarge: { fontSize: 26, fontWeight: '800' as const, letterSpacing: -0.5 },
  titleMedium: { fontSize: 20, fontWeight: '700' as const, letterSpacing: -0.3 },
  titleSmall: { fontSize: 16, fontWeight: '600' as const },
  bodyLarge: { fontSize: 16, lineHeight: 24, fontWeight: '400' as const },
  bodyMedium: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' as const },
  button: { fontSize: 15, fontWeight: '600' as const },
};

export const BorderRadius = {
  sm: 6,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
};

export const Shadows = {
  card: {
    shadowColor: '#092653',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  modal: {
    shadowColor: '#092653',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 20,
    elevation: 8,
  },
};
