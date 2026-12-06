import React, { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import type { AdminSectionId } from '../../types/superAdmin';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { ADMIN_NAV_ITEMS, AdminLayout } from '../../components/admin/AdminLayout';
import { AdminOverviewView } from '../../components/admin/AdminOverviewView';
import { AdminWebsiteGlobalView } from '../../components/admin/AdminWebsiteGlobalView';
import { AdminHomepageBuilderView } from '../../components/admin/AdminHomepageBuilderView';
import { AdminPagesNavView } from '../../components/admin/AdminPagesNavView';
import { AdminFeatureManagementView } from '../../components/admin/AdminFeatureManagementView';
import { AdminUsersTeamView } from '../../components/admin/AdminUsersTeamView';
import { AdminContentAcademicView } from '../../components/admin/AdminContentAcademicView';
import { AdminCollegeEventsMarketView } from '../../components/admin/AdminCollegeEventsMarketView';
import { AdminRewardsNotifAdsMediaView } from '../../components/admin/AdminRewardsNotifAdsMediaView';
import { AdminAnalyticsSupportView } from '../../components/admin/AdminAnalyticsSupportView';
import { AdminSecurityHealthBackupView } from '../../components/admin/AdminSecurityHealthBackupView';
import { AdminAppReleaseView } from '../../components/admin/AdminAppReleaseView';

export const AdminPortalPage: React.FC = () => {
  const { section } = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, loading, mustChangePassword, changePassword } = useAdminAuth();
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdErr, setPwdErr] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex items-center justify-center text-xs text-slate-500">
        Verifying KAMPUS Administrator session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />;
  }

  const validIds = new Set(ADMIN_NAV_ITEMS.map((i) => i.id));
  const resolved: AdminSectionId =
    section && validIds.has(section as AdminSectionId) ? (section as AdminSectionId) : 'overview';

  const handleSelectSection = (next: AdminSectionId) => {
    if (next === 'overview') {
      navigate('/admin/dashboard');
    } else {
      navigate(`/admin/${next}`);
    }
  };

  const renderSection = () => {
    switch (resolved) {
      case 'overview':
        return <AdminOverviewView onNavigate={handleSelectSection} />;
      case 'website':
        return <AdminWebsiteGlobalView mode="website" />;
      case 'settings':
        return <AdminWebsiteGlobalView mode="settings" />;
      case 'homepage':
        return <AdminHomepageBuilderView />;
      case 'pages':
        return <AdminPagesNavView mode="pages" />;
      case 'navigation':
        return <AdminPagesNavView mode="navigation" />;
      case 'features':
        return <AdminFeatureManagementView />;
      case 'users':
        return <AdminUsersTeamView mode="users" />;
      case 'team':
        return <AdminUsersTeamView mode="team" />;
      case 'content':
        return <AdminContentAcademicView mode="content" />;
      case 'academic':
        return <AdminContentAcademicView mode="academic" />;
      case 'community':
        return <AdminContentAcademicView mode="community" />;
      case 'colleges':
        return <AdminCollegeEventsMarketView mode="colleges" />;
      case 'events':
        return <AdminCollegeEventsMarketView mode="events" />;
      case 'marketplace':
        return <AdminCollegeEventsMarketView mode="marketplace" />;
      case 'rewards':
        return <AdminRewardsNotifAdsMediaView mode="rewards" />;
      case 'notifications':
        return <AdminRewardsNotifAdsMediaView mode="notifications" />;
      case 'ads':
        return <AdminRewardsNotifAdsMediaView mode="ads" />;
      case 'media':
        return <AdminRewardsNotifAdsMediaView mode="media" />;
      case 'analytics':
        return <AdminAnalyticsSupportView mode="analytics" />;
      case 'support':
        return <AdminAnalyticsSupportView mode="support" />;
      case 'security':
        return <AdminSecurityHealthBackupView mode="security" />;
      case 'health':
        return <AdminSecurityHealthBackupView mode="health" />;
      case 'integrations':
        return <AdminSecurityHealthBackupView mode="integrations" />;
      case 'audit':
        return <AdminSecurityHealthBackupView mode="audit" />;
      case 'app-releases':
        return <AdminAppReleaseView />;
      default:
        return <AdminOverviewView onNavigate={handleSelectSection} />;
    }
  };

  return (
    <AdminLayout activeSection={resolved} onSelectSection={handleSelectSection}>
      {mustChangePassword && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-center gap-2 font-semibold">
            <KeyRound className="h-4 w-4 text-amber-700" />
            First-login security advisory: please rotate your initial Super Admin password before production use.
          </div>
          <button
            type="button"
            onClick={() => setShowPwdModal(true)}
            className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-800"
          >
            Update Password Now
          </button>
        </div>
      )}
      {renderSection()}
      {showPwdModal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setPwdErr('');
              setPwdSaving(true);
              const res = await changePassword(curPwd, newPwd);
              setPwdSaving(false);
              if (!res.ok) setPwdErr(res.error || 'Failed to update password.');
              else {
                setShowPwdModal(false);
                setCurPwd('');
                setNewPwd('');
              }
            }}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-base font-extrabold text-slate-900">Change Super Admin Password</h3>
            {pwdErr && <div className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{pwdErr}</div>}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Current Password</label>
              <input
                type="password"
                required
                value={curPwd}
                onChange={(e) => setCurPwd(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">New Strong Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowPwdModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600">
                Cancel
              </button>
              <button type="submit" disabled={pwdSaving} className="rounded-lg bg-[#12284D] px-4 py-2 text-xs font-bold text-white disabled:opacity-60">
                {pwdSaving ? 'Updating...' : 'Save New Password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AdminLayout>
  );
};
