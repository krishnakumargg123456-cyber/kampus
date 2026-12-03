import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, {
  Rect,
  Path,
  Circle,
  Polygon,
  Defs,
  LinearGradient,
  Stop,
  G,
} from 'react-native-svg';

/** Stacked academic textbooks + graduation cap artwork for the Academic Snapshot card */
export const AcademicBooksCapSvg: React.FC<{ width?: number; height?: number }> = ({
  width = 78,
  height = 58,
}) => (
  <Svg width={width} height={height} viewBox="0 0 88 64">
    <Defs>
      <LinearGradient id="bookOrange" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0%" stopColor="#FFB03A" />
        <Stop offset="100%" stopColor="#E67E00" />
      </LinearGradient>
      <LinearGradient id="bookTeal" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0%" stopColor="#38BDF8" />
        <Stop offset="100%" stopColor="#0284C7" />
      </LinearGradient>
      <LinearGradient id="bookNavy" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0%" stopColor="#1E40AF" />
        <Stop offset="100%" stopColor="#092653" />
      </LinearGradient>
    </Defs>
    {/* Bottom book (Orange) */}
    <Rect x="10" y="45" width="66" height="12" rx="3" fill="url(#bookOrange)" />
    <Rect x="14" y="48" width="54" height="6" rx="1.5" fill="#FFFBEB" opacity="0.88" />
    {/* Middle book (Blue) */}
    <Rect x="14" y="34" width="60" height="11" rx="3" fill="url(#bookTeal)" />
    <Rect x="18" y="37" width="48" height="5" rx="1.5" fill="#F0F9FF" opacity="0.85" />
    {/* Top book (Deep green/navy) */}
    <Rect x="18" y="24" width="52" height="10" rx="2.5" fill="#10B981" />
    <Rect x="22" y="26.5" width="42" height="5" rx="1.5" fill="#ECFDF5" opacity="0.85" />
    {/* Graduation Cap */}
    <G>
      <Path d="M31,15 L31,24 Q44,28 57,24 L57,15 Z" fill="#0F172A" />
      <Polygon points="44,3 72,13 44,21 16,13" fill="url(#bookNavy)" stroke="#38BDF8" strokeWidth="0.8" />
      <Circle cx="44" cy="12" r="2" fill="#F7941D" />
      <Path d="M44,12 L64,16 L64,25" stroke="#F7941D" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <Circle cx="64" cy="25.5" r="2" fill="#F7941D" />
    </G>
  </Svg>
);

/** Friendly KAMPUS AI companion robot SVG for the split AI card */
export const KampusAiBotSvg: React.FC<{ width?: number; height?: number }> = ({
  width = 64,
  height = 72,
}) => (
  <Svg width={width} height={height} viewBox="0 0 76 84">
    <Defs>
      <LinearGradient id="botBody" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0%" stopColor="#FFFFFF" />
        <Stop offset="100%" stopColor="#DCE6F7" />
      </LinearGradient>
      <LinearGradient id="botVisor" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0%" stopColor="#092653" />
        <Stop offset="100%" stopColor="#061B3B" />
      </LinearGradient>
    </Defs>
    {/* Ground shadow */}
    <Circle cx="38" cy="79" r="14" fill="#092653" opacity="0.1" />
    {/* Antenna */}
    <Path d="M38,14 L38,7" stroke="#2864CE" strokeWidth="2.5" strokeLinecap="round" />
    <Circle cx="38" cy="5.5" r="3.5" fill="#F7941D" />
    {/* Left & Right Ear pods */}
    <Rect x="8" y="25" width="7" height="14" rx="3.5" fill="#2864CE" />
    <Rect x="61" y="25" width="7" height="14" rx="3.5" fill="#2864CE" />
    {/* Head */}
    <Rect x="13" y="14" width="50" height="34" rx="15" fill="url(#botBody)" stroke="#B6C8EB" strokeWidth="1.2" />
    {/* Face Visor */}
    <Rect x="19" y="20" width="38" height="22" rx="9" fill="url(#botVisor)" />
    {/* Friendly Glowing Eyes */}
    <Circle cx="30" cy="30" r="3.8" fill="#38BDF8" />
    <Circle cx="46" cy="30" r="3.8" fill="#38BDF8" />
    <Circle cx="31" cy="29" r="1.2" fill="#FFFFFF" />
    <Circle cx="47" cy="29" r="1.2" fill="#FFFFFF" />
    {/* Smile */}
    <Path d="M33,36 Q38,39.5 43,36" stroke="#F7941D" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    {/* Torso */}
    <Rect x="21" y="50" width="34" height="24" rx="10" fill="url(#botBody)" stroke="#B6C8EB" strokeWidth="1.2" />
    {/* Chest core */}
    <Circle cx="38" cy="61" r="5" fill="#2864CE" opacity="0.2" />
    <Circle cx="38" cy="61" r="2.6" fill="#F7941D" />
    {/* Waving Arms */}
    <Path d="M21,55 Q11,53 10,45" stroke="#2864CE" strokeWidth="4.5" fill="none" strokeLinecap="round" />
    <Path d="M55,55 Q65,57 65,65" stroke="#2864CE" strokeWidth="4.5" fill="none" strokeLinecap="round" />
  </Svg>
);

