import path from 'node:path';

export type CarbonExternalMode = 'manual' | 'authorized';

function parseBoundedInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

export function isCarbonEnabled(): boolean {
  return process.env.SOCIET_CARBON_ENABLED === 'true';
}

export function isCarbonMrvEnabled(): boolean {
  return isCarbonEnabled() && process.env.SOCIET_CARBON_MRV_ENABLED === 'true';
}

export function isCarbonRegistryEnabled(): boolean {
  return isCarbonEnabled() && process.env.SOCIET_CARBON_REGISTRY_ENABLED === 'true';
}

export function isCarbonMarketEnabled(): boolean {
  return isCarbonRegistryEnabled() && process.env.SOCIET_CARBON_MARKET_ENABLED === 'true';
}

export function isCarbonFinanceEnabled(): boolean {
  return isCarbonEnabled() && process.env.SOCIET_CARBON_FINANCE_ENABLED === 'true';
}

export function isCarbonPassportEnabled(): boolean {
  return isCarbonEnabled() && process.env.SOCIET_CARBON_PASSPORT_ENABLED === 'true';
}

export function isCarbonCorporateEnabled(): boolean {
  return isCarbonPassportEnabled() && process.env.SOCIET_CARBON_CORPORATE_ENABLED === 'true';
}

export function isCarbonReadinessEnabled(): boolean {
  return isCarbonEnabled() && process.env.SOCIET_CARBON_READINESS_ENABLED === 'true';
}

export function isCarbonPortfolioEnabled(): boolean {
  return isCarbonEnabled() && process.env.SOCIET_CARBON_PORTFOLIO_ENABLED === 'true';
}

export function isCarbonSponsorEnabled(): boolean {
  return isCarbonEnabled() && process.env.SOCIET_CARBON_SPONSOR_ENABLED === 'true';
}

export function isCarbonFinancingEnabled(): boolean {
  return isCarbonEnabled() && process.env.SOCIET_CARBON_FINANCING_ENABLED === 'true';
}

export function getAllowedCarbonTenants(): string[] | null {
  const raw = process.env.SOCIET_CARBON_ALLOWED_TENANTS?.trim();
  if (!raw) return null;
  const list = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length > 0 ? list : null;
}

export function isTenantCarbonAllowed(tenantId: string): boolean {
  const allow = getAllowedCarbonTenants();
  if (!allow) return true;
  return allow.includes(tenantId);
}

export function getRegistryMode(): CarbonExternalMode {
  return process.env.CARBON_REGISTRY_MODE === 'authorized' ? 'authorized' : 'manual';
}

export function getExchangeMode(): CarbonExternalMode {
  return process.env.CARBON_EXCHANGE_MODE === 'authorized' ? 'authorized' : 'manual';
}

export function getCarbonEvidenceDir(): string {
  const configured = process.env.CARBON_EVIDENCE_DIR;
  return configured && configured.trim()
    ? path.resolve(configured.trim())
    : path.resolve(process.cwd(), '.carbon-evidence');
}

export function getCarbonUploadMaxBytes(): number {
  return parseBoundedInt(process.env.CARBON_UPLOAD_MAX_BYTES, 10 * 1024 * 1024, 1024, 50 * 1024 * 1024);
}

export function getCarbonWorkerBatchSize(): number {
  return parseBoundedInt(process.env.CARBON_WORKER_BATCH_SIZE, 25, 1, 100);
}

export function getCarbonRetentionPolicyVersion(): string {
  const raw = process.env.CARBON_RETENTION_POLICY_VERSION?.trim();
  return raw && raw.length <= 64 ? raw : '2026-v1';
}

export function getCarbonEvidenceSigningSecret(): string {
  return process.env.CARBON_EVIDENCE_SIGNING_SECRET?.trim() || process.env.SOCIET_CARBON_SIGNING_SECRET?.trim() || '';
}

export function isPartnerConnectorEnabled(partnerCode: string): boolean {
  const key = `CARBON_PARTNER_${partnerCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_')}_MODE`;
  return process.env[key] === 'authorized';
}

export interface CarbonPublicConfig {
  enabled: boolean;
  mrvEnabled: boolean;
  registryEnabled: boolean;
  marketEnabled: boolean;
  financeEnabled: boolean;
  passportEnabled: boolean;
  corporateEnabled: boolean;
  readinessEnabled: boolean;
  portfolioEnabled: boolean;
  sponsorEnabled: boolean;
  financingEnabled: boolean;
  registryMode: CarbonExternalMode;
  exchangeMode: CarbonExternalMode;
  uploadMaxBytes: number;
  retentionPolicyVersion: string;
  timezone: string;
}

export function getCarbonConfigPublic(): CarbonPublicConfig {
  return {
    enabled: isCarbonEnabled(),
    mrvEnabled: isCarbonMrvEnabled(),
    registryEnabled: isCarbonRegistryEnabled(),
    marketEnabled: isCarbonMarketEnabled(),
    financeEnabled: isCarbonFinanceEnabled(),
    passportEnabled: isCarbonPassportEnabled(),
    corporateEnabled: isCarbonCorporateEnabled(),
    readinessEnabled: isCarbonReadinessEnabled(),
    portfolioEnabled: isCarbonPortfolioEnabled(),
    sponsorEnabled: isCarbonSponsorEnabled(),
    financingEnabled: isCarbonFinancingEnabled(),
    registryMode: getRegistryMode(),
    exchangeMode: getExchangeMode(),
    uploadMaxBytes: getCarbonUploadMaxBytes(),
    retentionPolicyVersion: getCarbonRetentionPolicyVersion(),
    timezone: 'Asia/Jakarta',
  };
}
