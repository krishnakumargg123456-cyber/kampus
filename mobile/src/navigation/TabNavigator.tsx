import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Home, BookOpen, Users, Sparkles, LayoutGrid } from 'lucide-react-native';
import { Platform, View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeScreen } from '../screens/HomeScreen';
import { StudyHubScreen } from '../screens/study/StudyHubScreen';
import { CommunityScreen } from '../screens/community/CommunityScreen';
import { KampusAiScreen } from '../screens/ai/KampusAiScreen';
import { MoreScreen } from '../screens/more/MoreScreen';
import { useTheme } from '../theme/ThemeContext';
import { KAMPUS_BRAND } from '../components/auth/KampusBrandSystem';
import { usePlatformConfig } from '../context/PlatformConfigContext';

const Tab = createBottomTabNavigator();

export const TabNavigator = () => {
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();
  const { config } = usePlatformConfig();
  const isFeatureEnabled = (id: string) => {
    const feature = config?.features?.find((item) => item.id === id);
    return !feature || (feature.enabled && feature.visible && !feature.maintenanceMode);
  };

  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 8 : 16);
  const barHeight = Platform.OS === 'ios' ? 58 + bottomInset : 64 + bottomInset;

  const activeColor = isDark ? KAMPUS_BRAND.orange : KAMPUS_BRAND.navy;
  const inactiveColor = isDark ? '#94A3B8' : '#667085';
  const activeBg = isDark ? 'rgba(201, 164, 76, 0.14)' : '#FAF5E9';

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: inactiveColor,
        tabBarShowLabel: true,
        tabBarStyle: {
          backgroundColor: isDark ? '#0D131F' : '#FFFFFF',
          borderTopColor: isDark ? '#1E293B' : '#E2E8F0',
          borderTopWidth: 1,
          height: barHeight,
          paddingBottom: bottomInset,
          paddingTop: 8,
          elevation: 12,
          shadowColor: '#092653',
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.06,
          shadowRadius: 10,
        },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarLabel: ({ focused, color }) => (
            <View style={styles.tabLabelContainer}>
              <Text style={[styles.tabLabelText, { color, fontWeight: focused ? '800' : '600' }]}>
                Home
              </Text>
              {focused && <View style={styles.activeDot} />}
            </View>
          ),
          tabBarIcon: ({ color, focused }) => (
            <View style={[styles.iconWrapper, focused && { backgroundColor: activeBg }]}>
              <Home size={21} color={color} strokeWidth={focused ? 2.4 : 1.9} />
            </View>
          ),
        }}
      />
      {isFeatureEnabled('study-hub') && (
      <Tab.Screen
        name="Study"
        component={StudyHubScreen}
        options={{
          tabBarLabel: ({ focused, color }) => (
            <View style={styles.tabLabelContainer}>
              <Text style={[styles.tabLabelText, { color, fontWeight: focused ? '800' : '600' }]}>
                Study
              </Text>
              {focused && <View style={styles.activeDot} />}
            </View>
          ),
          tabBarIcon: ({ color, focused }) => (
            <View style={[styles.iconWrapper, focused && { backgroundColor: activeBg }]}>
              <BookOpen size={21} color={color} strokeWidth={focused ? 2.4 : 1.9} />
            </View>
          ),
        }}
      />
      )}
      {isFeatureEnabled('community') && (
      <Tab.Screen
        name="Community"
        component={CommunityScreen}
        options={{
          tabBarLabel: ({ focused, color }) => (
            <View style={styles.tabLabelContainer}>
              <Text style={[styles.tabLabelText, { color, fontWeight: focused ? '800' : '600' }]}>
                Community
              </Text>
              {focused && <View style={styles.activeDot} />}
            </View>
          ),
          tabBarIcon: ({ color, focused }) => (
            <View style={[styles.iconWrapper, focused && { backgroundColor: activeBg }]}>
              <Users size={21} color={color} strokeWidth={focused ? 2.4 : 1.9} />
            </View>
          ),
        }}
      />
      )}
      {isFeatureEnabled('kampus-ai') && (
      <Tab.Screen
        name="KampusAi"
        component={KampusAiScreen}
        options={{
          tabBarLabel: ({ focused, color }) => (
            <View style={styles.tabLabelContainer}>
              <Text
                style={[
                  styles.tabLabelText,
                  { color: focused ? KAMPUS_BRAND.orange : color, fontWeight: focused ? '800' : '600' },
                ]}
              >
                KAMPUS AI
              </Text>
              {focused && <View style={styles.activeDot} />}
            </View>
          ),
          tabBarIcon: ({ color, focused }) => (
            <View
              style={[
                styles.iconWrapper,
                focused && { backgroundColor: 'rgba(201, 164, 76, 0.14)' },
              ]}
            >
              <Sparkles
                size={21}
                color={focused ? KAMPUS_BRAND.orange : color}
                strokeWidth={focused ? 2.4 : 1.9}
              />
            </View>
          ),
        }}
      />
      )}
      <Tab.Screen
        name="More"
        component={MoreScreen}
        options={{
          tabBarLabel: ({ focused, color }) => (
            <View style={styles.tabLabelContainer}>
              <Text style={[styles.tabLabelText, { color, fontWeight: focused ? '800' : '600' }]}>
                More
              </Text>
              {focused && <View style={styles.activeDot} />}
            </View>
          ),
          tabBarIcon: ({ color, focused }) => (
            <View style={[styles.iconWrapper, focused && { backgroundColor: activeBg }]}>
              <LayoutGrid size={21} color={color} strokeWidth={focused ? 2.4 : 1.9} />
            </View>
          ),
        }}
      />
    </Tab.Navigator>
  );
};

const styles = StyleSheet.create({
  tabLabelContainer: {
    alignItems: 'center',
    position: 'relative',
    paddingTop: 2,
  },
  tabLabelText: {
    fontSize: 10.5,
    letterSpacing: 0.15,
  },
  activeDot: {
    width: 14,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: KAMPUS_BRAND.orange,
    marginTop: 3,
  },
  iconWrapper: {
    width: 38,
    height: 30,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
