import React, { useCallback, useEffect, useState } from 'react';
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
import { HighRiskConfirmModal, type HighRiskConfirmRequest } from './HighRiskConfirmModal.tsx';

type CarbonTab =
  | 'overview'
  | 'projects'
  | 'operations'
  | 'mrv'
  | 'verifier'
  | 'registry'
  | 'market'
  | 'finance'
  | 'esg'
  | 'audit';

interface Props {
  mode: 'live' | 'demo';
  token?: string;
  carbonConfig?: CarbonPublicConfig;
  onUnauthorized?: () => void;
}

const TABS: Array<{ id: CarbonTab; label: string }> = [
  { id: 'overview', label: 'Ringkasan' },
  { id: 'projects', label: 'Proyek' },
  { id: 'operations', label: 'Traceability' },
  { id: 'mrv', label: 'dMRV' },
  { id: 'verifier', label: 'Verifikator' },
  { id: 'registry', label: 'Registry' },
  { id: 'market', label: 'Pasar' },
  { id: 'finance', label: 'Keuangan' },
  { id: 'esg', label: 'ESG' },
  { id: 'audit', label: 'Audit' },
];

export const CarbonWorkspace: React.FC<Props> = ({ mode, token, carbonConfig, onUnauthorized }) => {
  const api = useCarbonApi(token, onUnauthorized);
  const [tab, setTab] = useState<CarbonTab>('overview');
  const [summary, setSummary] = useState<CarbonDashboardSummary | null>(mode === 'demo' ? DEMO_CARBON_DASHBOARD : null);
  const [projects, setProjects] = useState<Array<Record<string, unknown>>>([]);
  const [facilities, setFacilities] = useState<Array<Record<string, unknown>>>([]);
  const [sources, setSources] = useState<Array<Record<string, unknown>>>([]);
  const [methodologies, setMethodologies] = useState<Array<Record<string, unknown>>>([]);
  const [units, setUnits] = useState<Array<Record<string, unknown>>>([]);
  const [esgReports, setEsgReports] = useState<Array<Record<string, unknown>>>([]);
  const [auditEvents, setAuditEvents] = useState<Array<Record<string, unknown>>>([]);
  const [reconciliation, setReconciliation] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [filterProjectId, setFilterProjectId] = useState('');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [highRiskReq, setHighRiskReq] = useState<HighRiskConfirmRequest | null>(null);

  const liveDisabled = mode === 'live' && carbonConfig && !carbonConfig.enabled;

  const loadLive = useCallback(async () => {
    if (mode !== 'live' || !token || liveDisabled) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (filterProjectId) qs.set('projectId', filterProjectId);
      if (filterFrom) qs.set('from', filterFrom);
      if (filterTo) qs.set('to', filterTo);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const dash = (await api.get(`/dashboard${query}`)) as unknown as CarbonDashboardSummary;
      setSummary(dash);
      const [projRes, facRes, srcRes, methRes, unitRes, esgRes, audRes, recRes] = await Promise.allSettled([
        api.get('/projects'),
        api.get('/facilities'),
        api.get('/sources'),
        api.get('/methodologies'),
        api.get('/units'),
        api.get('/esg/reports'),
        api.get('/audit'),
        api.get('/reconciliation'),
      ]);
      if (projRes.status === 'fulfilled') setProjects((projRes.value.projects as Array<Record<string, unknown>>) ?? []);
      if (facRes.status === 'fulfilled') setFacilities((facRes.value.facilities as Array<Record<string, unknown>>) ?? []);
      if (srcRes.status === 'fulfilled') setSources((srcRes.value.sources as Array<Record<string, unknown>>) ?? []);
      if (methRes.status === 'fulfilled') setMethodologies((methRes.value.methodologies as Array<Record<string, unknown>>) ?? []);
      if (unitRes.status === 'fulfilled') setUnits((unitRes.value.units as Array<Record<string, unknown>>) ?? []);
      if (esgRes.status === 'fulfilled') setEsgReports((esgRes.value.reports as Array<Record<string, unknown>>) ?? []);
      if (audRes.status === 'fulfilled') setAuditEvents((audRes.value.events as Array<Record<string, unknown>>) ?? []);
      if (recRes.status === 'fulfilled') setReconciliation(recRes.value);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat data SOCIET Carbon');
    } finally {
      setLoading(false);
    }
  }, [mode, token, liveDisabled, api, filterProjectId, filterFrom, filterTo]);

  useEffect(() => {
    void loadLive();
  }, [loadLive]);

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
          <p className="text-xs text-slate-600">Lapisan dMRV, traceability, integritas unit karbon, dan rekonsiliasi terpisah dari operasional TPS3R.</p>
        </div>
        {mode === 'live' && (
          <button type="button" onClick={() => void loadLive()} disabled={loading} className="bg-emerald-700 text-white rounded-lg px-3 py-2 text-xs font-semibold min-h-[44px] disabled:opacity-50">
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

      <nav aria-label="Navigasi SOCIET Carbon" className="flex gap-1 overflow-x-auto bg-white border rounded-xl p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => setTab(t.id)}
            className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold min-h-[44px] focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
              tab === t.id ? 'bg-emerald-700 text-white' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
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
          onRetry={() => void loadLive()}
        />
      )}
      {tab === 'projects' && <CarbonProjects mode={mode} api={api} projects={projects} facilities={facilities} onRefresh={() => void loadLive()} onStatus={setStatusMsg} />}
      {tab === 'operations' && <CarbonOperations mode={mode} token={token} api={api} sources={sources} onRefresh={() => void loadLive()} onStatus={setStatusMsg} />}
      {tab === 'mrv' && (
        <CarbonMrv
          mode={mode}
          api={api}
          methodologies={methodologies}
          projects={projects}
          facilities={facilities}
          onRefresh={() => void loadLive()}
          onStatus={setStatusMsg}
          onConfirmHighRisk={setHighRiskReq}
        />
      )}
      {tab === 'verifier' && (
        <VerifierWorkspace
          mode={mode}
          api={api}
          projectsCount={projects.length}
          onStatus={setStatusMsg}
          onConfirmHighRisk={setHighRiskReq}
        />
      )}
      {tab === 'registry' && (
        <CarbonRegistry
          mode={mode}
          api={api}
          units={units}
          projects={projects}
          registryMode={carbonConfig?.registryMode ?? 'manual'}
          onRefresh={() => void loadLive()}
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
          onRefresh={() => void loadLive()}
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
          onRefresh={() => void loadLive()}
          onStatus={setStatusMsg}
          onConfirmHighRisk={setHighRiskReq}
        />
      )}
      {tab === 'esg' && <CarbonEsg mode={mode} esgReports={esgReports} />}
      {tab === 'audit' && (
        <CarbonAudit
          mode={mode}
          api={api}
          auditEvents={auditEvents}
          reconciliation={reconciliation}
          projects={projects}
          onRefresh={() => void loadLive()}
          onStatus={setStatusMsg}
          onConfirmHighRisk={setHighRiskReq}
        />
      )}

      <HighRiskConfirmModal request={highRiskReq} onClose={() => setHighRiskReq(null)} />
    </div>
  );
};
