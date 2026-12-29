import type { CarbonDashboardSummary } from '../types.ts';

/**
 * Fictional TEST-ONLY Carbon Sandbox fixture matching Section 19 of the specification.
 * NEVER imported into operational/live API paths or real registry ledgers.
 */
export const DEMO_CARBON_WATERMARK =
  'MODE DEMO / SIMULASI (TEST-ONLY) — BUKAN DATA RESMI, BUKAN KREDIT KARBON, DAN TIDAK TERHUBUNG KE SRUK/IDXCARBON';

export const DEMO_CARBON_DASHBOARD: CarbonDashboardSummary = {
  mode: 'demo_sandbox',
  generatedAt: '2026-12-29T00:00:00Z',
  projectId: 'proj_demo_compost_001',
  eligibleWasteKg: '600.000',
  simulationEstimateTco2e: '28.750',
  mrvEstimateTco2e: null,
  verifiedTco2e: null,
  issuedTco2e: '10.000',
  availableTco2e: '7.000',
  soldTco2e: '2.000',
  retiredTco2e: '1.000',
  settledCashRp: '450000',
  openCriticalFindings: 2,
  pendingOutboxEvents: 0,
  unreconciledCount: 1,
  kpis: [
    { label: 'Simulasi', value: '28.750', unit: 'tCO2e', note: 'Toy fixture BE 40 - PE 9.25 - LE 2 (TEST-ONLY)' },
    { label: 'Estimasi MRV', value: null, unit: 'tCO2e', note: 'Belum tersedia pada sandbox' },
    { label: 'Terverifikasi', value: null, unit: 'tCO2e', note: 'Menunggu verifikator independen resmi' },
    { label: 'Diterbitkan', value: '10.000', unit: 'tCO2e', note: 'Namespace sintetis TEST-ONLY' },
    { label: 'Tersedia', value: '7.000', unit: 'tCO2e', note: 'Saldo lot simulasi (tidak dijumlahkan dengan status lain)' },
    { label: 'Terjual', value: '2.000', unit: 'tCO2e', note: 'Transfer settlement simulasi' },
    { label: 'Retired', value: '1.000', unit: 'tCO2e', note: 'Terminal simulasi TEST-ONLY' },
  ],
};

export const DEMO_CARBON_SITES = [
  { id: 'site_demo_a', siteCode: 'DEMO-KRW-01', name: 'Site A — Komposter Aerobik (Simulasi)', role: 'COMPOST_AEROBIC', calibration: 'EXPIRED', legacyMapping: 'MAPPED_DEMO' },
  { id: 'site_demo_b', siteCode: 'DEMO-KRW-02', name: 'Site B — Kandidat BSF (Gate P3)', role: 'MAGGOT_BSF', calibration: 'VALID', legacyMapping: 'NEEDS_EVIDENCE' },
  { id: 'site_demo_c', siteCode: 'DEMO-KRW-03', name: 'Site C — Bank Sampah + Recycler', role: 'RECYCLING', calibration: 'VALID', legacyMapping: 'NEEDS_EVIDENCE' },
];

export const DEMO_CARBON_MASS_FLOW = {
  incomingLoadKg: 1000,
  compostAllocatedKg: 600,
  wipAllocatedKg: 400,
  compostOutputKg: 240,
  compostResidueKg: 100,
  unclassifiedProcessGapKg: 260,
  note: 'Selisih proses 260 kg ditandai UNCLASSIFIED_PROCESS_GAP — tidak otomatis dianggap emisi terhindari.',
};

export const DEMO_CARBON_CALC_EXAMPLE = {
  mode: 'SANDBOX',
  be: '40.000',
  pe: '9.250',
  le: '2.000',
  net: '28.750',
  negativeCase: { be: '5.000', pe: '6.000', le: '1.000', net: '-2.000', candidateCredit: '0.000' },
};

export const DEMO_CARBON_SETTLEMENT_SIM = {
  grossRp: '500000',
  feeRp: '50000',
  taxRp: '0',
  distributableRp: '450000',
  shares: [
    { partyName: 'TPS3R Berkah (Simulasi)', basisPoints: 5500, amountRp: '247500' },
    { partyName: 'Insentif Komunitas (Terpisah dari Poin)', basisPoints: 2000, amountRp: '90000' },
    { partyName: 'Platform SOCIET (Simulasi)', basisPoints: 1500, amountRp: '67500' },
    { partyName: 'Dana Lingkungan (Simulasi)', basisPoints: 1000, amountRp: '45000' },
  ],
};

export const DEMO_CARBON_UNITS = [
  {
    id: 'unit_demo_001',
    registrySystem: 'TEST-ONLY',
    officialSerialKey: 'TEST-ONLY-ID-2026-0001..0010',
    vintage: 2026,
    originalQty: '10.000',
    availableQty: '7.000',
    reservedQty: '0.000',
    transferredQty: '2.000',
    retiredQty: '1.000',
    revokedQty: '0.000',
    status: 'AVAILABLE',
  },
];

export const DEMO_CARBON_FINDINGS = [
  { id: 'f1', severity: 'CRITICAL', ruleCode: 'MISSING_FACTOR', message: 'Faktor emisi resmi untuk metode pilot belum disetujui ahli/regulator.' },
  { id: 'f2', severity: 'CRITICAL', ruleCode: 'EXPIRED_CALIBRATION', message: 'Sertifikat kalibrasi timbangan Site A kedaluwarsa (TEST-ONLY).' },
  { id: 'f3', severity: 'MAJOR', ruleCode: 'UNCLASSIFIED_PROCESS_GAP', message: 'Selisih massa 260 kg pada batch kompos menunggu klasifikasi.' },
];

export const DEMO_CARBON_ESG_REPORTS = [
  {
    id: 'esg_demo_001',
    claimType: 'RETIRED_OFFSET',
    beneficiary: 'Korporasi Mitra Demo (TEST-ONLY)',
    scopeDescription: 'Simulasi retirement 1.000 tCO2e — tanpa data PII rumah tangga.',
    periodStart: '2026-01-01',
    periodEnd: '2026-12-31',
    claimCopy: 'CONTOH SAJA — Tidak dapat digunakan untuk pelaporan resmi ESG atau klaim net-zero.',
    status: 'DEMO_ONLY',
  },
  {
    id: 'esg_demo_002',
    claimType: 'REPORTING_ONLY',
    beneficiary: 'Pelaporan Internal Desa Demo',
    scopeDescription: 'Ringkasan pengalihan sampah organik terukur (bukan kredit offset).',
    periodStart: '2026-01-01',
    periodEnd: '2026-12-31',
    claimCopy: 'Pelaporan dampak operasional internal saja; tidak dijual sebagai kredit.',
    status: 'DEMO_ONLY',
  },
];
