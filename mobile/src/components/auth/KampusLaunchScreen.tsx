import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  Image,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { RefreshCw, ArrowRight, WifiOff } from 'lucide-react-native';
import { KAMPUS_BRAND } from './KampusBrandSystem';

interface KampusLaunchScreenProps {
  onIntroFinished: () => void;
  sessionRestoreTimedOut: boolean;
  restoreError?: string | null;
  onRetryRestore: () => void;
  onContinueToLogin: () => void;
}

export const KampusLaunchScreen: React.FC<KampusLaunchScreenProps> = ({
  onIntroFinished,
  sessionRestoreTimedOut,
  restoreError,
  onRetryRestore,
  onContinueToLogin,
}) => {
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.92)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const textTranslateY = useRef(new Animated.Value(10)).current;
  const accentScaleX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 340,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(logoScale, {
        toValue: 1,
        duration: 400,
        easing: Easing.out(Easing.back(1.12)),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(130),
        Animated.parallel([
          Animated.timing(textOpacity, {
            toValue: 1,
            duration: 280,
            useNativeDriver: true,
          }),
          Animated.timing(textTranslateY, {
            toValue: 0,
            duration: 280,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(200),
        Animated.timing(accentScaleX, {
          toValue: 1,
          duration: 360,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]).start(() => {
      onIntroFinished();
    });
  }, [logoOpacity, logoScale, textOpacity, textTranslateY, accentScaleX, onIntroFinished]);

  return (
    <View style={styles.container}>
      {/* Subtle Top Golden/Navy Corner Ribbon */}
      <View style={styles.topRibbon} pointerEvents="none">
        <Svg width="100%" height={42} viewBox="0 0 390 42" preserveAspectRatio="none">
          <Path d="M0,0 L390,0 L390,26 Q250,40 120,16 T0,8 Z" fill={KAMPUS_BRAND.navy} />
          <Path d="M0,11 Q120,20 250,42 L390,28 L390,22 Q250,36 120,12 L0,5 Z" fill={KAMPUS_BRAND.orange} />
        </Svg>
      </View>

      <View style={styles.centerBlock}>
        {/* Clean Transparent Official KAMPUS Logo directly on crisp White canvas */}
        <Animated.View
          style={{
            opacity: logoOpacity,
            transform: [{ scale: logoScale }],
            marginBottom: 18,
          }}
        >
          <Image
            source={require('../../../assets/kampus-logo-clear.png')}
            style={styles.logoImg}
            resizeMode="contain"
            accessibilityLabel="KAMPUS Official Logo"
          />
        </Animated.View>

        <Animated.View
          style={{
            alignItems: 'center',
            opacity: textOpacity,
            transform: [{ translateY: textTranslateY }],
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={styles.taglineNavy}>Your Student Life, </Text>
            <Text style={styles.taglineGold}>Connected.</Text>
          </View>
        </Animated.View>

        {/* Refined Golden Accent Reveal */}
        <View style={styles.accentTrack}>
          <Animated.View
            style={[
              styles.accentFill,
              {
                transform: [{ scaleX: accentScaleX }],
              },
            ]}
          />
        </View>

        {sessionRestoreTimedOut || restoreError ? (
          <View style={styles.recoveryBox}>
            <View style={styles.recoveryHeader}>
              <WifiOff size={16} color={KAMPUS_BRAND.orange} />
              <Text style={styles.recoveryTitle}>Taking longer than usual</Text>
            </View>
            <Text style={styles.recoveryText}>
              {restoreError || 'Check internet connectivity or continue straight to student login.'}
            </Text>
            <View style={styles.recoveryActions}>
              <TouchableOpacity onPress={onRetryRestore} style={styles.retryBtn}>
                <RefreshCw size={15} color="#FFFFFF" />
                <Text style={styles.retryBtnText}>Retry</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={onContinueToLogin} style={styles.continueBtn}>
                <Text style={styles.continueBtnText}>Continue to Login</Text>
                <ArrowRight size={15} color={KAMPUS_BRAND.navy} />
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.statusRow}>
            <ActivityIndicator size="small" color={KAMPUS_BRAND.orange} />
            <Text style={styles.statusText}>Opening your student portal...</Text>
          </View>
        )}
      </View>

      {/* Bottom Accent Wave */}
      <View style={styles.bottomWrap} pointerEvents="none">
        <Text style={styles.footerText}>Colleges · Community · Opportunities · Study Hub</Text>
        <Svg width="100%" height={34} viewBox="0 0 390 34" preserveAspectRatio="none">
          <Path d="M0,34 L0,14 Q130,2 250,22 T390,30 L390,34 Z" fill={KAMPUS_BRAND.navy} />
          <Path d="M0,20 Q130,8 250,27 L390,32 L390,26 Q250,18 130,1 L0,12 Z" fill={KAMPUS_BRAND.orange} />
        </Svg>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: KAMPUS_BRAND.white,
    justifyContent: 'space-between',
  },
  topRibbon: {
    width: '100%',
    height: 42,
  },
  centerBlock: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  logoImg: {
    width: 190,
    height: 142,
  },
  taglineNavy: {
    fontSize: 16,
    fontWeight: '700',
    color: KAMPUS_BRAND.navy,
  },
  taglineGold: {
    fontSize: 16.5,
    fontWeight: '900',
    color: KAMPUS_BRAND.orange,
  },
  accentTrack: {
    width: 120,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
    marginTop: 16,
  },
  accentFill: {
    width: '100%',
    height: '100%',
    backgroundColor: KAMPUS_BRAND.orange,
    borderRadius: 2,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 22,
  },
  statusText: {
    color: KAMPUS_BRAND.secondaryText,
    fontSize: 12.5,
    fontWeight: '600',
  },
  recoveryBox: {
    marginTop: 24,
    width: '100%',
    maxWidth: 330,
    backgroundColor: '#FFFBF2',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: KAMPUS_BRAND.orange,
    padding: 14,
  },
  recoveryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  recoveryTitle: {
    color: KAMPUS_BRAND.navy,
    fontSize: 13.5,
    fontWeight: '800',
  },
  recoveryText: {
    color: KAMPUS_BRAND.secondaryText,
    fontSize: 12,
    marginTop: 6,
    lineHeight: 17,
  },
  recoveryActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: 20,
    backgroundColor: KAMPUS_BRAND.navy,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  continueBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: KAMPUS_BRAND.orange,
    backgroundColor: '#FFFFFF',
  },
  continueBtnText: {
    color: KAMPUS_BRAND.navy,
    fontWeight: '800',
    fontSize: 13,
  },
  bottomWrap: {
    width: '100%',
    alignItems: 'center',
  },
  footerText: {
    color: KAMPUS_BRAND.secondaryText,
    fontSize: 11.5,
    fontWeight: '600',
    marginBottom: 10,
  },
});
