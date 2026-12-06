import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, PackageCheck, Plus, Rocket, Save } from 'lucide-react';
import { useAdminAuth } from '../../context/AdminAuthContext';
import type { AppReleaseRecord } from '../../types/superAdmin';

type ReleasePayload = Omit<AppReleaseRecord, 'id' | 'status' | 'createdAt' | 'createdBy' | 'publishedAt' | 'publishedBy'>;
type ReleaseResponse = { releases: AppReleaseRecord[]; adoptionCounts: Record<string, number> };

const emptyForm = (): ReleasePayload => ({
  versionName: '',
  versionCode: 0,
  packageId: 'com.kampus.studentlife',
  title: '',
  description: '',
  whatsNew: '',
  releaseNotes: { newFeatures: [], improvements: [], bugFixes: [], securityUpdates: [] },
  apkUrl: '',
  apkSha256: '',
  signingCertificateSha256: '',
  apkSizeBytes: null,
  releaseDate: new Date().toISOString().slice(0, 10),
  minSupportedVersionCode: 1,
  mandatory: false,
});

const notesToText = (values: string[]) => values.join('\n');
const textToNotes = (value: string) => value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

export const AdminAppReleaseView: React.FC = () => {
  const { adminFetch, isSuperAdmin } = useAdminAuth();
  const [releases, setReleases] = useState<AppReleaseRecord[]>([]);
  const [adoptionCounts, setAdoptionCounts] = useState<Record<string, number>>({});
  const [form, setForm] = useState<ReleasePayload>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadReleases = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetch<ReleaseResponse>('/api/admin/app-releases');
      setReleases(data.releases);
      setAdoptionCounts(data.adoptionCounts || {});
      setError('');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load app releases.');
    } finally {
      setLoading(false);
    }
  }, [adminFetch]);

  useEffect(() => { void loadReleases(); }, [loadReleases]);

  const updateText = (key: 'versionName' | 'title' | 'description' | 'whatsNew' | 'apkUrl' | 'apkSha256' | 'signingCertificateSha256' | 'releaseDate', value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const saveDraft = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    const payload = {
      ...form,
      releaseNotes: {
        newFeatures: textToNotes(notesToText(form.releaseNotes.newFeatures)),
        improvements: textToNotes(notesToText(form.releaseNotes.improvements)),
        bugFixes: textToNotes(notesToText(form.releaseNotes.bugFixes)),
        securityUpdates: textToNotes(notesToText(form.releaseNotes.securityUpdates)),
      },
    };
    try {
      await adminFetch(editingId ? `/api/admin/app-releases/${editingId}` : '/api/admin/app-releases', {
        method: editingId ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      setNotice(editingId ? 'Draft saved.' : 'Release draft created.');
      setForm(emptyForm());
      setEditingId(null);
      setPreviewOpen(false);
      await loadReleases();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save release.');
    } finally {
      setSaving(false);
    }
  };

  const editDraft = (release: AppReleaseRecord) => {
    setEditingId(release.id);
    setPreviewOpen(false);
    setForm({
      versionName: release.versionName,
      versionCode: release.versionCode,
      packageId: release.packageId,
      title: release.title,
      description: release.description,
      whatsNew: release.whatsNew,
      releaseNotes: release.releaseNotes,
      apkUrl: release.apkUrl,
      apkSha256: release.apkSha256,
      signingCertificateSha256: release.signingCertificateSha256,
      apkSizeBytes: release.apkSizeBytes,
      releaseDate: release.releaseDate.slice(0, 10),
      minSupportedVersionCode: release.minSupportedVersionCode,
      mandatory: release.mandatory,
    });
    setNotice('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const changeReleaseStatus = async (release: AppReleaseRecord) => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const action = release.status === 'Published' ? 'unpublish' : 'publish';
      await adminFetch(`/api/admin/app-releases/${release.id}/${action}`, { method: 'POST' });
      setNotice(action === 'publish' ? `${release.versionName} is published.` : `${release.versionName} is no longer available to new installs.`);
      await loadReleases();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to change release status.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass = 'mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#A78332] focus:ring-2 focus:ring-[#A78332]/15';
  const labelClass = 'block text-xs font-semibold uppercase tracking-wide text-slate-600';

  if (!isSuperAdmin) {
    return <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">Android release management is restricted to Super Admins.</div>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-start gap-4">
          <div className="rounded-2xl bg-[#F7F1E3] p-3 text-[#8B6B24]"><PackageCheck size={24} /></div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#92742E]">KAMPUS Android</p>
            <h1 className="mt-1 text-2xl font-bold text-[#10233F]">App Release Center</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Create release records, publish approved release notes and monitor authenticated, pseudonymized rollout adoption. APK signing is checked against the server’s trusted production certificate before publication.</p>
          </div>
        </div>
        <div className="mt-5 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
          <AlertTriangle size={17} className="mt-0.5 shrink-0" />
          <p>Production publishing stays blocked until <code>ANDROID_RELEASE_CERT_SHA256</code> is configured on the backend and the APK signing fingerprint matches. The Android installer also checks the APK against the installed KAMPUS app.</p>
        </div>
      </header>

      {(error || notice) && (
        <div role={error ? 'alert' : 'status'} className={`rounded-xl border p-3 text-sm ${error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
          {error || notice}
        </div>
      )}

      <form onSubmit={saveDraft} className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-[#10233F]">{editingId ? 'Edit release draft' : 'Create release draft'}</h2>
            <p className="mt-1 text-xs text-slate-500">The server enforces the package ID, TLS URL, version sequence and signing trust.</p>
          </div>
          {editingId && <button type="button" onClick={() => { setEditingId(null); setForm(emptyForm()); setPreviewOpen(false); }} className="text-sm font-semibold text-slate-600 hover:text-slate-900">Cancel edit</button>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className={labelClass}>Version name<input required maxLength={40} className={inputClass} value={form.versionName} onChange={(e) => updateText('versionName', e.target.value)} placeholder="e.g. 1.1.0" /></label>
          <label className={labelClass}>Version code<input required type="number" min={1} className={inputClass} value={form.versionCode || ''} onChange={(e) => setForm((current) => ({ ...current, versionCode: Number(e.target.value) }))} /></label>
          <label className={labelClass}>Minimum supported code<input required type="number" min={1} className={inputClass} value={form.minSupportedVersionCode} onChange={(e) => setForm((current) => ({ ...current, minSupportedVersionCode: Number(e.target.value) }))} /></label>
          <label className={labelClass}>Release title<input required maxLength={100} className={inputClass} value={form.title} onChange={(e) => updateText('title', e.target.value)} /></label>
          <label className={labelClass}>Release date<input required type="date" className={inputClass} value={form.releaseDate} onChange={(e) => updateText('releaseDate', e.target.value)} /></label>
          <label className={labelClass}>APK size (bytes, optional)<input type="number" min={1} className={inputClass} value={form.apkSizeBytes ?? ''} onChange={(e) => setForm((current) => ({ ...current, apkSizeBytes: e.target.value ? Number(e.target.value) : null }))} /></label>
        </div>

        <label className={`${labelClass} normal-case`}>Summary<textarea required maxLength={1000} rows={2} className={inputClass} value={form.description} onChange={(e) => updateText('description', e.target.value)} /></label>
        <label className={`${labelClass} normal-case`}>What’s new<textarea required maxLength={1000} rows={2} className={inputClass} value={form.whatsNew} onChange={(e) => updateText('whatsNew', e.target.value)} /></label>

        <div className="grid gap-4 sm:grid-cols-2">
          {([
            ['newFeatures', 'New features'],
            ['improvements', 'Improvements'],
            ['bugFixes', 'Bug fixes'],
            ['securityUpdates', 'Security updates'],
          ] as const).map(([key, title]) => (
            <label key={key} className={`${labelClass} normal-case`}>{title}<textarea rows={3} className={inputClass} placeholder="One release note per line" value={notesToText(form.releaseNotes[key])} onChange={(e) => setForm((current) => ({ ...current, releaseNotes: { ...current.releaseNotes, [key]: textToNotes(e.target.value) } }))} /></label>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className={`${labelClass} normal-case`}>HTTPS APK URL<input required type="url" className={inputClass} value={form.apkUrl} onChange={(e) => updateText('apkUrl', e.target.value)} placeholder="https://..." /></label>
          <label className={`${labelClass} normal-case`}>APK SHA-256<input required minLength={64} maxLength={64} className={`${inputClass} font-mono`} value={form.apkSha256} onChange={(e) => updateText('apkSha256', e.target.value)} /></label>
          <label className={`${labelClass} normal-case sm:col-span-2`}>Signing certificate SHA-256<input required minLength={64} maxLength={64} className={`${inputClass} font-mono`} value={form.signingCertificateSha256} onChange={(e) => updateText('signingCertificateSha256', e.target.value)} /></label>
        </div>

        <label className="flex min-h-11 items-center gap-3 text-sm text-slate-700">
          <input type="checkbox" checked={form.mandatory} onChange={(e) => setForm((current) => ({ ...current, mandatory: e.target.checked }))} className="h-4 w-4 accent-[#10233F]" />
          Mark update as mandatory
        </label>

        <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-4">
          <button disabled={saving} type="submit" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#10233F] px-5 text-sm font-bold text-white transition hover:bg-[#19385E] disabled:opacity-50">
            <Save size={16} />{saving ? 'Saving…' : editingId ? 'Save draft' : 'Create draft'}
          </button>
          <button
            type="button"
            aria-expanded={previewOpen}
            aria-controls="app-release-preview"
            onClick={() => setPreviewOpen((open) => !open)}
            className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {previewOpen ? 'Hide preview' : 'Preview release'}
          </button>
          {!editingId && <button type="button" onClick={() => { setForm(emptyForm()); setPreviewOpen(false); }} className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50">Clear</button>}
        </div>
      </form>

      {previewOpen && (
        <section id="app-release-preview" aria-label="Student release preview" className="rounded-3xl border border-[#D8C89B] bg-[#FBF9F4] p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[#8B6B24]">Student update preview</p>
              <h2 className="mt-1 text-xl font-bold text-[#10233F]">{form.title || 'Release title'} · v{form.versionName || '—'}</h2>
              <p className="mt-1 text-sm text-slate-600">{form.description || 'Release summary will appear here.'}</p>
            </div>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600">
              {form.mandatory ? 'Mandatory update' : 'Optional update'}
            </span>
          </div>
          <p className="mt-4 text-xs text-slate-500">
            Version code {form.versionCode || '—'} · Release date {form.releaseDate || '—'} · Minimum supported code {form.minSupportedVersionCode}
            {form.apkSizeBytes ? ` · ${(form.apkSizeBytes / 1024 / 1024).toFixed(1)} MB` : ' · Download size unavailable'}
          </p>
          <h3 className="mt-4 text-sm font-bold text-[#10233F]">What’s new</h3>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{form.whatsNew || 'Release notes will appear here.'}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {([
              ['New features', form.releaseNotes.newFeatures],
              ['Improvements', form.releaseNotes.improvements],
              ['Bug fixes', form.releaseNotes.bugFixes],
              ['Security updates', form.releaseNotes.securityUpdates],
            ] as const).map(([heading, notes]) => notes.length > 0 && (
              <div key={heading}>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">{heading}</h4>
                <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-slate-700">
                  {notes.map((note, index) => <li key={`${heading}-${index}`}>{note}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 p-5 sm:px-7">
          <div>
            <h2 className="font-bold text-[#10233F]">Release history</h2>
            <p className="mt-1 text-xs text-slate-500">Adoption counts include authenticated reports only.</p>
          </div>
          <button type="button" onClick={() => void loadReleases()} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">Refresh</button>
        </div>
        {loading ? <div className="p-8 text-center text-sm text-slate-500">Loading release history…</div> : releases.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No Android releases have been created.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {releases.map((release) => (
              <article key={release.id} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-[#10233F]">{release.title} <span className="text-sm font-medium text-slate-500">v{release.versionName} · {release.versionCode}</span></h3>
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${release.status === 'Published' ? 'bg-emerald-50 text-emerald-700' : release.status === 'Draft' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>{release.status}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">{release.whatsNew}</p>
                  <p className="mt-2 text-xs text-slate-500">{release.releaseDate.slice(0, 10)} · {adoptionCounts[release.id] || 0} reported installs · {release.mandatory ? 'Mandatory' : 'Optional'}</p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {release.status === 'Draft' && <button type="button" disabled={saving} onClick={() => editDraft(release)} className="min-h-10 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50">Edit</button>}
                  {(release.status === 'Draft' || release.status === 'Published') && <button type="button" disabled={saving} onClick={() => void changeReleaseStatus(release)} className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-xs font-bold text-white disabled:opacity-50 ${release.status === 'Published' ? 'bg-slate-700 hover:bg-slate-800' : 'bg-[#8B6B24] hover:bg-[#76591C]'}`}>
                    {release.status === 'Published' ? <Download size={14} /> : <Rocket size={14} />}{release.status === 'Published' ? 'Unpublish' : 'Publish'}
                  </button>}
                  {release.status === 'Published' && <span className="inline-flex items-center gap-1 px-2 text-xs font-semibold text-emerald-700"><CheckCircle2 size={15} /> Live</span>}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      <div className="flex items-center gap-2 text-xs text-slate-500"><Plus size={14} /> Each release must use a higher Android version code than the latest published release.</div>
    </div>
  );
};