/** Wrapped royal blue + golden gift box SVG for the Campus Rewards banner */
export const RewardsGiftBoxSvg: React.FC<{ width?: number; height?: number }> = ({
  width = 56,
  height = 54,
}) => (
  <Svg width={width} height={height} viewBox="0 0 64 62">
    <Defs>
      <LinearGradient id="giftBoxGrad" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0%" stopColor="#3B82F6" />
        <Stop offset="100%" stopColor="#1D4ED8" />
      </LinearGradient>
      <LinearGradient id="giftRibbonGrad" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0%" stopColor="#FBBF24" />
        <Stop offset="100%" stopColor="#F7941D" />
      </LinearGradient>
    </Defs>
    {/* Base Box */}
    <Rect x="10" y="25" width="44" height="30" rx="5" fill="url(#giftBoxGrad)" />
    {/* Vertical Gold Ribbon */}
    <Rect x="28" y="25" width="8" height="30" fill="url(#giftRibbonGrad)" />
    {/* Lid */}
    <Rect x="7" y="17" width="50" height="10" rx="3" fill="#2563EB" stroke="#60A5FA" strokeWidth="0.6" />
    <Rect x="28" y="17" width="8" height="10" fill="url(#giftRibbonGrad)" />
    {/* Ribbon Bow */}
    <Path
      d="M32,17 C24,6 14,10 19,17 Z"
      fill="url(#giftRibbonGrad)"
    />
    <Path
      d="M32,17 C40,6 50,10 45,17 Z"
      fill="url(#giftRibbonGrad)"
    />
    {/* Sparkle accents */}
    <Circle cx="10" cy="11" r="2" fill="#FBBF24" />
    <Circle cx="54" cy="12" r="1.6" fill="#F7941D" />
  </Svg>
);

/** Decorative 3-silhouette subtle watermark for Campus Community card */
export const CommunityPeopleTintSvg: React.FC = () => (
  <Svg width={72} height={44} viewBox="0 0 72 44" style={styles.communityTint}>
    <Circle cx="20" cy="15" r="7" fill="#2864CE" opacity="0.16" />
    <Path d="M8,36 C8,27 32,27 32,36 Z" fill="#2864CE" opacity="0.14" />
    <Circle cx="38" cy="12" r="8" fill="#2864CE" opacity="0.22" />
    <Path d="M24,38 C24,26 52,26 52,38 Z" fill="#2864CE" opacity="0.20" />
    <Circle cx="55" cy="16" r="6.5" fill="#2864CE" opacity="0.15" />
    <Path d="M44,36 C44,28 66,28 66,36 Z" fill="#2864CE" opacity="0.13" />
  </Svg>
);

const styles = StyleSheet.create({
  communityTint: {
    position: 'absolute',
    right: 6,
    bottom: 6,
  },
});
