import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { CarbonPublicConfig } from '../config.ts';
import type { CarbonDashboardSummary } from '../types.ts';
import { DEMO_CARBON_DASHBOARD, DEMO_CARBON_WATERMARK } from '../mock/demoCarbonSandbox.ts';
import { useCarbonApi } from './useCarbonApi.ts';
import { CarbonOverview } from './CarbonOverview.tsx';
import { CarbonProjects } from './CarbonProjects.tsx';
import { CarbonOperations } from './CarbonOperations.tsx';
import { CarbonMrv } from './CarbonMrv.tsx';
import { CarbonRegistry } from './CarbonRegistry.tsx';
import { CarbonMarket } from './CarbonMarket.tsx';
import { CarbonFinance } from './CarbonFinance.tsx';
import { CarbonEsg } from './CarbonEsg.tsx';
import { CarbonAudit } from './CarbonAudit.tsx';
import { VerifierWorkspace } from './VerifierWorkspace.tsx';
import { CarbonTasks } from './CarbonTasks.tsx';
import { CarbonPassport } from './CarbonPassport.tsx';
import { CarbonCorporate } from './CarbonCorporate.tsx';
import { CarbonPortfolio } from './CarbonPortfolio.tsx';
import { CarbonSponsorRewards } from './CarbonSponsorRewards.tsx';
import { CarbonFinancing } from './CarbonFinancing.tsx';
import { HighRiskConfirmModal, type HighRiskConfirmRequest } from './HighRiskConfirmModal.tsx';

type CarbonTab =
  | 'overview'
  | 'tasks'
  | 'passport'
  | 'projects'
  | 'operations'
  | 'mrv'
  | 'verifier'
  | 'registry'
  | 'market'
  | 'finance'
  | 'corporate'
  | 'portfolio'
  | 'sponsor'
  | 'financing'
  | 'esg'
  | 'audit';

interface Props {
  mode: 'live' | 'demo';
  token?: string;
  carbonConfig?: CarbonPublicConfig;
  onUnauthorized?: () => void;
}

