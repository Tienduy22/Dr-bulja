import React, { useCallback, useEffect, useMemo, useState } from 'react';
import './autopost.css';

// Existing authenticated EmDash plugin endpoints. No changes to API contracts.
const base = '/_emdash/api/plugins/drbulja-autopost/';
const api = {
  async get(route: string) {
    const r = await fetch(base + route, { credentials: 'same-origin', headers: { 'X-EmDash-Request': '1' } });
    const data = await r.json();
    if (!r.ok || data.success === false) throw Error(data?.error || `HTTP ${r.status}`);
    return data?.data ?? data;
  },
  async post(route: string, body: unknown) {
    const r = await fetch(base + route, { method: 'POST', credentials: 'same-origin', headers: { 'X-EmDash-Request': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await r.json();
    if (!r.ok || data.success === false) throw Error(data?.error || `HTTP ${r.status}`);
    return data?.data ?? data;
  },
};

type Settings = {
  enabled: number | boolean;
  linkedin_enabled: number | boolean;
  facebook_enabled: number | boolean;
  require_approval: number | boolean;
  linkedin_day1: number;
  linkedin_day2: number;
  facebook_day1: number;
  facebook_day2: number;
  publish_hour: number;
};

type Post = {
  id: string;
  channel: string;
  source_title: string;
  source_url: string;
  selection_rank: number;
  page_views: number;
  provider_url?: string;
  scheduled_at: string;
  published_at?: string;
  status: string;
  last_error?: string;
  ai_content: string;
};
type Job = { id: string; week_start: string; week_end: string; status: string; error?: string; selected_count: number };
type Audit = { id: string; created_at: string; channel: string; event: string; error?: string; provider_post_id?: string };
type TestRun = { id: string; day: string; status: string; selected_count: number; error?: string };
type TestDraft = { id: string; run_id: string; day: string; rank: number; source_title: string; source_url: string; source_path: string; page_views: number; channel: string; ai_content: string; facebook_test_status?: string; facebook_test_url?: string; facebook_test_error?: string; facebook_test_approved_content?: string; facebook_test_image_url?: string; facebook_test_photo_id?: string; linkedin_test_status?: string; linkedin_test_url?: string; linkedin_test_error?: string; linkedin_test_approved_content?: string; linkedin_test_image_url?: string; linkedin_test_image_urn?: string };
type State = { config: Settings; credentials?: Record<string, boolean>; posts?: Post[]; jobs?: Job[]; logs?: Audit[]; testRuns?: TestRun[]; testDrafts?: TestDraft[] };
type AnalyticsDiagnostic={start:string;endExclusive:string;startUtc:string;endUtc:string;configuredHost:string;graphQlRows:number;hostMatches:number;eligiblePaths:number;candidateCount:number;distinctHosts:string[];samplePaths:{path:string;views:number}[];candidates:{path:string;views:number}[];};

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const displayDate = (date?: string) => {
  if (!date) return '—';
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' });
};
const statusTone = (status: string) => {
  const s = status.toLowerCase();
  if (['published', 'success', 'completed'].includes(s)) return 'success';
  if (['failed', 'error', 'unknown'].includes(s)) return 'danger';
  if (['scheduled', 'approved', 'processing'].includes(s)) return 'info';
  return 'neutral';
};
const safeLink = (url?: string) => {
  try {
    const u = new URL(url ?? '');
    return ['http:', 'https:'].includes(u.protocol) ? u.href : undefined;
  } catch { return undefined; }
};
function Pill({ tone = 'neutral', children }: { tone?: string; children: React.ReactNode }) {
  return <span className={`ap-pill ap-pill--${tone}`}>{children}</span>;
}
function SectionHeading({ eyebrow, title, description, right }: { eyebrow: string; title: string; description?: string; right?: React.ReactNode }) {
  return <div className="ap-section-heading"><div><span className="ap-eyebrow">{eyebrow}</span><h2>{title}</h2>{description && <p>{description}</p>}</div>{right && <div className="ap-section-action">{right}</div>}</div>;
}
function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="ap-empty"><div className="ap-empty-symbol" aria-hidden="true">≡</div><strong>{title}</strong><p>{detail}</p></div>;
}
function Toggle({ title, description, checked, disabled, onChange }: { title: string; description: string; checked: boolean; disabled: boolean; onChange: (next: boolean) => void }) {
  return <label className={`ap-toggle-row${disabled ? ' ap-toggle-row--disabled' : ''}`}><span className="ap-toggle-copy"><strong>{title}</strong><small>{description}</small></span><input className="ap-toggle-input" type="checkbox" disabled={disabled} checked={checked} onChange={e => onChange(e.target.checked)} /><span className="ap-toggle-track" aria-hidden="true"><span /></span></label>;
}
const configForSave = (settings: Settings) => ({
  enabled: !!settings.enabled,
  linkedin_enabled: !!settings.linkedin_enabled,
  facebook_enabled: !!settings.facebook_enabled,
  require_approval: !!settings.require_approval,
  linkedin_day1: Number(settings.linkedin_day1),
  linkedin_day2: Number(settings.linkedin_day2),
  facebook_day1: Number(settings.facebook_day1),
  facebook_day2: Number(settings.facebook_day2),
  publish_hour: Number(settings.publish_hour),
});

export function HistoryPage() {
  const [data, setData] = useState<State | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [facebookTestEdits,setFacebookTestEdits] = useState<Record<string,string>>({});
  const [linkedinTestEdits,setLinkedinTestEdits] = useState<Record<string,string>>({});
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [filter, setFilter] = useState('all');
  const [analyticsDiagnostic, setAnalyticsDiagnostic] = useState<AnalyticsDiagnostic | null>(null);

  const refresh = useCallback(async (quiet = false) => {
    try {
      if (!quiet) setError('');
      const response = await api.get('state');
      setData(response as State);
      setSettingsDirty(false);
    } catch (err) { setError(String(err)); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const changeSetting = (key: keyof Settings, value: number | boolean) => {
    setData(prev => prev ? { ...prev, config: { ...prev.config, [key]: value } } : prev);
    setSettingsDirty(true);
    setNotice('');
  };
  const act = async (route: string, body: unknown = {}, success = 'Changes saved successfully.') => {
    setBusy(route);
    setError('');
    setNotice('');
    try {
      await api.post(route, body);
      await refresh(true);
      setNotice(success);
      if (route === 'approve') setDrafts({});
    } catch (err) { setError(String(err)); }
    finally { setBusy(''); }
  };

  const publishFacebookTest = async (id:string) => {
    if (!window.confirm('Publish this approved test post LIVE to your Facebook Page? This cannot be undone from EmDash.')) return;
    await act('publishFacebookTest',{id,confirmation:'PUBLISH_FACEBOOK_TEST'},'Facebook publication attempted. Check the published URL or error status below.');
  };

  const publishLinkedInTest = async (id:string) => {
    if (!window.confirm('Publish this approved post LIVE to your LinkedIn Company Page? This cannot be undone from EmDash.')) return;
    await act('publishLinkedInTest',{id,confirmation:'PUBLISH_LINKEDIN_TEST'},'LinkedIn publication attempted. Check the published post or error status below.');
  };

  const diagnose = async () => {
    setBusy('diagnostics');setError('');setNotice('');
    try { setAnalyticsDiagnostic(await api.get('diagnostics') as AnalyticsDiagnostic); }
    catch (err) { setError(String(err)); }
    finally { setBusy(''); }
  };

  const settings = data?.config;
  const credentials = data?.credentials ?? {};
  const allPosts = data?.posts ?? [];
  const jobs = data?.jobs ?? [];
  const logs = data?.logs ?? [];
  const testRuns = data?.testRuns ?? [];
  const testDrafts = data?.testDrafts ?? [];
  const visiblePosts = useMemo(() => allPosts.filter(p => filter === 'all' || p.status === filter), [allPosts, filter]);
  const pendingCount = allPosts.filter(p => ['draft', 'failed', 'scheduled'].includes(p.status)).length;
  const publishedCount = allPosts.filter(p => p.status === 'published').length;
  const failedCount = allPosts.filter(p => ['failed', 'unknown'].includes(p.status)).length;
  const saving = !!busy;
  const hasNetworks = !!(settings?.linkedin_enabled || settings?.facebook_enabled);
  const credentialsList = [
    { key: 'analytics', label: 'Cloudflare Analytics', hint: 'Page views & URL ranking' },
    { key: 'openai', label: 'OpenAI', hint: 'Official weekly automation' },
    { key: 'workersAI', label: 'Workers AI', hint: 'Test Today only · Cloudflare Llama 3.3 70B' },
    { key: 'linkedin', label: 'LinkedIn', hint: 'Organization publishing' },
    { key: 'facebook', label: 'Facebook', hint: 'Page publishing' },
  ];

  return <main className="ap-root">
    <div className="ap-page-header"><div className="ap-page-header-copy"><div className="ap-kicker"><span className="ap-kicker-dot" /> CONTENT AUTOMATION <span className="ap-kicker-sep">/</span> DR BULJA</div><h1>AI AutoPost</h1><p>Turn the two most-viewed articles from last week into platform-ready posts, with a review step before publishing.</p></div><div className="ap-header-actions"><button className="ap-button ap-button--light" type="button" onClick={() => void refresh()} disabled={saving}><span aria-hidden="true">↻</span> Refresh</button><Pill tone={settings?.enabled ? 'success' : 'neutral'}>{settings?.enabled ? 'Automation enabled' : 'Automation paused'}</Pill></div></div>

    {error && <div className="ap-alert ap-alert--error" role="alert"><strong>Action could not be completed</strong><p>{error}</p><button onClick={() => setError('')} aria-label="Dismiss error" type="button">×</button></div>}
    {notice && <div className="ap-alert ap-alert--success" role="status"><strong>{notice}</strong><button onClick={() => setNotice('')} aria-label="Dismiss notification" type="button">×</button></div>}

    {!data ? <div className="ap-loading" role="status">Loading AutoPost dashboard…</div> : <>
      <div className="ap-stats" aria-label="AutoPost overview">
        <div className="ap-stat"><span>Saved posts</span><strong>{allPosts.length}</strong><small>Across both channels</small></div>
        <div className="ap-stat"><span>Awaiting action</span><strong>{pendingCount}</strong><small>Drafts, scheduled & failed</small></div>
        <div className="ap-stat"><span>Published</span><strong>{publishedCount}</strong><small>Successfully sent</small></div>
        <div className="ap-stat"><span>Needs attention</span><strong>{failedCount}</strong><small>Failed or uncertain status</small></div>
      </div>

      <section className="ap-panel ap-connect" aria-label="Service connections"><SectionHeading eyebrow="01 / CONNECTIONS" title="Integration health" description="A configured credential is detected, but successful API access must be verified separately." /><div className="ap-connection-grid">{credentialsList.map(item => <div className="ap-connection" key={item.key}><div className="ap-connection-main"><span className={`ap-connection-indicator ${credentials[item.key] ? 'is-ready' : 'is-missing'}`} /><strong>{item.label}</strong></div><small>{item.hint}</small><Pill tone={credentials[item.key] ? 'success' : 'neutral'}>{credentials[item.key] ? 'Configured' : 'Not connected'}</Pill></div>)}</div></section>

      <div className="ap-config-grid">
        <section className="ap-panel"><SectionHeading eyebrow="02 / CONTROLS" title="Publishing controls" description="Changes take effect after you save these settings." right={settingsDirty ? <Pill tone="warning">Unsaved changes</Pill> : undefined} />
          <div className="ap-toggle-stack">
            <Toggle title="Enable AutoPost" description="Allow automatic weekly selection and due-job processing." checked={!!settings?.enabled} disabled={saving} onChange={v => changeSetting('enabled', v)} />
            <Toggle title="Publish on LinkedIn" description="Send approved content to the connected Company Page." checked={!!settings?.linkedin_enabled} disabled={saving} onChange={v => changeSetting('linkedin_enabled', v)} />
            <Toggle title="Publish on Facebook" description="Send approved content to the connected Facebook Page." checked={!!settings?.facebook_enabled} disabled={saving} onChange={v => changeSetting('facebook_enabled', v)} />
            <Toggle title="Require manual approval" description="Keep an editor in control before publication." checked={!!settings?.require_approval} disabled={saving} onChange={v => changeSetting('require_approval', v)} />
          </div>
          <div className="ap-control-footer"><p>{settings?.enabled ? 'Automation is enabled.' : 'Automatic publishing is currently paused.'} {!hasNetworks ? ' Both publishing channels are disabled.' : ''}</p><button className="ap-button ap-button--primary" type="button" disabled={saving || !settingsDirty} onClick={() => settings && void act('settings', configForSave(settings), 'Publishing settings saved.')}>{busy === 'settings' ? 'Saving…' : 'Save settings'}</button></div>
        </section>

        <section className="ap-panel"><SectionHeading eyebrow="03 / SCHEDULE" title="Weekly publishing slots" description="All times use Asia/Bangkok (UTC+7). Choose different days for the two posts on each channel." />
          <div className="ap-slot-group"><div className="ap-slot-title"><span className="ap-channel-icon ap-channel-icon--linkedin">in</span><strong>LinkedIn</strong><small>2 posts / week</small></div><div className="ap-slot-grid">{(['linkedin_day1', 'linkedin_day2'] as const).map((key, i) => <label className="ap-field" key={key}><span>Post {i + 1}</span><select disabled={saving} value={settings?.[key] ?? 1} onChange={e => changeSetting(key, Number(e.target.value))}>{weekdays.map((day, index) => <option key={day} value={index + 1}>{day}</option>)}</select></label>)}</div></div>
          <div className="ap-slot-group"><div className="ap-slot-title"><span className="ap-channel-icon ap-channel-icon--facebook">f</span><strong>Facebook</strong><small>2 posts / week</small></div><div className="ap-slot-grid">{(['facebook_day1', 'facebook_day2'] as const).map((key, i) => <label className="ap-field" key={key}><span>Post {i + 1}</span><select disabled={saving} value={settings?.[key] ?? 1} onChange={e => changeSetting(key, Number(e.target.value))}>{weekdays.map((day, index) => <option key={day} value={index + 1}>{day}</option>)}</select></label>)}</div></div>
          <div className="ap-time-footer"><label className="ap-field"><span>Publish time (UTC+7)</span><select disabled={saving} value={settings?.publish_hour ?? 9} onChange={e => changeSetting('publish_hour', Number(e.target.value))}>{Array.from({ length: 16 }, (_, i) => i + 7).map(h => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select></label><span>Schedule changes apply when new drafts are created; they do not reschedule existing posts.</span></div>
        </section>
      </div>

      <section className="ap-panel ap-test" aria-label="Test today's Analytics and AI drafts">
        <div className="ap-section-heading"><div><span className="ap-eyebrow">04 / SAFE TEST MODE</span><h2>Test AutoPost · Today</h2><p>Use real page views from today (Asia/Bangkok, UTC+7), choose the 2 most-viewed eligible articles, then generate separate Facebook and LinkedIn drafts with Cloudflare Workers AI. Each draft requires approval and an explicit LIVE publishing action for its own channel. Weekly Cron is not involved.</p></div><div className="ap-section-action"><Pill tone="warning">Facebook + LinkedIn · Manual approval</Pill></div></div>
        <div className="ap-test-actions">
          <button className="ap-button ap-button--light" type="button" disabled={saving || !credentials.analytics} onClick={() => void diagnose()}>{busy === 'diagnostics' ? 'Checking Analytics…' : 'Diagnose Analytics (read-only)'}</button>
        </div>
        {analyticsDiagnostic && <div className="ap-alert" role="status" style={{marginBottom:16,background:'#f1f5f9',color:'#172554',border:'1px solid #cbd5e1'}}>
          <strong>Analytics diagnostics · {analyticsDiagnostic.start} (UTC+7)</strong>
          <p>GraphQL rows: <b>{analyticsDiagnostic.graphQlRows}</b> · Matching hostname: <b>{analyticsDiagnostic.hostMatches}</b> · Eligible article paths: <b>{analyticsDiagnostic.eligiblePaths}</b> · Top candidates: <b>{analyticsDiagnostic.candidateCount}</b></p>
          <p>Configured host: {analyticsDiagnostic.configuredHost} · Returned hosts: {analyticsDiagnostic.distinctHosts.join(', ') || '(none)'}</p>
          <p>UTC query: {analyticsDiagnostic.startUtc} → {analyticsDiagnostic.endUtc}</p>
          {analyticsDiagnostic.candidates.length > 0 && <ol style={{paddingLeft:22,margin:'8px 0'}}>{analyticsDiagnostic.candidates.slice(0,8).map(c=><li key={c.path}>{c.views} views · {c.path}</li>)}</ol>}
          {analyticsDiagnostic.graphQlRows===0 && <p>No analytics rows returned for this date, site tag and API token.</p>}
          {analyticsDiagnostic.graphQlRows>0 && analyticsDiagnostic.hostMatches===0 && <p>Rows exist, but hostname filtering excludes them. Check CF_ANALYTICS_HOST.</p>}
          {analyticsDiagnostic.hostMatches>0 && analyticsDiagnostic.eligiblePaths===0 && <p>Hostname matches, but article path filtering excludes all results.</p>}
          <small>Read-only verification. Does not call OpenAI, alter D1, schedule or publish any post.</small>
        </div>}
        <div className="ap-test-actions">
          <button className="ap-button ap-button--primary ap-button--large" type="button" disabled={saving || settingsDirty || !credentials.analytics || !credentials.workersAI} onClick={() => void act('testToday', {}, 'Workers AI test completed. Review and approve each Facebook / LinkedIn draft separately before publishing.')}>
            {busy === 'testToday' ? 'Workers AI is generating drafts…' : 'Test today · Generate Facebook + LinkedIn drafts'}
          </button>
          <span>Requires 2 eligible article paths with real page views today. Repeat runs reuse existing drafts to avoid unnecessary model calls. Workers AI daily free allowance applies.</span>
        </div>
        {testRuns.length > 0 && <div className="ap-test-run-list" aria-label="Test run history">{testRuns.slice(0,5).map(run => <div key={run.id} className="ap-test-run"><strong>{run.day}</strong><Pill tone={statusTone(run.status)}>{run.status}</Pill><span>{run.error || `${run.selected_count} selected article(s)`}</span></div>)}</div>}
        {testDrafts.length ? <div className="ap-test-draft-grid">{testDrafts.map(draft => {
          if(draft.channel==='linkedin'){
            const status=draft.linkedin_test_status;
            const editable=!status||status==='approved';
            const text=linkedinTestEdits[draft.id]??draft.linkedin_test_approved_content??draft.ai_content;
            const changed=status==='approved'&&text!==draft.linkedin_test_approved_content;
            return <article key={draft.id} className="ap-test-draft">
              <div className="ap-test-draft-head"><Pill tone={status==='published'?'success':status==='unknown'?'danger':status==='approved'?'info':'neutral'}>{status||'Unapproved'}</Pill><strong>LinkedIn draft</strong><span>Rank #{draft.rank} · {draft.page_views} views · {draft.day}</span></div>
              <h3>{draft.source_title}</h3>
              {safeLink(draft.source_url)&&<a href={safeLink(draft.source_url)} rel="noopener noreferrer" target="_blank">View source article</a>}
              <textarea aria-label={`LinkedIn test draft #${draft.rank}`} value={text} rows={9} readOnly={!editable||saving} onChange={e=>setLinkedinTestEdits(prev=>({...prev,[draft.id]:e.target.value}))}/>
              {draft.linkedin_test_image_url&&safeLink(draft.linkedin_test_image_url)&&<div style={{margin:'12px 0'}}><img src={safeLink(draft.linkedin_test_image_url)} alt={`Featured image of ${draft.source_title}`} loading="lazy" style={{display:'block',maxWidth:'100%',maxHeight:280,objectFit:'contain',borderRadius:8}}/><small>Approved EmDash featured image · 1 image will be attached to the LinkedIn post</small></div>}
              {!draft.linkedin_test_image_url&&status!=='published'&&<p>Approve the LinkedIn draft to select the published EmDash featured image; a photo is required.</p>}
              {draft.linkedin_test_error&&<p className="ap-inline-error">{draft.linkedin_test_error} — Inspect your LinkedIn Company Page before any retry.</p>}
              {draft.linkedin_test_url&&safeLink(draft.linkedin_test_url)&&<a href={safeLink(draft.linkedin_test_url)} target="_blank" rel="noopener noreferrer">View published LinkedIn post</a>}
              <div className="ap-post-actions"><span>{status==='published'?'Published once.':status==='unknown'||status==='publishing'?'Do not retry; inspect Company Page.':'Separate approval required; weekly Cron stays unchanged.'}</span><div>
                {editable&&<button className="ap-button ap-button--light" type="button" disabled={saving||!text.trim()||text.length>2800} onClick={()=>void act('approveLinkedInTest',{id:draft.id,content:text},'LinkedIn test draft approved. Nothing has been published yet.')}>{status==='approved'?'Save approval':'Approve LinkedIn draft'}</button>}
                {status==='approved'&&<button className="ap-button ap-button--primary" type="button" disabled={saving||changed||!credentials.linkedin} onClick={()=>void publishLinkedInTest(draft.id)}>Publish LIVE to LinkedIn</button>}
              </div></div>
            </article>;
          }
          const status=draft.facebook_test_status;
          const editable=!status||status==='approved';
          const text=facebookTestEdits[draft.id]??draft.facebook_test_approved_content??draft.ai_content;
          const changed=status==='approved'&&text!==draft.facebook_test_approved_content;
          return <article key={draft.id} className="ap-test-draft">
            <div className="ap-test-draft-head"><Pill tone={status==='published'?'success':status==='unknown'?'danger':status==='approved'?'info':'neutral'}>{status||'Unapproved'}</Pill><strong>Facebook draft</strong><span>Rank #{draft.rank} · {draft.page_views} views · {draft.day}</span></div>
            <h3>{draft.source_title}</h3>
            {safeLink(draft.source_url)&&<a href={safeLink(draft.source_url)} rel="noopener noreferrer" target="_blank">View source article</a>}
            <textarea aria-label={`Facebook test draft #${draft.rank}`} value={text} rows={9} readOnly={!editable||saving} onChange={e=>setFacebookTestEdits(prev=>({...prev,[draft.id]:e.target.value}))}/>
            {draft.facebook_test_image_url&&safeLink(draft.facebook_test_image_url)&&<div style={{margin:'12px 0'}}><img src={safeLink(draft.facebook_test_image_url)} alt={`Featured image of ${draft.source_title}`} loading="lazy" style={{display:'block',maxWidth:'100%',maxHeight:280,objectFit:'contain',borderRadius:8}}/><small>Approved featured image · 1 photo will be attached</small></div>}
            {!draft.facebook_test_image_url&&status!=='published'&&<p>Approve this draft to attach its current published CMS featured image. A featured image is required for the photo test.</p>}
            {draft.facebook_test_error&&<p className="ap-inline-error">{draft.facebook_test_error} — Check Facebook Page manually; never retry an unknown outcome.</p>}
            {draft.facebook_test_url&&safeLink(draft.facebook_test_url)&&<a href={safeLink(draft.facebook_test_url)} target="_blank" rel="noopener noreferrer">View published Facebook post</a>}
            <div className="ap-post-actions"><span>{status==='published'?'Published once.':status==='unknown'||status==='publishing'?'Do not retry; inspect Facebook Page.':'Explicit approval required; weekly Cron stays separate.'}</span><div>
              {editable&&<button className="ap-button ap-button--light" type="button" disabled={saving||!text.trim()||text.length>2800} onClick={()=>void act('approveFacebookTest',{id:draft.id,content:text},'Facebook test draft approved. Nothing has been published yet.')}>{status==='approved'?'Save approval':'Approve Facebook draft'}</button>}
              {status==='approved'&&<button className="ap-button ap-button--primary" type="button" disabled={saving||changed||!credentials.facebook} onClick={()=>void publishFacebookTest(draft.id)}>Publish LIVE to Facebook</button>}
            </div></div>
          </article>;
        })}</div> : <EmptyState title="No Test Today drafts yet" detail="Generate Facebook and LinkedIn drafts first." />}

      </section>

      <section className="ap-panel ap-selection"><div className="ap-selection-info"><span className="ap-eyebrow">04 / WEEKLY SELECTION</span><h2>Generate this week’s drafts</h2><p>Selects the top 2 eligible articles from the <strong>previous complete Monday–Sunday</strong> using real Cloudflare page views. The system generates drafts only; nothing is published by this action.</p><div className="ap-selection-note">New analytics sites may not have data for the previous week. No placeholder traffic is used.</div></div><div className="ap-selection-actions"><button className="ap-button ap-button--primary ap-button--large" disabled={saving || settingsDirty} type="button" title={settingsDirty ? 'Save your settings first' : undefined} onClick={() => void act('select', {}, 'Weekly selection completed. Review newly generated drafts below.')}>{busy === 'select' ? 'Selecting & drafting…' : 'Select top 2 & create drafts'} <span aria-hidden="true">→</span></button>{settingsDirty && <small>Save settings before generating drafts.</small>}</div></section>

      <section className="ap-panel ap-queue"><SectionHeading eyebrow="05 / CONTENT" title="Queue & publishing history" description="Review AI copy, edit it before approval, and track every publication outcome." right={<label className="ap-filter">Status <select aria-label="Filter by status" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All posts</option><option value="draft">Draft</option><option value="scheduled">Scheduled</option><option value="published">Published</option><option value="failed">Failed</option><option value="unknown">Unknown</option><option value="cancelled">Cancelled</option></select></label>} />
        {visiblePosts.length === 0 ? <EmptyState title={allPosts.length ? 'No posts match this filter' : 'Your content queue is empty'} detail={allPosts.length ? 'Choose a different status to see other posts.' : 'Once a weekly selection completes, LinkedIn and Facebook drafts will appear here for review.'} /> : <div className="ap-post-list">{visiblePosts.map(p => {
          const editable = ['draft', 'failed', 'scheduled'].includes(p.status);
          const source = safeLink(p.source_url);
          const published = safeLink(p.provider_url);
          return <article className="ap-post-card" key={p.id}>
            <div className="ap-post-top"><div className="ap-post-titles"><div className="ap-post-meta"><Pill tone={p.channel.toLowerCase() === 'linkedin' ? 'info' : 'neutral'}>{p.channel}</Pill><span>Rank #{p.selection_rank || '—'}</span><span>{p.page_views ?? 0} page views</span></div><h3>{p.source_title || 'Untitled article'}</h3><div className="ap-post-links">{source && <a href={source} target="_blank" rel="noopener noreferrer">Original article ↗</a>}{published && <a href={published} target="_blank" rel="noopener noreferrer">Published post ↗</a>}</div></div><Pill tone={statusTone(p.status)}>{p.status}</Pill></div>
            <div className="ap-post-details"><div><span>Scheduled (UTC+7)</span><strong>{displayDate(p.scheduled_at)}</strong></div>{p.published_at && <div><span>Published (UTC+7)</span><strong>{displayDate(p.published_at)}</strong></div>}</div>
            {p.last_error && <div className="ap-inline-error"><strong>Publishing issue:</strong> {p.last_error}</div>}
            <label className="ap-draft-label" htmlFor={`ap-draft-${p.id}`}>AI draft content</label><textarea id={`ap-draft-${p.id}`} className="ap-draft-text" value={drafts[p.id] ?? p.ai_content ?? ''} disabled={!editable || saving} onChange={e => setDrafts(prev => ({ ...prev, [p.id]: e.target.value }))} aria-label={`Draft for ${p.source_title || p.channel}`} />
            {editable && <div className="ap-post-actions"><span>Review the text and original article before approving.</span><div><button type="button" className="ap-button ap-button--light" disabled={saving} onClick={() => {if (window.confirm('Cancel this scheduled/draft post?')) void act('cancel', { id: p.id }, 'Post cancelled.');}}>Cancel</button><button type="button" className="ap-button ap-button--primary" disabled={saving} onClick={() => void act('approve', { id: p.id, content: drafts[p.id] ?? p.ai_content }, 'Draft approved and scheduled.')}>{busy === 'approve' ? 'Saving…' : 'Approve & schedule'}</button></div></div>}
          </article>;
        })}</div>}
      </section>

      <div className="ap-history-grid"><section className="ap-panel"><SectionHeading eyebrow="06 / OPERATIONS" title="Weekly selection history" />{jobs.length ? <div className="ap-table-wrap"><table className="ap-table"><thead><tr><th>Week</th><th>Status</th><th>Details</th></tr></thead><tbody>{jobs.map(j => <tr key={j.id}><td>{j.week_start} – {j.week_end}</td><td><Pill tone={statusTone(j.status)}>{j.status}</Pill></td><td>{j.error ? <span className="ap-error-text">{j.error}</span> : `${j.selected_count} URLs selected`}</td></tr>)}</tbody></table></div> : <EmptyState title="No weekly jobs yet" detail="Selection runs and their outcomes will be recorded here." />}</section>
      <section className="ap-panel"><SectionHeading eyebrow="07 / AUDIT" title="Publishing activity" />{logs.length ? <div className="ap-table-wrap"><table className="ap-table"><thead><tr><th>Time</th><th>Channel</th><th>Event</th><th>Result</th></tr></thead><tbody>{logs.map(l => <tr key={l.id}><td>{displayDate(l.created_at)}</td><td>{l.channel}</td><td>{l.event}</td><td>{l.error ? <span className="ap-error-text">{l.error}</span> : l.provider_post_id || '—'}</td></tr>)}</tbody></table></div> : <EmptyState title="No publishing activity" detail="Successes, failures and provider IDs are logged after publishing attempts." />}</section></div>
      <footer className="ap-footer">Dr Bulja AutoPost · Analytics-based selection · Publishing is controlled by your settings and approvals.</footer>
    </>}
  </main>;
}
export const pages = { '/history': HistoryPage };
