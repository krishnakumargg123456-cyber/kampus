import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ShieldAlert,
  Users,
  Palette,
  Layers,
  Bell,
  Activity,
  Lock,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { usePlatformConfig } from '../../context/PlatformConfigContext';
import { Spacing, BorderRadius, Shadows } from '../../theme/tokens';
import API_BASE_URL from '../../config/api';

const ADMIN_TOKEN_KEY = 'kampus_admin_session_token_v1';

export const AdminDashboardScreen = () => {
  const { colors, updateAdminColors } = useTheme();
  const { refreshPlatformConfig } = usePlatformConfig();

  const [activeAdminTab, setActiveAdminTab] = useState<'overview' | 'features' | 'branding' | 'users' | 'security'>('overview');
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminProfile, setAdminProfile] = useState<{ name: string; email: string; roleName: string } | null>(null);
  const [loginEmail, setLoginEmail] = useState('admin@kampus.edu.in');
  const [loginPassword, setLoginPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [metrics, setMetrics] = useState<{
    totalUsers: number;
    activeUsers: number;
    totalPublishedContent: number;
    totalActiveFeatures: number;
    totalFeatures: number;
    pendingReports: number;
    pendingSupportTickets: number;
  } | null>(null);
  const [featuresState, setFeaturesState] = useState<Array<{ id: string; name: string; enabled: boolean; maintenanceMode?: boolean }>>([]);
  const [usersList, setUsersList] = useState<Array<{ userId: string; name: string; email: string; college?: string; accountStatus?: string; isVerified?: boolean }>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<{ id: string; timestamp: string; actorEmail: string; action: string; target: string; status: string }>>([]);

  // Dynamic branding state synced with website config
  const [primaryBrandHex, setPrimaryBrandHex] = useState('#A78332');
  const [appNameText, setAppNameText] = useState('KAMPUS');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');

  const adminFetch = useCallback(async (path: string, tok: string, options: RequestInit = {}) => {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tok}`,
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 || res.status === 403) {
      await AsyncStorage.removeItem(ADMIN_TOKEN_KEY).catch(() => {});
      setAdminToken(null);
      throw new Error(data.message || 'Admin session expired. Please sign in again.');
    }
    if (!res.ok) {
      throw new Error(data.message || `Request failed (${res.status})`);
    }
    return data;
  }, []);

  const loadAdminData = useCallback(async (tok: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [overview, featRes, usersRes, websiteRes, auditRes] = await Promise.all([
        adminFetch('/api/admin/overview', tok),
        adminFetch('/api/admin/features', tok).catch(() => ({ features: [] })),
        adminFetch('/api/admin/users', tok).catch(() => ({ users: [] })),
        adminFetch('/api/admin/website', tok).catch(() => null),
        adminFetch('/api/admin/audit-logs', tok).catch(() => ({ logs: [] })),
      ]);
      if (overview?.metrics) setMetrics(overview.metrics);
      if (Array.isArray(featRes?.features)) setFeaturesState(featRes.features);
      if (Array.isArray(usersRes?.users)) setUsersList(usersRes.users);
      if (websiteRes?.config) {
        if (websiteRes.config.primaryColor) setPrimaryBrandHex(websiteRes.config.primaryColor);
        if (websiteRes.config.siteName) setAppNameText(websiteRes.config.siteName);
      }
      if (Array.isArray(auditRes?.logs)) setAuditLogs(auditRes.logs.slice(0, 25));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load admin console data.');
    } finally {
      setLoading(false);
    }
  }, [adminFetch]);

  useEffect(() => {
    AsyncStorage.getItem(ADMIN_TOKEN_KEY)
      .then((tok) => {
        if (tok) {
          setAdminToken(tok);
          void loadAdminData(tok);
        }
      })
      .catch(() => {});
  }, [loadAdminData]);

  const handleAdminLogin = async () => {
    if (!loginEmail.trim() || !loginPassword.trim()) {
      Alert.alert('Credentials Required', 'Enter your administrator email and password.');
      return;
    }
    setAuthLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        throw new Error(data.message || 'Invalid administrator credentials.');
      }
      await AsyncStorage.setItem(ADMIN_TOKEN_KEY, data.token);
      setAdminToken(data.token);
      setAdminProfile({
        name: data.admin?.name || 'Administrator',
        email: data.admin?.email || loginEmail.trim(),
        roleName: data.roleName || 'Admin',
      });
      setLoginPassword('');
      await loadAdminData(data.token);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Admin login failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminLogout = async () => {
    if (adminToken) {
      await adminFetch('/api/admin/auth/logout', adminToken, { method: 'POST' }).catch(() => {});
    }
    await AsyncStorage.removeItem(ADMIN_TOKEN_KEY).catch(() => {});
    setAdminToken(null);
    setAdminProfile(null);
  };

  const toggleFeature = async (id: string) => {
    if (!adminToken) return;
    const prevList = featuresState;
    const target = featuresState.find((f) => f.id === id);
    if (!target) return;
    const nextEnabled = !target.enabled;
    setFeaturesState((prev) => prev.map((f) => (f.id === id ? { ...f, enabled: nextEnabled } : f)));
    try {
      await adminFetch(`/api/admin/features/${encodeURIComponent(id)}`, adminToken, {
        method: 'PUT',
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      await refreshPlatformConfig();
    } catch (err: any) {
      setFeaturesState(prevList);
      Alert.alert('Update Failed', err?.message || 'Could not update feature state.');
    }
  };

  const applyBranding = async () => {
    if (!adminToken) return;
    if (primaryBrandHex.length === 7 && primaryBrandHex.startsWith('#')) {
      try {
        await adminFetch('/api/admin/website', adminToken, {
          method: 'PUT',
          body: JSON.stringify({
            siteName: appNameText.trim() || 'KAMPUS',
            primaryColor: primaryBrandHex,
            note: 'Updated from Mobile Admin Console',
          }),
        });
        updateAdminColors({ primary: primaryBrandHex });
        await refreshPlatformConfig();
        Alert.alert('Branding Saved', `Global theme color set to ${primaryBrandHex}.`);
      } catch (err: any) {
        Alert.alert('Save Failed', err?.message || 'Unable to save branding.');
      }
    } else {
      Alert.alert('Invalid HEX', 'Please specify a valid 7-character HEX color code (e.g. #092653).');
    }
  };

  const handleDispatchNotice = async () => {
    if (!adminToken) return;
    if (!broadcastTitle.trim() || !broadcastBody.trim()) {
      Alert.alert('Notice Required', 'Enter a notice title and message.');
      return;
    }
    try {
      await fetch(`${API_BASE_URL}/api/notifications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          title: broadcastTitle.trim(),
          description: broadcastBody.trim(),
          category: 'System',
          priority: 'Urgent',
        }),
      });
      setBroadcastTitle('');
      setBroadcastBody('');
      Alert.alert('Broadcast Saved', 'Notice recorded on the server.');
    } catch (err: any) {
      Alert.alert('Failed', err?.message || 'Unable to dispatch notice.');
    }
  };

  if (!adminToken) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', padding: Spacing.lg }}>
        <View style={[styles.brandingBox, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <ShieldAlert size={24} color={colors.primary} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Admin Console Sign-In</Text>
          </View>
          <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>
            Authenticated administrator credentials are required to manage platform features, users, and audit logs.
          </Text>
          {errorMsg ? (
            <Text style={{ color: colors.error, fontSize: 12, marginBottom: 10 }}>{errorMsg}</Text>
          ) : null}
          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Admin Email</Text>
          <TextInput
            style={[styles.adminInput, { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.border, marginBottom: 12 }]}
            value={loginEmail}
            onChangeText={setLoginEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Password</Text>
          <TextInput
            style={[styles.adminInput, { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.border }]}
            value={loginPassword}
            onChangeText={setLoginPassword}
            secureTextEntry
            placeholder="Enter admin password"
            placeholderTextColor={colors.textMuted}
          />
          <TouchableOpacity
            style={[styles.saveBrandingBtn, { backgroundColor: colors.primary }]}
            onPress={() => void handleAdminLogin()}
            disabled={authLoading}
          >
            {authLoading ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.saveBrandingText}>Sign In to Admin Console</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Admin Top Header */}
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.accent, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
        <View style={styles.headerLeft}>
          <ShieldAlert size={24} color={colors.primary} />
          <View>
            <Text style={[styles.headerTitle, { color: colors.text }]}>SUPER ADMIN CENTER</Text>
            <Text style={[styles.headerSubtitle, { color: colors.textMuted }]}>
              {adminProfile ? `${adminProfile.name} • ${adminProfile.roleName}` : 'Authenticated Admin Session'}
            </Text>
          </View>
        </View>
        <TouchableOpacity onPress={() => void handleAdminLogout()}>
          <Text style={{ color: colors.primaryDark, fontSize: 12, fontWeight: '700' }}>Log Out</Text>
        </TouchableOpacity>
      </View>

      {/* Admin Module Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.tabBar, { backgroundColor: colors.surface, borderBottomColor: colors.borderLight }]}
      >
        <TouchableOpacity
          style={[styles.tabBtn, activeAdminTab === 'overview' && [styles.activeTabBtn, { backgroundColor: colors.primary }]]}
          onPress={() => setActiveAdminTab('overview')}
        >
          <Activity size={14} color={activeAdminTab === 'overview' ? '#ffffff' : colors.textMuted} />
          <Text style={[styles.tabBtnText, { color: activeAdminTab === 'overview' ? '#ffffff' : colors.textSecondary }]}>
            Overview
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeAdminTab === 'features' && [styles.activeTabBtn, { backgroundColor: colors.primary }]]}
          onPress={() => setActiveAdminTab('features')}
        >
          <Layers size={14} color={activeAdminTab === 'features' ? '#ffffff' : colors.textMuted} />
          <Text style={[styles.tabBtnText, { color: activeAdminTab === 'features' ? '#ffffff' : colors.textSecondary }]}>
            10 Features
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeAdminTab === 'branding' && [styles.activeTabBtn, { backgroundColor: colors.primary }]]}
          onPress={() => setActiveAdminTab('branding')}
        >
          <Palette size={14} color={activeAdminTab === 'branding' ? '#ffffff' : colors.textMuted} />
          <Text style={[styles.tabBtnText, { color: activeAdminTab === 'branding' ? '#ffffff' : colors.textSecondary }]}>
            Design & Branding
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeAdminTab === 'users' && [styles.activeTabBtn, { backgroundColor: colors.primary }]]}
          onPress={() => setActiveAdminTab('users')}
        >
          <Users size={14} color={activeAdminTab === 'users' ? '#ffffff' : colors.textMuted} />
          <Text style={[styles.tabBtnText, { color: activeAdminTab === 'users' ? '#ffffff' : colors.textSecondary }]}>
            Users & Roles
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeAdminTab === 'security' && [styles.activeTabBtn, { backgroundColor: colors.primary }]]}
          onPress={() => setActiveAdminTab('security')}
        >
          <Lock size={14} color={activeAdminTab === 'security' ? '#ffffff' : colors.textMuted} />
          <Text style={[styles.tabBtnText, { color: activeAdminTab === 'security' ? '#ffffff' : colors.textSecondary }]}>
            Audit & Security
          </Text>
        </TouchableOpacity>
      </ScrollView>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={{ paddingVertical: 30, alignItems: 'center' }}>
            <ActivityIndicator color={colors.primary} />
            <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 8 }}>Loading live metrics...</Text>
          </View>
        ) : null}

        {errorMsg ? (
          <TouchableOpacity
            onPress={() => adminToken && void loadAdminData(adminToken)}
            style={{ padding: 12, borderRadius: 10, backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1, marginBottom: 12 }}
          >
            <Text style={{ color: '#B91C1C', fontSize: 12 }}>{errorMsg} (Tap to Retry)</Text>
          </TouchableOpacity>
        ) : null}

        {activeAdminTab === 'overview' && (
          <View>
            {/* KPI Cards Grid (Live Database Counts) */}
            <View style={styles.kpiGrid}>
              <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
                <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Registered Students</Text>
                <Text style={[styles.kpiValue, { color: colors.text }]}>{metrics?.totalUsers ?? 0}</Text>
                <Text style={[styles.kpiSub, { color: colors.success }]}>{metrics?.activeUsers ?? 0} Active</Text>
              </View>

              <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
                <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Enabled Modules</Text>
                <Text style={[styles.kpiValue, { color: colors.text }]}>
                  {metrics?.totalActiveFeatures ?? 0}/{metrics?.totalFeatures ?? featuresState.length}
                </Text>
                <Text style={[styles.kpiSub, { color: colors.primary }]}>Live Modules</Text>
              </View>

              <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
                <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Published Content</Text>
                <Text style={[styles.kpiValue, { color: colors.text }]}>{metrics?.totalPublishedContent ?? 0}</Text>
                <Text style={[styles.kpiSub, { color: colors.primary }]}>Cross-Module Records</Text>
              </View>

              <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
                <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Open Reports & Tickets</Text>
                <Text style={[styles.kpiValue, { color: colors.text }]}>
                  {(metrics?.pendingReports ?? 0) + (metrics?.pendingSupportTickets ?? 0)}
                </Text>
                <Text style={[styles.kpiSub, { color: colors.info }]}>Pending Review</Text>
              </View>
            </View>

            {/* Quick Administrative Notice */}
            <View style={[styles.adminActionCard, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
              <Text style={[styles.actionCardTitle, { color: colors.text }]}>System Notice Dispatch</Text>
              <Text style={[styles.actionCardSub, { color: colors.textMuted }]}>
                Record a system notice to connected student notification feeds.
              </Text>
              <TextInput
                style={[styles.adminInput, { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.border, marginBottom: 8 }]}
                placeholder="Notice title"
                placeholderTextColor={colors.textMuted}
                value={broadcastTitle}
                onChangeText={setBroadcastTitle}
              />
              <TextInput
                style={[styles.adminInput, { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.border, marginBottom: 12 }]}
                placeholder="Notice details"
                placeholderTextColor={colors.textMuted}
                value={broadcastBody}
                onChangeText={setBroadcastBody}
              />
              <TouchableOpacity
                style={[styles.broadcastBtn, { backgroundColor: colors.secondary }]}
                onPress={() => void handleDispatchNotice()}
              >
                <Bell size={16} color="#ffffff" />
                <Text style={styles.broadcastBtnText}>Dispatch System Notice</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {activeAdminTab === 'features' && (
          <View>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>10 Primary Features Management</Text>
            <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>
              Enable, disable, or toggle maintenance mode for each of the 10 core systems.
            </Text>

            {featuresState.map((f) => (
              <View
                key={f.id}
                style={[
                  styles.featureRow,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                  Shadows.card,
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.featureName, { color: colors.text }]}>{f.name}</Text>
                  <Text style={[styles.featureStatus, { color: f.enabled ? colors.success : colors.error }]}>
                    {f.enabled ? 'Live & Operational' : 'Disabled by Admin'}
                  </Text>
                </View>
                <Switch
                  value={f.enabled}
                  onValueChange={() => toggleFeature(f.id)}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor="#ffffff"
                />
              </View>
            ))}
          </View>
        )}

        {activeAdminTab === 'branding' && (
          <View>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Global Design & Branding Control</Text>
            <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>
              Changes apply instantly to the mobile app theme without recompiling code.
            </Text>

            <View style={[styles.brandingBox, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Application Display Name</Text>
              <TextInput
                style={[styles.adminInput, { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.border }]}
                value={appNameText}
                onChangeText={setAppNameText}
              />

              <Text style={[styles.inputLabel, { color: colors.textSecondary, marginTop: Spacing.md }]}>
                Primary Theme Brand Color (HEX)
              </Text>
              <View style={styles.colorRow}>
                <TextInput
                  style={[styles.adminInput, { flex: 1, backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.border }]}
                  value={primaryBrandHex}
                  onChangeText={setPrimaryBrandHex}
                />
                <View style={[styles.colorPreview, { backgroundColor: primaryBrandHex }]} />
              </View>

              <TouchableOpacity
                style={[styles.saveBrandingBtn, { backgroundColor: colors.primary }]}
                onPress={applyBranding}
              >
                <Text style={styles.saveBrandingText}>Publish Branding Tokens</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {activeAdminTab === 'users' && (
          <View>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Registered Student Accounts ({usersList.length})</Text>
            <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>
              Live user accounts persisted on the backend.
            </Text>

            {usersList.length === 0 ? (
              <Text style={{ color: colors.textMuted, fontSize: 13 }}>No student accounts returned.</Text>
            ) : (
              usersList.map((u) => (
                <View key={u.userId} style={[styles.userItem, { backgroundColor: colors.surface, borderColor: colors.border, marginBottom: 8 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.userNameText, { color: colors.text }]}>{u.name}</Text>
                    <Text style={[styles.userRoleText, { color: colors.textMuted }]}>
                      {u.email} • {u.college || 'Student'}
                    </Text>
                  </View>
                  <View style={[styles.activePill, { backgroundColor: (u.accountStatus === 'Suspended' ? colors.error : colors.success) + '20' }]}>
                    <Text style={[styles.activePillText, { color: u.accountStatus === 'Suspended' ? colors.error : colors.success }]}>
                      {(u.accountStatus || 'Active').toUpperCase()}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        {activeAdminTab === 'security' && (
          <View>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Security Audit Logs</Text>
            <View style={[styles.auditBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {auditLogs.length === 0 ? (
                <Text style={[styles.auditEntry, { color: colors.textMuted }]}>No audit log entries recorded yet.</Text>
              ) : (
                auditLogs.map((entry) => (
                  <Text key={entry.id} style={[styles.auditEntry, { color: colors.textSecondary }]}>
                    [{String(entry.timestamp || '').slice(0, 19).replace('T', ' ')}] {entry.actorEmail}: {entry.action} ({entry.target}) — {entry.status}
                  </Text>
                ))
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 4,
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  headerSubtitle: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 2,
  },
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    gap: 8,
    borderBottomWidth: 1,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  activeTabBtn: {},
  tabBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  kpiCard: {
    width: '47%',
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    padding: Spacing.md,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  kpiValue: {
    fontSize: 22,
    fontWeight: '800',
    marginVertical: 4,
  },
  kpiSub: {
    fontSize: 11,
    fontWeight: '600',
  },
  adminActionCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
  },
  actionCardTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  actionCardSub: {
    fontSize: 12,
    marginTop: 2,
    marginBottom: Spacing.md,
  },
  broadcastBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: BorderRadius.md,
  },
  broadcastBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 2,
  },
  sectionSubtitle: {
    fontSize: 12,
    marginBottom: Spacing.md,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  featureName: {
    fontSize: 14,
    fontWeight: '700',
  },
  featureStatus: {
    fontSize: 11,
    marginTop: 2,
  },
  brandingBox: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    padding: Spacing.md,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  adminInput: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    height: 44,
    fontSize: 14,
  },
  colorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  colorPreview: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  saveBrandingBtn: {
    height: 44,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.lg,
  },
  saveBrandingText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  userItem: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    padding: Spacing.md,
  },
  userNameText: {
    fontSize: 14,
    fontWeight: '700',
  },
  userRoleText: {
    fontSize: 12,
    marginTop: 2,
  },
  activePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.sm,
  },
  activePillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  auditBox: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    padding: Spacing.md,
    gap: 8,
  },
  auditEntry: {
    fontSize: 11,
    lineHeight: 16,
    fontFamily: 'monospace',
  },
});