export const CarbonWorkspace: React.FC<Props> = ({ mode, token, carbonConfig, onUnauthorized }) => {
  const api = useCarbonApi(token, onUnauthorized);
  const [tab, setTab] = useState<CarbonTab>('overview');
  const [moreOpen, setMoreOpen] = useState(false);

  const [summary, setSummary] = useState<CarbonDashboardSummary | null>(mode === 'demo' ? DEMO_CARBON_DASHBOARD : null);
  const [projects, setProjects] = useState<Array<Record<string, unknown>>>([]);
  const [facilities, setFacilities] = useState<Array<Record<string, unknown>>>([]);
  const [sources, setSources] = useState<Array<Record<string, unknown>>>([]);
  const [methodologies, setMethodologies] = useState<Array<Record<string, unknown>>>([]);
  const [units, setUnits] = useState<Array<Record<string, unknown>>>([]);
  const [esgReports, setEsgReports] = useState<Array<Record<string, unknown>>>([]);
  const [auditEvents, setAuditEvents] = useState<Array<Record<string, unknown>>>([]);
  const [reconciliation, setReconciliation] = useState<Record<string, unknown> | null>(null);
  const [tasks, setTasks] = useState<Array<Record<string, unknown>>>([]);
  const [passports, setPassports] = useState<Array<Record<string, unknown>>>([]);
  const [serviceAccounts, setServiceAccounts] = useState<Array<Record<string, unknown>>>([]);
  const [portfolioSummary, setPortfolioSummary] = useState<Record<string, unknown> | null>(null);
  const [rewardPrograms, setRewardPrograms] = useState<Array<Record<string, unknown>>>([]);
  const [financingCases, setFinancingCases] = useState<Array<Record<string, unknown>>>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [filterProjectId, setFilterProjectId] = useState('');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [highRiskReq, setHighRiskReq] = useState<HighRiskConfirmRequest | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const liveDisabled = mode === 'live' && carbonConfig && !carbonConfig.enabled;

  const tabs = useMemo(() => {
    const isDemo = mode === 'demo';
    const items: Array<{ id: CarbonTab; label: string; primary?: boolean }> = [
      { id: 'overview', label: 'Ringkasan', primary: true },
    ];
    if (isDemo || carbonConfig?.readinessEnabled) items.push({ id: 'tasks', label: 'Tugas', primary: true });
    if (isDemo || carbonConfig?.passportEnabled) items.push({ id: 'passport', label: 'Paspor', primary: true });
    items.push(
      { id: 'projects', label: 'Proyek' },
      { id: 'operations', label: 'Traceability' },
      { id: 'mrv', label: 'dMRV' },
      { id: 'verifier', label: 'Verifikator' },
      { id: 'registry', label: 'Registry' },
      { id: 'market', label: 'Pasar' },
      { id: 'finance', label: 'Keuangan' }
    );
    if (isDemo || carbonConfig?.corporateEnabled) items.push({ id: 'corporate', label: 'Korporasi' });
    if (isDemo || carbonConfig?.portfolioEnabled) items.push({ id: 'portfolio', label: 'Portofolio' });
    if (isDemo || carbonConfig?.sponsorEnabled) items.push({ id: 'sponsor', label: 'Sponsor' });
    if (isDemo || carbonConfig?.financingEnabled) items.push({ id: 'financing', label: 'Pembiayaan' });
    items.push({ id: 'esg', label: 'ESG' }, { id: 'audit', label: 'Audit' });
    return items;
  }, [mode, carbonConfig]);

  const primaryTabs = tabs.filter((t) => t.primary);
  const secondaryTabs = tabs.filter((t) => !t.primary);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  // Load shared selectors once per live session/refresh
  useEffect(() => {
    if (mode !== 'live' || !token || liveDisabled) return;
    const ctrl = new AbortController();
    void (async () => {
      const [projRes, facRes] = await Promise.allSettled([
        api.get('/projects', { signal: ctrl.signal }),
        api.get('/facilities', { signal: ctrl.signal }),
      ]);
      if (ctrl.signal.aborted) return;
      if (projRes.status === 'fulfilled') setProjects((projRes.value.projects as Array<Record<string, unknown>>) ?? []);
      if (facRes.status === 'fulfilled') setFacilities((facRes.value.facilities as Array<Record<string, unknown>>) ?? []);
    })();
    return () => ctrl.abort();
  }, [mode, token, liveDisabled, api, refreshTick]);

  // Lazy per-tab loader with AbortController (zero eager fetch-all on mount)
  useEffect(() => {
    if (mode !== 'live' || !token || liveDisabled) return;
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);

    void (async () => {
      try {
        if (tab === 'overview') {
          const qs = new URLSearchParams();
          if (filterProjectId) qs.set('projectId', filterProjectId);
          if (filterFrom) qs.set('from', filterFrom);
          if (filterTo) qs.set('to', filterTo);
          const query = qs.toString() ? `?${qs.toString()}` : '';
          const dash = (await api.get(`/dashboard${query}`, { signal: ctrl.signal })) as unknown as CarbonDashboardSummary;
          if (!ctrl.signal.aborted) setSummary(dash);
        } else if (tab === 'operations') {
          const srcRes = await api.get('/sources', { signal: ctrl.signal });
          if (!ctrl.signal.aborted) setSources((srcRes.sources as Array<Record<string, unknown>>) ?? []);
        } else if (tab === 'mrv') {
          const methRes = await api.get('/methodologies', { signal: ctrl.signal });
          if (!ctrl.signal.aborted) setMethodologies((methRes.methodologies as Array<Record<string, unknown>>) ?? []);
        } else if (tab === 'registry' || tab === 'market') {
          const unitRes = await api.get('/units', { signal: ctrl.signal });
          if (!ctrl.signal.aborted) setUnits((unitRes.units as Array<Record<string, unknown>>) ?? []);
        } else if (tab === 'esg') {
          const esgRes = await api.get('/esg/reports', { signal: ctrl.signal });
          if (!ctrl.signal.aborted) setEsgReports((esgRes.reports as Array<Record<string, unknown>>) ?? []);
        } else if (tab === 'audit') {
          const [audRes, recRes] = await Promise.allSettled([
            api.get('/audit', { signal: ctrl.signal }),
            api.get('/reconciliation', { signal: ctrl.signal }),
          ]);
          if (ctrl.signal.aborted) return;
          if (audRes.status === 'fulfilled') setAuditEvents((audRes.value.events as Array<Record<string, unknown>>) ?? []);
          if (recRes.status === 'fulfilled') setReconciliation(recRes.value);
        } else if (tab === 'tasks' && carbonConfig?.readinessEnabled) {
          const res = await api.get('/tasks', { signal: ctrl.signal });
          if (!ctrl.signal.aborted) setTasks((res.tasks as Array<Record<string, unknown>>) ?? []);
        } else if (tab === 'passport' && carbonConfig?.passportEnabled) {
          const res = await api.get('/passports', { signal: ctrl.signal });
          if (!ctrl.signal.aborted) setPassports((res.passports as Array<Record<string, unknown>>) ?? []);
        } else if (tab === 'corporate' && carbonConfig?.corporateEnabled) {
          const res = await api.get('/service-accounts', { signal: ctrl.signal });
          if (!ctrl.signal.aborted) setServiceAccounts((res.accounts as Array<Record<string, unknown>>) ?? []);
        } else if (tab === 'portfolio' && carbonConfig?.portfolioEnabled) {
          const res = await api.get('/portfolio-summary', { signal: ctrl.signal });
          if (!ctrl.signal.aborted) setPortfolioSummary(res);
        } else if (tab === 'sponsor' && carbonConfig?.sponsorEnabled) {
          const res = await api.get('/reward-programs', { signal: ctrl.signal });
          if (!ctrl.signal.aborted) setRewardPrograms((res.programs as Array<Record<string, unknown>>) ?? []);
        } else if (tab === 'financing' && carbonConfig?.financingEnabled) {
          const res = await api.get('/financing-cases', { signal: ctrl.signal });
          if (!ctrl.signal.aborted) setFinancingCases((res.cases as Array<Record<string, unknown>>) ?? []);
        }
      } catch (e) {
        if (!ctrl.signal.aborted) {
          setError(e instanceof Error ? e.message : 'Gagal memuat data SOCIET Carbon');
        }
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    })();

    return () => ctrl.abort();
  }, [mode, token, liveDisabled, api, tab, filterProjectId, filterFrom, filterTo, refreshTick, carbonConfig]);

  function selectTab(next: CarbonTab) {
    setTab(next);
    setMoreOpen(false);
  }

  if (liveDisabled) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
        <h2 className="text-lg font-bold text-slate-900">SOCIET Carbon</h2>
        <p role="status" className="text-sm text-slate-700">
          Modul SOCIET Carbon saat ini nonaktif pada server operasional (<code>SOCIET_CARBON_ENABLED=false</code>). Tidak ada fallback ke data simulasi atau mock.
        </p>
        <p className="text-xs text-slate-500">
          Aktifkan secara bertahap setelah persetujuan legal, pemetaan fasilitas, dan metodologi pengomposan selesai.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-3 min-w-0">
      <header className="bg-white border rounded-xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-emerald-900">SOCIET Carbon</h2>
          <p className="text-xs text-slate-600">Lapisan dMRV, traceability, paspor digital, integritas unit karbon, dan rekonsiliasi terpisah dari operasional TPS3R.</p>
        </div>
        {mode === 'live' && (
          <button
            type="button"
            onClick={triggerRefresh}
            disabled={loading}
            className="bg-emerald-700 text-white rounded-lg px-3 py-2 text-xs font-semibold min-h-[44px] disabled:opacity-50"
          >
            Muat ulang Carbon
          </button>
        )}
      </header>

      {mode === 'demo' && (
        <div role="note" className="bg-amber-100 border border-amber-300 text-amber-950 rounded-xl p-3 text-xs font-bold">
          {DEMO_CARBON_WATERMARK}
        </div>
      )}

      {statusMsg && (
        <p role="status" className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg p-3 text-xs">
          {statusMsg}
        </p>
      )}

      {/* Desktop / Tablet horizontal tabs */}
      <nav aria-label="Navigasi SOCIET Carbon" className="hidden sm:flex gap-1 overflow-x-auto bg-white border rounded-xl p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => selectTab(t.id)}
            className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold min-h-[44px] focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
              tab === t.id ? 'bg-emerald-700 text-white' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* Mobile compact primary nav + Lainnya drawer */}
      <nav aria-label="Navigasi Mobile SOCIET Carbon" className="sm:hidden bg-white border rounded-xl p-1 space-y-1">
        <div className="grid grid-cols-4 gap-1">
          {primaryTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-current={tab === t.id ? 'page' : undefined}
              onClick={() => selectTab(t.id)}
              className={`rounded-lg px-2 py-2 text-[11px] font-semibold min-h-[44px] truncate ${
                tab === t.id ? 'bg-emerald-700 text-white' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
          <button
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((v) => !v)}
            className={`rounded-lg px-2 py-2 text-[11px] font-semibold min-h-[44px] ${
              moreOpen || secondaryTabs.some((s) => s.id === tab) ? 'bg-emerald-50 text-emerald-900 border border-emerald-200' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            Lainnya
          </button>
        </div>
        {moreOpen && (
          <div className="grid grid-cols-2 gap-1 pt-1 border-t">
            {secondaryTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-current={tab === t.id ? 'page' : undefined}
                onClick={() => selectTab(t.id)}
                className={`rounded-lg px-3 py-2 text-xs font-semibold min-h-[44px] text-left ${
                  tab === t.id ? 'bg-emerald-700 text-white' : 'text-slate-700 bg-slate-50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
      </nav>

      {tab === 'overview' && (
        <CarbonOverview
          mode={mode}
          summary={summary}
          loading={loading}
          error={error}
          projects={projects}
          filterProjectId={filterProjectId}
          filterFrom={filterFrom}
          filterTo={filterTo}
          onFilterChange={(f) => {
            setFilterProjectId(f.projectId);
            setFilterFrom(f.from);
            setFilterTo(f.to);
          }}
          onRetry={triggerRefresh}
        />
      )}
      {tab === 'tasks' && (
        <CarbonTasks mode={mode} api={api} projects={projects} tasks={tasks} onRefresh={triggerRefresh} onStatus={setStatusMsg} />
      )}
      {tab === 'passport' && (
        <CarbonPassport mode={mode} api={api} facilities={facilities} passports={passports} onRefresh={triggerRefresh} onStatus={setStatusMsg} />
      )}
      {tab === 'projects' && (
        <CarbonProjects mode={mode} api={api} projects={projects} facilities={facilities} onRefresh={triggerRefresh} onStatus={setStatusMsg} />
      )}
      {tab === 'operations' && (
        <CarbonOperations mode={mode} token={token} api={api} sources={sources} onRefresh={triggerRefresh} onStatus={setStatusMsg} />
      )}
      {tab === 'mrv' && (
        <CarbonMrv
          mode={mode}
          api={api}
          methodologies={methodologies}
          projects={projects}
          facilities={facilities}
          onRefresh={triggerRefresh}
          onStatus={setStatusMsg}
          onConfirmHighRisk={setHighRiskReq}
        />
      )}
      {tab === 'verifier' && (
        <VerifierWorkspace mode={mode} api={api} projectsCount={projects.length} onStatus={setStatusMsg} onConfirmHighRisk={setHighRiskReq} />
      )}
      {tab === 'registry' && (
        <CarbonRegistry
          mode={mode}
          api={api}
          units={units}
          projects={projects}
          registryMode={carbonConfig?.registryMode ?? 'manual'}
          onRefresh={triggerRefresh}
          onStatus={setStatusMsg}
          onConfirmHighRisk={setHighRiskReq}
        />
      )}
      {tab === 'market' && (
        <CarbonMarket
          mode={mode}
          api={api}
          units={units}
          exchangeMode={carbonConfig?.exchangeMode ?? 'manual'}
          onRefresh={triggerRefresh}
          onStatus={setStatusMsg}
          onConfirmHighRisk={setHighRiskReq}
        />
      )}
      {tab === 'finance' && (
        <CarbonFinance
          mode={mode}
          api={api}
          projects={projects}
          settledCashRp={summary?.settledCashRp ?? null}
          onRefresh={triggerRefresh}
          onStatus={setStatusMsg}
          onConfirmHighRisk={setHighRiskReq}
        />
      )}
      {tab === 'corporate' && (
        <CarbonCorporate mode={mode} api={api} accounts={serviceAccounts} onRefresh={triggerRefresh} onStatus={setStatusMsg} />
      )}
      {tab === 'portfolio' && (
        <CarbonPortfolio mode={mode} api={api} summary={portfolioSummary} onRefresh={triggerRefresh} onStatus={setStatusMsg} />
      )}
      {tab === 'sponsor' && (
        <CarbonSponsorRewards mode={mode} api={api} programs={rewardPrograms} onRefresh={triggerRefresh} onStatus={setStatusMsg} />
      )}
      {tab === 'financing' && (
        <CarbonFinancing mode={mode} api={api} facilities={facilities} cases={financingCases} onRefresh={triggerRefresh} onStatus={setStatusMsg} />
      )}
      {tab === 'esg' && <CarbonEsg mode={mode} esgReports={esgReports} />}
      {tab === 'audit' && (
        <CarbonAudit
          mode={mode}
          api={api}
          auditEvents={auditEvents}
          reconciliation={reconciliation}
          projects={projects}
          onRefresh={triggerRefresh}
          onStatus={setStatusMsg}
          onConfirmHighRisk={setHighRiskReq}
        />
      )}

      <HighRiskConfirmModal request={highRiskReq} onClose={() => setHighRiskReq(null)} />
    </div>
  );
};
