export type CarbonCapability =
  | 'PROJECT_MANAGER'
  | 'MRV_ANALYST'
  | 'MRV_REVIEWER'
  | 'VERIFIER'
  | 'REGISTRY_OPERATOR'
  | 'MARKET_RECONCILER'
  | 'FINANCE_APPROVER'
  | 'ESG_VIEWER'
  | 'SERVICE_VIEWER'
  | 'PORTFOLIO_PUBLISHER'
  | 'PACKET_APPROVER'
  | 'SPONSOR_MANAGER';

export type CarbonProjectType =
  | 'COMPOST_AEROBIC'
  | 'MAGGOT_BSF'
  | 'BIOGAS'
  | 'RECYCLING'
  | 'TRANSPORT'
  | 'BIOCHAR';

export type CarbonProjectStatus =
  | 'DRAFT'
  | 'SCREENING'
  | 'PREPARATION'
  | 'VALIDATION_PENDING'
  | 'VALIDATED'
  | 'REGISTERED'
  | 'ACTIVE_MONITORING'
  | 'CLOSED'
  | 'HOLD'
  | 'REJECTED';

export type CarbonEligibilityDecision = 'GO' | 'HOLD' | 'NO_GO';

export type CarbonSourceKind =
  | 'WEIGHING'
  | 'BANK_DEPOSIT'
  | 'BATCH_OUTPUT'
  | 'RESIDUE'
  | 'EXTERNAL_INTAKE';

export type CarbonHistoricalClass = 'CANDIDATE' | 'NEEDS_EVIDENCE' | 'EXCLUDED' | 'FROZEN';

export type CarbonMethodStatus = 'CANDIDATE' | 'ACCEPTED' | 'DEPRECATED';
export type CarbonVersionStatus = 'DRAFT' | 'REVIEWED' | 'APPROVED' | 'DEPRECATED';

export type CarbonPeriodStatus =
  | 'OPEN'
  | 'QA_REVIEW'
  | 'FROZEN'
  | 'REPORT_SUBMITTED'
  | 'VERIFIED'
  | 'REOPEN_REQUESTED'
  | 'SUPERSEDED';

export type CarbonReportStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'CORRECTION_REQUIRED'
  | 'RESUBMITTED'
  | 'VERIFIED'
  | 'REJECTED'
  | 'SUPERSEDED';

export type CarbonIssuanceStatus =
  | 'REQUESTED'
  | 'PENDING_REGISTRY'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'DISPUTED'
  | 'REVOKED';

export type CarbonUnitLotStatus =
  | 'AVAILABLE'
  | 'RESERVED'
  | 'DEPLETED'
  | 'FROZEN'
  | 'DISPUTED'
  | 'REVOKED';

export type CarbonUnitMovementType =
  | 'ISSUE_IN'
  | 'RESERVE'
  | 'RELEASE_RESERVE'
  | 'TRANSFER_OUT_FROM_RESERVE'
  | 'TRANSFER_OUT'
  | 'RETIRE'
  | 'REVOKE'
  | 'FREEZE'
  | 'UNFREEZE';

export type CarbonListingState =
  | 'DRAFT'
  | 'REQUESTED'
  | 'LISTED'
  | 'PARTIALLY_FILLED'
  | 'FILLED'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'FAILED';

export type CarbonTradeStatus =
  | 'REPORTED'
  | 'MATCHED_EVIDENCE'
  | 'SETTLEMENT_PENDING'
  | 'SETTLED'
  | 'DISPUTED'
  | 'CANCELLED';

export type CarbonPayoutStatus =
  | 'DRAFT'
  | 'APPROVED'
  | 'PAYMENT_PENDING'
  | 'PAID'
  | 'FAILED'
  | 'REVERSED';

export type CarbonEvidenceStatus =
  | 'PENDING_UPLOAD'
  | 'QUARANTINED'
  | 'SCANNED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'SUPERSEDED'
  | 'EXPIRED';

export type CarbonCalcMode = 'SANDBOX' | 'MRV_CANDIDATE';

export type CarbonClaimType =
  | 'RETIRED_OFFSET'
  | 'REPORTING_ONLY'
  | 'AVOIDED_EMISSIONS_DISCLOSURE';

export type CarbonQaSeverity = 'CRITICAL' | 'MAJOR' | 'MINOR' | 'INFO';

export type CarbonKpiLabel =
  | 'Simulasi'
  | 'Estimasi MRV'
  | 'Terverifikasi'
  | 'Diterbitkan'
  | 'Tersedia'
  | 'Terjual'
  | 'Retired';

export interface CarbonCalcLine {
  category: 'BE' | 'PE' | 'LE' | 'DEDUCTION';
  parameterCode: string;
  expression: string;
  resolvedInputs: Record<string, string>;
  emissionValue: string;
  unit: 'tCO2e';
  sourceRef?: string;
}

export interface CarbonUnitBalance {
  originalQty: string;
  availableQty: string;
  reservedQty: string;
  transferredQty: string;
  retiredQty: string;
  revokedQty: string;
  status: CarbonUnitLotStatus;
}

export interface CarbonBenefitSplit {
  partyId: string;
  partyName: string;
  basisPoints: number;
}

export interface CarbonBenefitShareResult extends CarbonBenefitSplit {
  amountRp: string;
}

export interface CarbonQaFindingInput {
  severity: CarbonQaSeverity;
  ruleCode: string;
  sourceRef?: string;
  message: string;
}

export interface CarbonDashboardKpi {
  label: CarbonKpiLabel;
  value: string | null;
  unit: string;
  note: string;
}

export interface CarbonDashboardSummary {
  mode: 'live' | 'demo_sandbox';
  generatedAt: string;
  projectId: string | null;
  eligibleWasteKg: string | null;
  simulationEstimateTco2e: string | null;
  mrvEstimateTco2e: string | null;
  verifiedTco2e: string | null;
  issuedTco2e: string | null;
  availableTco2e: string | null;
  soldTco2e: string | null;
  retiredTco2e: string | null;
  settledCashRp: string | null;
  openCriticalFindings: number;
  pendingOutboxEvents: number;
  waitingMappingEvents?: number;
  unreconciledCount: number;
  timezone?: string;
  asOfDate?: string;
  lastSyncAt?: string | null;
  periodFlows?: Record<string, string | number | null>;
  balancesAsOf?: Record<string, string | number | null>;
  kpis: CarbonDashboardKpi[];
}
