import type {
  CarbonIssuanceStatus,
  CarbonListingState,
  CarbonPayoutStatus,
  CarbonPeriodStatus,
  CarbonProjectStatus,
  CarbonReportStatus,
  CarbonTradeStatus,
} from '../types.ts';

function checkTransition<T extends string>(
  table: Record<T, readonly T[]>,
  from: T,
  to: T,
  aggregateName: string
): void {
  const allowed = table[from] ?? [];
  if (!allowed.includes(to)) {
    throw new Error(`Transisi status ${aggregateName} tidak diizinkan: ${from} -> ${to}`);
  }
}

export const PROJECT_TRANSITIONS: Record<CarbonProjectStatus, readonly CarbonProjectStatus[]> = {
  DRAFT: ['SCREENING', 'HOLD', 'REJECTED'],
  SCREENING: ['PREPARATION', 'HOLD', 'REJECTED'],
  PREPARATION: ['VALIDATION_PENDING', 'HOLD', 'REJECTED'],
  VALIDATION_PENDING: ['VALIDATED', 'PREPARATION', 'HOLD', 'REJECTED'],
  VALIDATED: ['REGISTERED', 'HOLD', 'REJECTED'],
  REGISTERED: ['ACTIVE_MONITORING', 'HOLD', 'CLOSED'],
  ACTIVE_MONITORING: ['HOLD', 'CLOSED'],
  HOLD: ['SCREENING', 'PREPARATION', 'ACTIVE_MONITORING', 'REJECTED', 'CLOSED'],
  REJECTED: [],
  CLOSED: [],
};

export const PERIOD_TRANSITIONS: Record<CarbonPeriodStatus, readonly CarbonPeriodStatus[]> = {
  OPEN: ['QA_REVIEW'],
  QA_REVIEW: ['OPEN', 'FROZEN'],
  FROZEN: ['REPORT_SUBMITTED', 'REOPEN_REQUESTED', 'SUPERSEDED'],
  REPORT_SUBMITTED: ['VERIFIED', 'REOPEN_REQUESTED', 'SUPERSEDED'],
  VERIFIED: ['REOPEN_REQUESTED', 'SUPERSEDED'],
  REOPEN_REQUESTED: ['OPEN', 'SUPERSEDED'],
  SUPERSEDED: [],
};

export const REPORT_TRANSITIONS: Record<CarbonReportStatus, readonly CarbonReportStatus[]> = {
  DRAFT: ['SUBMITTED', 'SUPERSEDED'],
  SUBMITTED: ['UNDER_REVIEW', 'SUPERSEDED'],
  UNDER_REVIEW: ['CORRECTION_REQUIRED', 'VERIFIED', 'REJECTED'],
  CORRECTION_REQUIRED: ['RESUBMITTED', 'SUPERSEDED'],
  RESUBMITTED: ['UNDER_REVIEW', 'SUPERSEDED'],
  VERIFIED: ['SUPERSEDED'],
  REJECTED: ['SUPERSEDED'],
  SUPERSEDED: [],
};

export const ISSUANCE_TRANSITIONS: Record<CarbonIssuanceStatus, readonly CarbonIssuanceStatus[]> = {
  REQUESTED: ['PENDING_REGISTRY', 'REJECTED'],
  PENDING_REGISTRY: ['CONFIRMED', 'REJECTED', 'DISPUTED'],
  CONFIRMED: ['DISPUTED', 'REVOKED'],
  DISPUTED: ['CONFIRMED', 'REVOKED'],
  REJECTED: [],
  REVOKED: [],
};

export const LISTING_TRANSITIONS: Record<CarbonListingState, readonly CarbonListingState[]> = {
  DRAFT: ['REQUESTED', 'CANCELLED'],
  REQUESTED: ['LISTED', 'FAILED', 'CANCELLED'],
  LISTED: ['PARTIALLY_FILLED', 'FILLED', 'EXPIRED', 'CANCELLED'],
  PARTIALLY_FILLED: ['FILLED', 'EXPIRED', 'CANCELLED'],
  FILLED: [],
  EXPIRED: [],
  CANCELLED: [],
  FAILED: [],
};

export const TRADE_TRANSITIONS: Record<CarbonTradeStatus, readonly CarbonTradeStatus[]> = {
  REPORTED: ['MATCHED_EVIDENCE', 'DISPUTED', 'CANCELLED'],
  MATCHED_EVIDENCE: ['SETTLEMENT_PENDING', 'DISPUTED', 'CANCELLED'],
  SETTLEMENT_PENDING: ['SETTLED', 'DISPUTED', 'CANCELLED'],
  SETTLED: ['DISPUTED'],
  DISPUTED: ['MATCHED_EVIDENCE', 'CANCELLED'],
  CANCELLED: [],
};

export const PAYOUT_TRANSITIONS: Record<CarbonPayoutStatus, readonly CarbonPayoutStatus[]> = {
  DRAFT: ['APPROVED', 'FAILED'],
  APPROVED: ['PAYMENT_PENDING', 'PAID', 'FAILED'],
  PAYMENT_PENDING: ['PAID', 'FAILED'],
  PAID: ['REVERSED'],
  FAILED: ['DRAFT'],
  REVERSED: [],
};

export function assertProjectTransition(from: CarbonProjectStatus, to: CarbonProjectStatus): void {
  checkTransition(PROJECT_TRANSITIONS, from, to, 'Project');
}

export function assertPeriodTransition(from: CarbonPeriodStatus, to: CarbonPeriodStatus): void {
  checkTransition(PERIOD_TRANSITIONS, from, to, 'Period');
}

export function assertReportTransition(from: CarbonReportStatus, to: CarbonReportStatus): void {
  checkTransition(REPORT_TRANSITIONS, from, to, 'MRVReport');
}

export function assertIssuanceTransition(from: CarbonIssuanceStatus, to: CarbonIssuanceStatus): void {
  checkTransition(ISSUANCE_TRANSITIONS, from, to, 'Issuance');
}

export function assertListingTransition(from: CarbonListingState, to: CarbonListingState): void {
  checkTransition(LISTING_TRANSITIONS, from, to, 'Listing');
}

export function assertTradeTransition(from: CarbonTradeStatus, to: CarbonTradeStatus): void {
  checkTransition(TRADE_TRANSITIONS, from, to, 'Trade');
}

export function assertPayoutTransition(from: CarbonPayoutStatus, to: CarbonPayoutStatus): void {
  checkTransition(PAYOUT_TRANSITIONS, from, to, 'Payout');
}

export function assertExpectedVersion(current: number, expected: number, label = 'Resource'): void {
  if (!Number.isInteger(expected) || current !== expected) {
    const err = new Error(`Konflik versi ${label}: saat ini ${current}, diminta ${expected}`);
    (err as Error & { statusCode?: number }).statusCode = 409;
    throw err;
  }
}

export function assertMakerChecker(makerId: string, checkerId: string, actionLabel: string): void {
  if (!makerId || !checkerId || makerId === checkerId) {
    const err = new Error(`Maker-checker diperlukan untuk ${actionLabel}: pemeriksa tidak boleh sama dengan pengaju`);
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }
}
