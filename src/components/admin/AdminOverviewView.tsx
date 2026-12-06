import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  Boxes,
  Briefcase,
  Building2,
  CalendarDays,
  Check,
  Crown,
  Database,
  FilePenLine,
  Globe2,
  GraduationCap,
  Grid2X2,
  Home,
  Menu,
  RadioTower,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Store,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import type { AdminSectionId, AdminSupportTicket, AdminUserRecord, AuditLogEntry, SystemHealthSnapshot, UnifiedContentItem } from '../../types/superAdmin';
import { useAdminAuth } from '../../context/AdminAuthContext';
import campusImage from '../../assets/images/college_iit_tech_campus_1794572775766.jpg';
import campusImageTwo from '../../assets/images/hero_students_campus_1794449577723.jpg';
import campusImageThree from '../../assets/images/college_management_quad_1794572777420.jpg';

interface OverviewResponse {
  metrics: {
    totalUsers: number;
    activeUsers: number;
    newRegistrations: number;
    suspendedUsers: number;
    totalPublishedContent: number;
    totalActiveFeatures: number;
    totalFeatures: number;
    totalEvents: number;
    totalColleges?: number;
    totalJobPostings?: number;
    pendingReports: number;
    pendingSupportTickets: number;
  };
  featureBreakdown: Array<{ id: string; name: string; category: string; enabled: boolean; recordsCount: number }>;
  recentUsers: AdminUserRecord[];
  recentContent: UnifiedContentItem[];
  recentAuditLogs: AuditLogEntry[];
  recentTickets: AdminSupportTicket[];
  systemHealth: SystemHealthSnapshot;
  integrationsSummary: { total: number; connected: number; notConfigured: number };
}

const modules: Array<{ label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number; fill?: string }>; section: AdminSectionId }> = [
  { label: 'Homepage Control', icon: Home, section: 'homepage' },
  { label: 'Modules Management', icon: Boxes, section: 'features' },
  { label: 'Content Manager', icon: FilePenLine, section: 'content' },
  { label: 'User Management', icon: Users, section: 'users' },
  { label: 'System Settings', icon: Settings, section: 'settings' },
  { label: 'Events Management', icon: CalendarDays, section: 'events' },
  { label: 'Career Management', icon: Briefcase, section: 'academic' },
  { label: 'Marketplace Control', icon: Store, section: 'marketplace' },
  { label: 'Reports & Analytics', icon: BarChart3, section: 'analytics' },
  { label: 'Notifications', icon: Bell, section: 'notifications' },
];

const heroSlides = [
  { image: campusImage, badge: 'Super Admin Control Center' },
  { image: campusImageTwo, badge: 'Campus Operations Hub' },
  { image: campusImageThree, badge: 'Platform Growth Center' },
  { image: campusImage, badge: 'Content Management Center' },
  { image: campusImageTwo, badge: 'Student Success Dashboard' },
];

function compactNumber(value: number) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value);
}

function relativeTime(timestamp: string) {
  const diff = Date.now() - new Date(timestamp).getTime();
  if (!Number.isFinite(diff) || diff < 0) return 'Just now';
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  return `${Math.floor(hours / 24)} day ago`;
}

