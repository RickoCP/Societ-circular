import type { RequestHandler } from 'express';
import {
  isCarbonCorporateEnabled,
  isCarbonFinanceEnabled,
  isCarbonFinancingEnabled,
  isCarbonMarketEnabled,
  isCarbonMrvEnabled,
  isCarbonPassportEnabled,
  isCarbonPortfolioEnabled,
  isCarbonReadinessEnabled,
  isCarbonRegistryEnabled,
  isCarbonSponsorEnabled,
} from '../config.ts';
import type { CarbonRequest } from '../db/carbonTransaction.ts';

export type CarbonFeatureKey =
  | 'MRV'
  | 'REGISTRY'
  | 'MARKET'
  | 'FINANCE'
  | 'PASSPORT'
  | 'CORPORATE'
  | 'READINESS'
  | 'PORTFOLIO'
  | 'SPONSOR'
  | 'FINANCING';

const CHECKERS: Record<CarbonFeatureKey, { enabled: () => boolean; flag: string; label: string }> = {
  MRV: { enabled: isCarbonMrvEnabled, flag: 'SOCIET_CARBON_MRV_ENABLED', label: 'MRV Carbon' },
  REGISTRY: { enabled: isCarbonRegistryEnabled, flag: 'SOCIET_CARBON_REGISTRY_ENABLED', label: 'Registry Carbon' },
  MARKET: { enabled: isCarbonMarketEnabled, flag: 'SOCIET_CARBON_MARKET_ENABLED (+ REGISTRY)', label: 'Pasar Carbon' },
  FINANCE: { enabled: isCarbonFinanceEnabled, flag: 'SOCIET_CARBON_FINANCE_ENABLED', label: 'Keuangan Carbon' },
  PASSPORT: { enabled: isCarbonPassportEnabled, flag: 'SOCIET_CARBON_PASSPORT_ENABLED', label: 'Paspor Sampah' },
  CORPORATE: { enabled: isCarbonCorporateEnabled, flag: 'SOCIET_CARBON_CORPORATE_ENABLED (+ PASSPORT)', label: 'Layanan Perusahaan' },
  READINESS: { enabled: isCarbonReadinessEnabled, flag: 'SOCIET_CARBON_READINESS_ENABLED', label: 'Skor Kesiapan Carbon' },
  PORTFOLIO: { enabled: isCarbonPortfolioEnabled, flag: 'SOCIET_CARBON_PORTFOLIO_ENABLED', label: 'Portofolio Carbon' },
  SPONSOR: { enabled: isCarbonSponsorEnabled, flag: 'SOCIET_CARBON_SPONSOR_ENABLED', label: 'Reward Sponsor' },
  FINANCING: { enabled: isCarbonFinancingEnabled, flag: 'SOCIET_CARBON_FINANCING_ENABLED', label: 'Pembiayaan Hijau' },
};

export function requireCarbonFeature(feature: CarbonFeatureKey): RequestHandler {
  const meta = CHECKERS[feature];
  return (req, res, next) => {
    if (meta.enabled()) {
      next();
      return;
    }
    const cReq = req as CarbonRequest;
    const payload = {
      code: `CARBON_${feature}_DISABLED`,
      error: `Fitur ${meta.label} belum diaktifkan (${meta.flag}=false).`,
    };
    if (cReq.carbonCommitJson) {
      void cReq.carbonCommitJson(503, payload);
    } else {
      res.status(503).json(payload);
    }
  };
}
