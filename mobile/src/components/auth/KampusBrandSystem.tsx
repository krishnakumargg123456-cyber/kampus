import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  type TextInputProps,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Eye, EyeOff } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';

export const KAMPUS_BRAND = {
  navy: '#092653',
  deepNavy: '#061B3B',
  orange: '#F7941D',
  blue: '#2864CE',
  white: '#FFFFFF',
  lightBg: '#F8FAFC',
  pillBg: '#F1F5F9',
  borderLight: '#E2E8F0',
  secondaryText: '#667085',
} as const;

export function useAuthPalette() {
  const { isDark, colors } = useTheme();
  return {
    isDark,
    bg: isDark ? '#0D131F' : KAMPUS_BRAND.white,
    surface: isDark ? '#141C2B' : KAMPUS_BRAND.white,
    inputBg: isDark ? '#182133' : '#F8FAFC',
    pillBg: isDark ? '#182133' : '#F1F5F9',
    border: isDark ? '#27324A' : '#E2E8F0',
    text: isDark ? '#F8FAFC' : KAMPUS_BRAND.navy,
    textSecondary: isDark ? '#CBD5E1' : KAMPUS_BRAND.secondaryText,
    textMuted: isDark ? '#94A3B8' : '#7C879B',
    primaryBtn: isDark ? KAMPUS_BRAND.orange : KAMPUS_BRAND.navy,
    primaryBtnText: isDark ? '#092653' : '#FFFFFF',
    linkBlue: isDark ? '#60A5FA' : KAMPUS_BRAND.blue,
    orange: KAMPUS_BRAND.orange,
    navy: KAMPUS_BRAND.navy,
    success: colors.success,
    error: colors.error,
    warning: colors.warning,
  };
}

export const KampusLogoBadge: React.FC<{
  size?: 'sm' | 'md' | 'lg';
}> = ({ size = 'md' }) => {
  const { isDark } = useTheme();
  const dim =
    size === 'sm'
      ? { w: 108, h: 68 }
      : size === 'lg'
      ? { w: 168, h: 112 }
      : { w: 132, h: 86 };

  return (
    <View
      style={
        isDark
          ? [
              styles.darkLogoWrap,
              {
                width: dim.w + 18,
                height: dim.h + 14,
              },
            ]
          : undefined
      }
    >
      <Image
        source={require('../../../assets/kampus-logo-clear.png')}
        style={{ width: dim.w, height: dim.h }}
        resizeMode="contain"
        accessibilityLabel="KAMPUS Official Logo"
      />
    </View>
  );
};

export const GoogleOfficialLogo: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <Path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <Path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <Path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </Svg>
);

interface AuthFieldProps extends TextInputProps {
  label?: string;
  optionalTag?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightAdornment?: React.ReactNode;
  isPassword?: boolean;
  disabled?: boolean;
}

