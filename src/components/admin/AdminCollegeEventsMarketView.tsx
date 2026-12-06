import React, { useEffect, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminCard, AdminFeedbackBanner, StatusLabel } from './AdminShared';

export const AdminCollegeEventsMarketView: React.FC<{ mode: 'colleges' | 'events' | 'marketplace' }> = ({ mode }) => {
  const { adminFetch, hasPermission } = useAdminAuth();

  // Colleges
  const [colleges, setColleges] = useState<any[]>([]);
  const [colName, setColName] = useState('');
  const [colCity, setColCity] = useState('');
  const [colWebsite, setColWebsite] = useState('');
  const [colFeeNote, setColFeeNote] = useState('Unverified / Refer to official website');
  const [colVerified, setColVerified] = useState(false);

  // Events, Clubs & Career
  const [eventsTab, setEventsTab] = useState<'events' | 'career'>('events');
  const [events, setEvents] = useState<any[]>([]);
  const [clubs, setClubs] = useState<any[]>([]);
  const [evTitle, setEvTitle] = useState('');
  const [evVenue, setEvVenue] = useState('Main Auditorium');
  const [evDate, setEvDate] = useState(new Date().toISOString().slice(0, 10));
  const [evCategory, setEvCategory] = useState('Technology');

  // Career
  const [opportunities, setOpportunities] = useState<any[]>([]);
  const [oppTitle, setOppTitle] = useState('');
  const [oppOrg, setOppOrg] = useState('Campus Placement & Career Cell');
  const [oppType, setOppType] = useState('Internship');
  const [oppLocation, setOppLocation] = useState('Bengaluru / Hybrid');

  // Marketplace
  const [listings, setListings] = useState<any[]>([]);
  const [marketRules, setMarketRules] = useState({
    maxActiveListingsPerStudent: 8,
    requireCollegeVerification: true,
    prohibitedKeywords: [] as string[],
    escrowGuidance: '',
  });

  const [notice, setNotice] = useState<{ kind: 'success' | 'error' | 'info'; message: string } | null>(null);

  useEffect(() => {
    if (mode === 'colleges') {
      adminFetch<any>('/api/admin/colleges')
        .then((d) => setColleges(d.colleges || []))
        .catch((e) => setNotice({ kind: 'error', message: e.message }));
    } else if (mode === 'events') {
      adminFetch<any>('/api/admin/events')
        .then((d) => {
          setEvents(d.events || []);
          setClubs(d.clubs || []);
        })
        .catch((e) => setNotice({ kind: 'error', message: e.message }));
      adminFetch<any>('/api/admin/career')
        .then((d) => setOpportunities(d.opportunities || []))
        .catch(() => {});
    } else {
      adminFetch<any>('/api/admin/market')
        .then((d) => {
          setListings(d.listings || []);
          if (d.rules) setMarketRules(d.rules);
        })
        .catch((e) => setNotice({ kind: 'error', message: e.message }));
    }
  }, [mode, adminFetch]);

  const addCollege = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!colName.trim()) return;
    try {
      const res = await adminFetch<any>('/api/admin/colleges', {
        method: 'POST',
        body: JSON.stringify({
          name: colName,
          city: colCity,
          website: colWebsite,
          feeNote: colFeeNote,
          verified: colVerified,
        }),
      });
      setColleges(res.colleges);
      setColName('');
      setColCity('');
      setColWebsite('');
      setNotice({ kind: 'success', message: 'Institution record saved.' });
    } catch (e) {
      setNotice({ kind: 'error', message: e instanceof Error ? e.message : 'Failed to save college.' });
    }
  };

  const deleteCollege = async (id: string) => {
    try {
      const res = await adminFetch<any>(`/api/admin/colleges/${id}`, { method: 'DELETE' });
      setColleges(res.colleges);
    } catch (e) {
      setNotice({ kind: 'error', message: e instanceof Error ? e.message : 'Delete failed.' });
    }
  };

  const createEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    try {
      const res = await adminFetch<any>('/api/admin/events', {
        method: 'POST',
        body: JSON.stringify({ title: evTitle, venue: evVenue, startDateISO: evDate, category: evCategory, status: 'Upcoming' }),
      });
      setEvents(res.events || []);
      setEvTitle('');
      setNotice({ kind: 'success', message: 'Campus event created and published to Student App.' });
    } catch (e) {
      setNotice({ kind: 'error', message: e instanceof Error ? e.message : 'Event creation failed.' });
    }
  };

  const runEventAction = async (id: string, action: 'publish' | 'unpublish' | 'archive' | 'restore') => {
    try {
      const res = await adminFetch<any>(`/api/admin/events/${id}/${action}`, { method: 'POST' });
      setEvents((prev) => prev.map((ev) => (ev.id === id ? res.event : ev)));
      setNotice({ kind: 'success', message: `Event ${action}ed cleanly.` });
    } catch (e) {
      setNotice({ kind: 'error', message: e instanceof Error ? e.message : 'Action failed.' });
    }
  };

  const deleteEventRecord = async (id: string) => {
    try {
      const res = await adminFetch<any>(`/api/admin/events/${id}`, { method: 'DELETE' });
      if (res.archived) {
        setEvents((prev) => prev.map((ev) => (ev.id === id ? res.event : ev)));
        setNotice({ kind: 'info', message: `Event archived to preserve ${res.preservedRegistrations} student registration(s).` });
      } else {
        setEvents((prev) => prev.filter((ev) => ev.id !== id));
        setNotice({ kind: 'success', message: 'Event deleted.' });
      }
    } catch (e) {
      setNotice({ kind: 'error', message: e instanceof Error ? e.message : 'Delete failed.' });
    }
  };

  const createCareerOpp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oppTitle.trim()) return;
    try {
      const res = await adminFetch<any>('/api/admin/career', {
        method: 'POST',
        body: JSON.stringify({ title: oppTitle, organizationName: oppOrg, opportunityType: oppType, location: oppLocation }),
      });
      setOpportunities(res.opportunities || []);
      setOppTitle('');
      setNotice({ kind: 'success', message: 'Opportunity published to Career Portal.' });
    } catch (e) {
      setNotice({ kind: 'error', message: e instanceof Error ? e.message : 'Failed to create opportunity.' });
    }
  };

  const runCareerAction = async (id: string, action: 'publish' | 'unpublish' | 'archive' | 'restore') => {
    try {
      const res = await adminFetch<any>(`/api/admin/career/${id}/${action}`, { method: 'POST' });
      setOpportunities((prev) => prev.map((o) => (o.id === id ? res.opportunity : o)));
      setNotice({ kind: 'success', message: `Opportunity ${action}ed.` });
    } catch (e) {
      setNotice({ kind: 'error', message: e instanceof Error ? e.message : 'Action failed.' });
    }
  };

  const runCollegeAction = async (id: string, action: 'publish' | 'unpublish' | 'verify') => {
    try {
      const res = await adminFetch<any>(`/api/admin/colleges/${id}/${action}`, { method: 'POST' });
      setColleges((prev) => prev.map((c) => (c.id === id ? res.college : c)));
      setNotice({ kind: 'success', message: `Institution ${action}ed.` });
    } catch (e) {
      setNotice({ kind: 'error', message: e instanceof Error ? e.message : 'Action failed.' });
    }
  };

  const moderateListing = async (id: string, action: 'approve' | 'flag' | 'remove') => {
    try {
      const res = await adminFetch<any>('/api/admin/market/action', {
        method: 'POST',
        body: JSON.stringify({ id, action }),
      });
      setListings(res.listings);
      setNotice({ kind: 'success', message: `Listing updated (${action}).` });
    } catch (e) {
      setNotice({ kind: 'error', message: e instanceof Error ? e.message : 'Moderation failed.' });
    }
  };

  const saveMarketRules = async () => {
    try {
      const res = await adminFetch<any>('/api/admin/market/rules', {
        method: 'PUT',
        body: JSON.stringify(marketRules),
      });
      setMarketRules(res.rules);
      setNotice({ kind: 'success', message: 'Marketplace policy saved.' });
    } catch (e) {
      setNotice({ kind: 'error', message: e instanceof Error ? e.message : 'Failed.' });
    }
  };

  if (mode === 'colleges') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
            College Directory Management
          </h1>
          <p className="text-xs text-slate-500">
            Verify institutional records explicitly and clearly label unverified fee or cutoff notes.
          </p>
        </div>

        <AdminFeedbackBanner notice={notice} onDismiss={() => setNotice(null)} />

        {hasPermission('create') && (
          <AdminCard title="Add Institution Record">
            <form onSubmit={addCollege} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Institution Name</label>
                <input
                  type="text"
                  required
                  value={colName}
                  onChange={(e) => setColName(e.target.value)}
                  placeholder="e.g. National Institute of Technology"
                  className="w-full px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">City</label>
                <input
                  type="text"
                  value={colCity}
                  onChange={(e) => setColCity(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Official Website</label>
                <input
                  type="text"
                  value={colWebsite}
                  onChange={(e) => setColWebsite(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add College
              </button>
            </form>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={colVerified}
                  onChange={(e) => setColVerified(e.target.checked)}
                />
                Source Verified Record
              </label>
              <input
                type="text"
                value={colFeeNote}
                onChange={(e) => setColFeeNote(e.target.value)}
                className="flex-1 min-w-[240px] px-3 py-1 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>
          </AdminCard>
        )}

        <AdminCard title={`Indexed Institutions (${colleges.length})`}>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[480px] overflow-y-auto">
            {colleges.map((c) => (
              <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-slate-900 dark:text-slate-100">{c.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {c.city} {c.state} · {c.feeNote || 'Refer to official portal'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusLabel status={c.verificationStatus === 'Verified' ? 'Verified' : 'Unverified'} />
                  <StatusLabel status={c.publishStatus || 'Published'} />
                  {hasPermission('publish') && (
                    <button
                      type="button"
                      onClick={() => runCollegeAction(c.id, c.publishStatus === 'Unpublished' ? 'publish' : 'unpublish')}
                      className="px-2 py-1 rounded border border-slate-200 font-semibold"
                    >
                      {c.publishStatus === 'Unpublished' ? 'Publish' : 'Unpublish'}
                    </button>
                  )}
                  {c.verificationStatus !== 'Verified' && hasPermission('approve') && (
                    <button
                      type="button"
                      onClick={() => runCollegeAction(c.id, 'verify')}
                      className="px-2 py-1 rounded border border-emerald-200 text-emerald-700 font-semibold"
                    >
                      Verify
                    </button>
                  )}
                  {hasPermission('delete') && (
                    <button
                      type="button"
                      onClick={() => deleteCollege(c.id)}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </AdminCard>
      </div>
    );
  }

  if (mode === 'events') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
              Events, Clubs & Career Management
            </h1>
            <p className="text-xs text-slate-500">
              Full lifecycle publishing and moderation synced live with Student Campus Life & Career Portal.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEventsTab('events')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${eventsTab === 'events' ? 'bg-[#12284D] text-white' : 'bg-white border border-slate-200 text-slate-700'}`}
            >
              Events & Clubs ({events.length})
            </button>
            <button
              type="button"
              onClick={() => setEventsTab('career')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${eventsTab === 'career' ? 'bg-[#12284D] text-white' : 'bg-white border border-slate-200 text-slate-700'}`}
            >
              Career & Opportunities ({opportunities.length})
            </button>
          </div>
        </div>

        <AdminFeedbackBanner notice={notice} onDismiss={() => setNotice(null)} />

        {eventsTab === 'career' ? (
          <>
            {hasPermission('create') && (
              <AdminCard title="Publish Job, Internship, or Drive">
                <form onSubmit={createCareerOpp} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                  <input type="text" required placeholder="Role / Opportunity Title" value={oppTitle} onChange={(e) => setOppTitle(e.target.value)} className="sm:col-span-2 px-3 py-1.5 text-xs rounded-lg bg-slate-50 border border-slate-200" />
                  <input type="text" placeholder="Company / Organization" value={oppOrg} onChange={(e) => setOppOrg(e.target.value)} className="px-3 py-1.5 text-xs rounded-lg bg-slate-50 border border-slate-200" />
                  <select value={oppType} onChange={(e) => setOppType(e.target.value)} className="px-3 py-1.5 text-xs rounded-lg bg-slate-50 border border-slate-200">
                    <option value="Internship">Internship</option>
                    <option value="Full-Time">Full-Time Job</option>
                    <option value="Hackathon">Hackathon</option>
                    <option value="Fellowship">Fellowship</option>
                  </select>
                  <button type="submit" className="px-4 py-1.5 rounded-lg bg-[#D88A00] text-white text-xs font-bold inline-flex items-center justify-center gap-1">
                    <Plus className="w-3.5 h-3.5" /> Publish
                  </button>
                </form>
              </AdminCard>
            )}
            <AdminCard title={`Career Opportunities (${opportunities.length})`}>
              <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
                {opportunities.map((opp) => (
                  <div key={opp.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-slate-900">{opp.title}</div>
                      <div className="text-[11px] text-slate-500">{opp.organizationName} · {opp.opportunityType} · {opp.location}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusLabel status={opp.status || 'Open'} />
                      <button type="button" onClick={() => runCareerAction(opp.id, opp.status === 'Unpublished' ? 'publish' : 'unpublish')} className="px-2 py-1 rounded border border-slate-200 font-semibold">
                        {opp.status === 'Unpublished' ? 'Publish' : 'Unpublish'}
                      </button>
                      <button type="button" onClick={() => runCareerAction(opp.id, opp.status === 'Archived' ? 'restore' : 'archive')} className="px-2 py-1 rounded border border-slate-200 font-semibold">
                        {opp.status === 'Archived' ? 'Restore' : 'Archive'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </AdminCard>
          </>
        ) : (
          <>
            {hasPermission('events.create') && (
              <AdminCard title="Publish New Campus Event">
                <form onSubmit={createEvent} className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Event Title"
                    value={evTitle}
                    onChange={(e) => setEvTitle(e.target.value)}
                    className="sm:col-span-2 px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="text"
                    placeholder="Venue"
                    value={evVenue}
                    onChange={(e) => setEvVenue(e.target.value)}
                    className="px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="date"
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                    className="px-3 py-1.5 text-xs rounded-lg bg-slate-50 border border-slate-200"
                  />
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-[#D88A00] text-white text-xs font-bold inline-flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Publish Event
                  </button>
                </form>
              </AdminCard>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <AdminCard title={`Campus Events (${events.length})`}>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[440px] overflow-y-auto">
                  {events.map((ev) => (
                    <div key={ev.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold truncate">{ev.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {ev.venue} · {ev.startDateISO || ev.dateISO}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusLabel status={ev.status || 'Upcoming'} />
                        <button
                          type="button"
                          onClick={() => runEventAction(ev.id, ev.status === 'Unpublished' || ev.status === 'Draft' ? 'publish' : 'unpublish')}
                          className="px-2 py-1 rounded border border-slate-200 font-semibold"
                        >
                          {ev.status === 'Unpublished' || ev.status === 'Draft' ? 'Publish' : 'Unpublish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => runEventAction(ev.id, ev.status === 'Archived' ? 'restore' : 'archive')}
                          className="px-2 py-1 rounded border border-slate-200 font-semibold"
                        >
                          {ev.status === 'Archived' ? 'Restore' : 'Archive'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteEventRecord(ev.id)}
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </AdminCard>

              <AdminCard title={`Registered Student Clubs (${clubs.length})`}>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[440px] overflow-y-auto">
                  {clubs.map((cl) => (
                    <div key={cl.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-bold">{cl.name}</div>
                        <div className="text-[11px] text-slate-500">{cl.category}</div>
                      </div>
                      <StatusLabel status={cl.status || 'Active'} />
                    </div>
                  ))}
                </div>
              </AdminCard>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
            Marketplace Governance & Listings
          </h1>
          <p className="text-xs text-slate-500">
            Moderate student marketplace listings, enforce listing caps, and review flagged items.
          </p>
        </div>
        <button
          type="button"
          onClick={saveMarketRules}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold"
        >
          <Save className="w-3.5 h-3.5" />
          Save Policy Rules
        </button>
      </div>

      <AdminFeedbackBanner notice={notice} onDismiss={() => setNotice(null)} />

      <AdminCard title="Marketplace Policy Rules">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold mb-1">Max Active Listings Per Student</label>
            <input
              type="number"
              value={marketRules.maxActiveListingsPerStudent}
              onChange={(e) =>
                setMarketRules({ ...marketRules, maxActiveListingsPerStudent: Number(e.target.value) })
              }
              className="w-full px-3 py-1.5 font-mono rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>
          <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800 font-semibold">
            <span>Require Verified Campus Profile</span>
            <input
              type="checkbox"
              checked={marketRules.requireCollegeVerification}
              onChange={(e) =>
                setMarketRules({ ...marketRules, requireCollegeVerification: e.target.checked })
              }
            />
          </label>
        </div>
      </AdminCard>

      <AdminCard title={`Marketplace Listings (${listings.length})`}>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
          {listings.map((lst) => (
            <div key={lst.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-bold">{lst.title}</div>
                <div className="text-[11px] text-slate-500">
                  {lst.category} · ₹{lst.price} · Seller: {lst.sellerName || 'Student'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <StatusLabel status={lst.status || 'Available'} />
                {hasPermission('approve') && (
                  <>
                    <button
                      type="button"
                      onClick={() => moderateListing(lst.id, 'approve')}
                      className="px-2 py-1 rounded border border-emerald-200 text-emerald-700 font-semibold"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => moderateListing(lst.id, 'remove')}
                      className="px-2 py-1 rounded border border-red-200 text-red-700 font-semibold"
                    >
                      Remove
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </AdminCard>
    </div>
  );
};