export const AdminOverviewView: React.FC<{ onNavigate: (sec: AdminSectionId) => void }> = ({ onNavigate }) => {
  const { adminFetch, admin } = useAdminAuth();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [remoteSearch, setRemoteSearch] = useState<Array<{ kind: string; id: string; title: string; subtitle: string; section: string }>>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch<OverviewResponse>('/api/admin/overview');
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load overview metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setRemoteSearch([]);
      return;
    }
    const t = window.setTimeout(() => {
      adminFetch<{ results: Array<{ kind: string; id: string; title: string; subtitle: string; section: string }> }>(`/api/admin/search?q=${encodeURIComponent(q)}`)
        .then((res) => setRemoteSearch(res.results || []))
        .catch(() => setRemoteSearch([]));
    }, 220);
    return () => window.clearTimeout(t);
  }, [query, adminFetch]);

  useEffect(() => {
    const timer = window.setInterval(() => setHeroIndex((value) => (value + 1) % heroSlides.length), 6000);
    return () => window.clearInterval(timer);
  }, []);

  const searchResults = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return [];
    return modules.filter((item) => item.label.toLowerCase().includes(normalized));
  }, [query]);

  if (loading && !data) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm font-semibold text-slate-500">
          <div className="w-5 h-5 rounded-full border-2 border-[#E99A00] border-t-transparent animate-spin" />
          Loading dashboard...
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-8 text-center shadow-sm">
          <ShieldCheck className="w-9 h-9 mx-auto text-amber-500 mb-3" />
          <h2 className="font-extrabold text-slate-900">Dashboard unavailable</h2>
          <p className="mt-2 text-sm text-slate-500">{error || 'Unable to compute platform overview.'}</p>
          <button type="button" onClick={load} className="mt-5 rounded-full bg-[#E99A00] px-5 py-2.5 text-sm font-bold text-white">
            Try again
          </button>
        </div>
      </div>
    );
  }

  const healthy = data.systemHealth.appStatus === 'Healthy';
  const activities = data.recentAuditLogs.slice(0, 4);

  return (
    <div className="kampus-admin-overview min-h-screen pb-28">
      <div className="mobile-status-bar" aria-hidden="true">
        <span>12:07</span>
        <div className="mobile-status-icons">
          <RadioTower className="h-4 w-4" />
          <span className="network-label">5G</span>
          <Wifi className="h-4 w-4" />
          <span className="battery-icon"><span /></span>
        </div>
      </div>
      <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/95 px-4 py-3 backdrop-blur-xl sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1180px] items-center gap-3">
          <button type="button" onClick={() => setDrawerOpen(true)} className="shrink-0 rounded-xl p-2 text-slate-900 hover:bg-slate-100" aria-label="Open navigation">
            <Menu className="h-7 w-7" />
          </button>
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex shrink-0 items-center gap-2 border-r border-slate-200 pr-3">
              <GraduationCap className="h-10 w-10 fill-[#F2A900] text-[#E09A00]" strokeWidth={2.2} />
              <div className="hidden xs:block sm:block">
                <div className="text-[22px] font-black leading-none tracking-tight text-[#D98A00]">KAMPUS</div>
                <div className="mt-1 text-[9px] font-bold leading-none text-slate-700">Student Life Super App</div>
              </div>
            </div>
            <div className="hidden min-w-0 sm:block">
              <div className="flex items-center gap-2 text-sm font-black text-slate-900 md:text-base">
                <span>Welcome Back,</span>
                <span>Super Admin</span>
                <Crown className="h-5 w-5 fill-[#F5B000] text-[#D99000]" />
              </div>
              <div className="mt-0.5 truncate text-xs font-medium text-slate-600">Control. Manage. Grow KAMPUS.</div>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={() => onNavigate('notifications')} className="relative rounded-full p-2 text-slate-800" aria-label="Notifications">
              <Bell className="h-7 w-7" />
              {(data.metrics.pendingSupportTickets + data.metrics.pendingReports) > 0 && (
                <span className="absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                  {data.metrics.pendingSupportTickets + data.metrics.pendingReports}
                </span>
              )}
            </button>
            <button type="button" onClick={() => onNavigate('team')} className="relative" aria-label="Super Admin profile">
              <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-slate-200 bg-slate-800 text-sm font-bold text-white">
                {(admin?.name || 'SA').slice(0, 2).toUpperCase()}
              </div>
              <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1180px] px-4 pt-5 sm:px-6 lg:px-8">
        <div className="relative">
          <Search className="absolute left-5 top-1/2 h-6 w-6 -translate-y-1/2 text-slate-800" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search anything... (Users, Events, Modules, Settings)"
            className="h-14 w-full rounded-full border border-slate-100 bg-white pl-14 pr-14 text-sm font-medium text-slate-800 shadow-[0_8px_24px_rgba(20,35,70,0.10)] outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-[#E99A00]/30"
          />
          {query ? (
            <button type="button" onClick={() => setQuery('')} className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full p-2 text-slate-400">
              <X className="h-5 w-5" />
            </button>
          ) : (
            <SlidersHorizontal className="absolute right-5 top-1/2 h-6 w-6 -translate-y-1/2 text-[#E99A00]" />
          )}
          {query && (
            <div className="absolute left-0 right-0 top-[62px] z-30 max-h-[340px] overflow-y-auto rounded-2xl border border-slate-100 bg-white p-2 shadow-xl">
              {searchResults.map((item) => (
                <button key={item.section + item.label} type="button" onClick={() => { onNavigate(item.section); setQuery(''); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-bold text-slate-800 hover:bg-slate-50">
                  <item.icon className="h-5 w-5 text-[#D98A00]" />
                  <span>{item.label}</span>
                  <span className="ml-auto rounded-md bg-[#FFF4DC] px-2 py-0.5 text-[10px] font-bold text-[#9C6500]">Section</span>
                </button>
              ))}
              {remoteSearch.map((hit) => (
                <button key={`${hit.kind}-${hit.id}`} type="button" onClick={() => { onNavigate((hit.section as AdminSectionId) || 'overview'); setQuery(''); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-slate-50">
                  <Search className="h-4 w-4 text-slate-500 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-slate-900">{hit.title}</div>
                    <div className="truncate text-[11px] text-slate-500">{hit.subtitle}</div>
                  </div>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">{hit.kind}</span>
                </button>
              ))}
              {searchResults.length === 0 && remoteSearch.length === 0 && (
                <div className="px-4 py-5 text-center text-sm text-slate-500">No records match &ldquo;{query}&rdquo;</div>
              )}
            </div>
          )}
        </div>

        <section className="relative mt-5 h-[230px] overflow-hidden rounded-[22px] bg-slate-100 shadow-[0_10px_28px_rgba(20,35,70,0.10)] sm:h-[280px] lg:h-[310px]">
          {heroSlides.map((slide, index) => (
            <img key={slide.badge} src={slide.image} alt="Modern university campus" className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${index === heroIndex ? 'opacity-100' : 'opacity-0'}`} />
          ))}
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(255,255,255,1)_0%,rgba(255,255,255,0.96)_38%,rgba(255,255,255,0.15)_72%,rgba(255,255,255,0)_100%)]" />
          <div className="relative z-10 h-full max-w-[62%] px-5 pt-5 sm:px-8 sm:pt-8">
            <div className="inline-flex rounded-full bg-[#D88A00] px-3 py-2 text-[11px] font-bold text-white sm:text-sm">
              <Crown className="mr-1.5 h-4 w-4 fill-white" /> {heroSlides[heroIndex].badge}
            </div>
            <h1 className="mt-4 text-[27px] font-black leading-[1.02] text-[#111B34] sm:text-[42px]">
              Manage KAMPUS<br /><span className="text-[#C47F00]">Like Never Before</span>
            </h1>
            <p className="mt-3 max-w-[370px] text-[12px] font-semibold leading-snug text-slate-700 sm:text-base">
              Control all features, content and settings from one powerful panel.
            </p>
            <button type="button" onClick={() => onNavigate('features')} className="mt-4 inline-flex items-center gap-3 rounded-full bg-[#D88A00] px-5 py-3 text-xs font-bold text-white shadow-lg sm:text-sm">
              Go to Control Panel <ArrowRight className="h-5 w-5" />
            </button>
          </div>
          <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 gap-2">
            {heroSlides.map((_, index) => (
              <button key={index} type="button" onClick={() => setHeroIndex(index)} aria-label={`Show banner ${index + 1}`} className={`h-2.5 rounded-full transition-all ${index === heroIndex ? 'w-5 bg-[#E99A00]' : 'w-2.5 bg-slate-400/70'}`} />
            ))}
          </div>
        </section>

        <section className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Total Users', value: compactNumber(data.metrics.totalUsers), icon: Users, tone: 'text-[#D98A00]', section: 'users' as AdminSectionId },
            { label: 'Colleges', value: compactNumber(data.metrics.totalColleges || 0), icon: Building2, tone: 'text-[#C68000]', section: 'colleges' as AdminSectionId },
            { label: 'Events', value: compactNumber(data.metrics.totalEvents), icon: CalendarDays, tone: 'text-[#171E38]', section: 'events' as AdminSectionId },
            { label: 'Job Postings', value: compactNumber(data.metrics.totalJobPostings || 0), icon: Briefcase, tone: 'text-[#C68000]', section: 'events' as AdminSectionId },
          ].map((stat) => (
            <button key={stat.label} type="button" onClick={() => onNavigate(stat.section)} className="min-h-[140px] rounded-[20px] border border-slate-100 bg-white px-3 py-5 text-center shadow-[0_8px_22px_rgba(20,35,70,0.08)]">
              <stat.icon className={`mx-auto h-9 w-9 ${stat.tone}`} fill={stat.label === 'Total Users' ? '#E99A00' : 'none'} strokeWidth={2.3} />
              <div className="mt-2 text-[22px] font-black leading-none text-slate-900 sm:text-3xl">{stat.value}</div>
              <div className="mt-2 text-xs font-bold text-slate-700 sm:text-sm">{stat.label}</div>
              <div className="mt-1 text-xs font-bold text-emerald-700">↑ Live</div>
            </button>
          ))}
        </section>

        <section className="mt-7">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Grid2X2 className="h-7 w-7 text-[#E99A00]" />
              <h2 className="text-lg font-black text-slate-900 sm:text-2xl">Management Control</h2>
            </div>
            <button type="button" onClick={() => onNavigate('features')} className="flex items-center gap-2 text-sm font-bold text-[#D98A00]">View All <ArrowRight className="h-5 w-5" /></button>
          </div>
          <div className="grid grid-cols-5 gap-2 lg:gap-4">
            {modules.map((item) => (
              <button key={item.label} type="button" onClick={() => onNavigate(item.section)} className="flex min-h-[105px] flex-col items-center justify-center rounded-[16px] border border-slate-100 bg-white px-1 py-3 text-center shadow-[0_6px_16px_rgba(20,35,70,0.08)] transition hover:-translate-y-0.5 sm:min-h-[150px]">
                <item.icon className="h-8 w-8 text-[#15213D] sm:h-11 sm:w-11" strokeWidth={2} />
                <span className="mt-2 max-w-[92px] text-[10px] font-bold leading-tight text-slate-900 sm:text-sm">{item.label}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="mt-7 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-[20px] border border-slate-100 bg-white p-4 shadow-[0_8px_22px_rgba(20,35,70,0.08)]">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-6 w-6 text-slate-800" />
                <h2 className="text-sm font-black text-slate-900 sm:text-lg">Recent Admin Activities</h2>
              </div>
              <button type="button" onClick={() => onNavigate('audit')} className="flex items-center gap-1 text-xs font-bold text-[#D98A00] sm:text-sm">View All <ArrowRight className="h-4 w-4" /></button>
            </div>
            {activities.length ? (
              <div className="relative ml-2 space-y-0 border-l-2 border-[#E99A00]/70 pl-4">
                {activities.map((log) => {
                  const actUpper = String(log.action || '').toUpperCase();
                  const categoryPill = actUpper.includes('HOMEPAGE') || actUpper.includes('PAGE')
                    ? 'CMS'
                    : actUpper.includes('EVENT')
                      ? 'Events'
                      : actUpper.includes('USER') || actUpper.includes('ADMIN')
                        ? 'Users'
                        : actUpper.includes('COLLEGE')
                          ? 'Colleges'
                          : actUpper.includes('CAREER')
                            ? 'Career'
                            : 'System';
                  return (
                    <button key={log.id} type="button" onClick={() => onNavigate('audit')} className="relative flex min-h-[66px] w-full items-center gap-3 border-b border-slate-100 py-2 text-left last:border-0">
                      <span className="absolute -left-[22px] h-3 w-3 rounded-full border-2 border-white bg-[#E99A00] shadow" />
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                        <ShieldCheck className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-slate-800 sm:text-sm">{log.action}{log.target ? `: ${log.target}` : ''}</div>
                        <div className="mt-1 text-[10px] text-slate-500 sm:text-xs">{relativeTime(log.timestamp)}</div>
                      </div>
                      <span className="shrink-0 rounded-md bg-[#FFF1D9] px-2.5 py-1 text-[10px] font-bold text-[#9A6300]">{categoryPill}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="py-10 text-center text-sm text-slate-500">No recent admin activity.</div>
            )}
          </div>

          <div className="rounded-[20px] border border-slate-100 bg-white p-4 shadow-[0_8px_22px_rgba(20,35,70,0.08)]">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-6 w-6 text-slate-800" />
                <h2 className="text-sm font-black text-slate-900 sm:text-lg">System Status</h2>
              </div>
              <button type="button" onClick={() => onNavigate('health')} className={`rounded-full px-2.5 py-1 text-[9px] font-bold sm:text-xs ${healthy ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                {healthy ? 'All Systems Online' : 'Degraded'}
              </button>
            </div>
            <div className="space-y-2">
              {[
                {
                  label: 'Database Connection',
                  icon: Database,
                  status: data.systemHealth.services?.database?.status || (data.systemHealth.databaseFilesCount > 0 ? 'Healthy' : 'Degraded'),
                },
                {
                  label: 'API Services',
                  icon: Globe2,
                  status: data.systemHealth.services?.api?.status || (healthy ? 'Healthy' : 'Degraded'),
                },
                {
                  label: 'Web Application',
                  icon: Boxes,
                  status: data.systemHealth.services?.webApplication?.status || (healthy ? 'Healthy' : 'Degraded'),
                },
                {
                  label: 'Android App',
                  icon: Smartphone,
                  status: data.systemHealth.services?.androidApp?.status || (healthy ? 'Healthy' : 'Degraded'),
                },
              ].map((item) => {
                const isOk = item.status === 'Healthy';
                return (
                  <div key={item.label} className="flex items-center gap-3 rounded-xl px-1 py-2">
                    <item.icon className="h-6 w-6 text-slate-700" />
                    <span className="flex-1 text-xs font-bold text-slate-700 sm:text-sm">{item.label}</span>
                    <span className={`rounded-md px-2.5 py-1 text-[10px] font-bold sm:text-xs ${isOk ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                      {item.status}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-center gap-2 text-xs font-bold text-slate-700">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-white"><Check className="h-4 w-4" /></span>
              {healthy ? 'Everything is running smoothly!' : 'System health requires review'}
            </div>
          </div>
        </section>

        <section className="relative mt-7 flex min-h-[130px] items-center overflow-hidden rounded-[22px] border border-[#F1E3BD] bg-[linear-gradient(90deg,#FFF8E8,#FFFDF8)] px-5 py-5 shadow-[0_8px_22px_rgba(20,35,70,0.06)] sm:px-8">
          <ShieldCheck className="h-16 w-16 shrink-0 text-[#C78300]" strokeWidth={2} />
          <div className="ml-4 min-w-0">
            <h2 className="text-lg font-black text-slate-900 sm:text-2xl">Platform Security</h2>
            <p className="mt-1 text-xs font-semibold text-slate-600 sm:text-sm">Review administrator access controls and platform health.</p>
          </div>
          <button type="button" onClick={() => onNavigate('security')} className="ml-auto shrink-0 rounded-full border-2 border-[#E99A00] px-4 py-2.5 text-xs font-bold text-slate-800 sm:px-6 sm:text-sm">
            View Details <ArrowRight className="ml-1 inline h-4 w-4" />
          </button>
        </section>
      </main>

      {drawerOpen && (
        <div className="fixed inset-0 z-[70] flex">
          <div className="h-full w-[78%] max-w-[320px] bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-lg font-black text-slate-900"><GraduationCap className="h-8 w-8 text-[#E99A00]" /> KAMPUS</div>
              <button type="button" onClick={() => setDrawerOpen(false)}><X className="h-6 w-6" /></button>
            </div>
            <div className="mt-6 space-y-1">
              {modules.map((item) => (
                <button key={item.label} type="button" onClick={() => { onNavigate(item.section); setDrawerOpen(false); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">
                  <item.icon className="h-5 w-5" /> {item.label}
                </button>
              ))}
            </div>
          </div>
          <button type="button" aria-label="Close navigation" className="flex-1 bg-slate-950/40" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      <nav className="fixed bottom-3 left-1/2 z-50 grid w-[calc(100%-24px)] max-w-[760px] -translate-x-1/2 grid-cols-5 rounded-[22px] border border-slate-100 bg-white px-2 py-2 shadow-[0_10px_30px_rgba(20,35,70,0.18)] sm:bottom-5">
        {[
          { label: 'Home', icon: Home, section: 'overview' as AdminSectionId },
          { label: 'Users', icon: Users, section: 'users' as AdminSectionId },
          { label: 'Modules', icon: Boxes, section: 'features' as AdminSectionId },
          { label: 'Analytics', icon: BarChart3, section: 'analytics' as AdminSectionId },
          { label: 'Settings', icon: Settings, section: 'settings' as AdminSectionId },
        ].map((item, index) => (
          <button key={item.label} type="button" onClick={() => onNavigate(item.section)} className={`relative flex h-[58px] flex-col items-center justify-center gap-1 text-[10px] font-bold sm:text-xs ${index === 0 ? 'text-[#E99A00]' : 'text-[#172033]'}`}>
            {index === 0 && <span className="absolute bottom-0 h-1 w-14 rounded-full bg-[#E99A00]" />}
            <item.icon className="h-6 w-6" fill={index === 0 ? '#E99A00' : 'none'} />
            {item.label}
          </button>
        ))}
      </nav>

    </div>
  );
};