export const AuthField: React.FC<AuthFieldProps> = ({
  label,
  optionalTag,
  error,
  leftIcon,
  rightAdornment,
  isPassword,
  disabled,
  style,
  ...rest
}) => {
  const pal = useAuthPalette();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(Boolean(isPassword));

  const borderColor = error
    ? pal.error
    : focused
    ? KAMPUS_BRAND.orange
    : pal.border;

  return (
    <View style={styles.fieldWrap}>
      {label ? (
        <View style={styles.labelRow}>
          <Text style={[styles.labelText, { color: pal.text }]}>{label}</Text>
          {optionalTag ? (
            <Text style={[styles.optionalText, { color: pal.textMuted }]}>{optionalTag}</Text>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.inputBox,
          {
            backgroundColor: pal.inputBg,
            borderColor,
            borderWidth: focused || error ? 1.5 : 1,
            opacity: disabled ? 0.65 : 1,
          },
        ]}
      >
        {leftIcon ? <View style={styles.leftIconWrap}>{leftIcon}</View> : null}
        <TextInput
          {...rest}
          editable={!disabled && rest.editable !== false}
          secureTextEntry={isPassword ? hidden : rest.secureTextEntry}
          placeholderTextColor={pal.textMuted}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          style={[styles.textInput, { color: pal.text }, style]}
        />
        {isPassword ? (
          <TouchableOpacity
            onPress={() => setHidden((prev) => !prev)}
            style={styles.eyeTap}
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            {hidden ? (
              <Eye size={19} color={pal.textSecondary} />
            ) : (
              <EyeOff size={19} color={pal.textSecondary} />
            )}
          </TouchableOpacity>
        ) : (
          rightAdornment || null
        )}
      </View>

      {error ? <Text style={[styles.errorHint, { color: pal.error }]}>{error}</Text> : null}
    </View>
  );
};

export const AuthPrimaryButton: React.FC<{
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  iconRight?: React.ReactNode;
}> = ({ title, onPress, loading, disabled, iconRight }) => {
  const pal = useAuthPalette();
  const isDisabled = Boolean(disabled || loading);

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.86}
      style={[
        styles.primaryBtn,
        {
          backgroundColor: pal.primaryBtn,
          opacity: isDisabled ? 0.65 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={pal.primaryBtnText} size="small" />
      ) : (
        <View style={styles.btnContentRow}>
          <Text style={[styles.primaryBtnText, { color: pal.primaryBtnText }]}>{title}</Text>
          {iconRight ? <View style={{ marginLeft: 8 }}>{iconRight}</View> : null}
        </View>
      )}
    </TouchableOpacity>
  );
};

export const AuthGoldenButton: React.FC<{
  title: string;
  onPress: () => void;
  disabled?: boolean;
  iconLeft?: React.ReactNode;
  iconRight?: React.ReactNode;
}> = ({ title, onPress, disabled, iconLeft, iconRight }) => {
  const pal = useAuthPalette();
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={Boolean(disabled)}
      activeOpacity={0.84}
      style={[
        styles.goldenBtn,
        {
          backgroundColor: pal.surface,
          borderColor: KAMPUS_BRAND.orange,
          opacity: disabled ? 0.6 : 1,
        },
      ]}
    >
      {iconLeft ? <View style={{ marginRight: 9 }}>{iconLeft}</View> : null}
      <Text style={[styles.goldenBtnText, { color: pal.text }]}>{title}</Text>
      {iconRight ? <View style={{ marginLeft: 8 }}>{iconRight}</View> : null}
    </TouchableOpacity>
  );
};

export const AuthSecondaryButton: React.FC<{
  title: string;
  onPress: () => void;
  disabled?: boolean;
  iconLeft?: React.ReactNode;
}> = ({ title, onPress, disabled, iconLeft }) => {
  const pal = useAuthPalette();
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={Boolean(disabled)}
      activeOpacity={0.84}
      style={[
        styles.secondaryBtn,
        {
          backgroundColor: pal.pillBg,
          borderColor: pal.border,
          opacity: disabled ? 0.6 : 1,
        },
      ]}
    >
      {iconLeft ? <View style={{ marginRight: 10 }}>{iconLeft}</View> : null}
      <Text style={[styles.secondaryBtnText, { color: pal.text }]}>{title}</Text>
    </TouchableOpacity>
  );
};

export const KampusBottomAccent: React.FC = () => (
  <View style={styles.bottomRibbonWrap} pointerEvents="none">
    <Svg width="100%" height={40} viewBox="0 0 390 40" preserveAspectRatio="none">
      <Path d="M0,40 L0,16 Q110,4 220,24 T390,34 L390,40 Z" fill={KAMPUS_BRAND.navy} />
      <Path d="M0,26 Q110,12 230,30 T390,37 L390,33 Q230,22 110,6 L0,18 Z" fill={KAMPUS_BRAND.orange} />
    </Svg>
  </View>
);

const styles = StyleSheet.create({
  darkLogoWrap: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldWrap: {
    marginBottom: 13,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  labelText: {
    fontSize: 13,
    fontWeight: '700',
  },
  optionalText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  leftIconWrap: {
    marginRight: 10,
  },
  textInput: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '500',
    paddingVertical: 0,
  },
  eyeTap: {
    padding: 4,
    marginLeft: 6,
  },
  errorHint: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 5,
    marginLeft: 2,
  },
  primaryBtn: {
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  goldenBtn: {
    height: 50,
    borderRadius: 25,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  goldenBtnText: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  secondaryBtn: {
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  secondaryBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  bottomRibbonWrap: {
    width: '100%',
    height: 40,
    marginTop: 12,
  },
});
