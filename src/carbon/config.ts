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
  return isCarbonEnabled() && process.env.SOCIET_CARBON_MARKET_ENABLED === 'true';
}

export function isCarbonFinanceEnabled(): boolean {
  return isCarbonEnabled() && process.env.SOCIET_CARBON_FINANCE_ENABLED === 'true';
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

export interface CarbonPublicConfig {
  enabled: boolean;
  mrvEnabled: boolean;
  registryEnabled: boolean;
  marketEnabled: boolean;
  financeEnabled: boolean;
  registryMode: CarbonExternalMode;
  exchangeMode: CarbonExternalMode;
  uploadMaxBytes: number;
  retentionPolicyVersion: string;
}

export function getCarbonConfigPublic(): CarbonPublicConfig {
  return {
    enabled: isCarbonEnabled(),
    mrvEnabled: isCarbonMrvEnabled(),
    registryEnabled: isCarbonRegistryEnabled(),
    marketEnabled: isCarbonMarketEnabled(),
    financeEnabled: isCarbonFinanceEnabled(),
    registryMode: getRegistryMode(),
    exchangeMode: getExchangeMode(),
    uploadMaxBytes: getCarbonUploadMaxBytes(),
    retentionPolicyVersion: getCarbonRetentionPolicyVersion(),
  };
}
