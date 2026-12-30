export type ReadinessBand =
  | 'READY_FOR_INTERNAL_REVIEW'
  | 'NEEDS_IMPROVEMENT'
  | 'NEEDS_ASSISTANCE'
  | 'BLOCKED'
  | 'NOT_ASSESSABLE';

export interface ReadinessComponentInput {
  key:
    | 'facilityMapping'
    | 'sourceIntegrity'
    | 'monitoringCoverage'
    | 'massBalance'
    | 'evidenceQuality'
    | 'governanceGrants'
    | 'financeControls';
  label: string;
  weight: number;
  numerator: number;
  denominator: number;
}

export interface ReadinessComponentResult extends ReadinessComponentInput {
  ratio: number | null;
  weightedPoints: number | null;
}

export interface ReadinessBlocker {
  code: string;
  message: string;
  targetType: string;
  targetId: string;
}

export interface ReadinessResult {
  ruleVersion: string;
  score: number | null;
  band: ReadinessBand;
  blockers: ReadinessBlocker[];
  components: ReadinessComponentResult[];
  assessableWeight: number;
}

export const READINESS_WEIGHTS_V1 = {
  facilityMapping: 20,
  sourceIntegrity: 20,
  monitoringCoverage: 15,
  massBalance: 15,
  evidenceQuality: 15,
  governanceGrants: 10,
  financeControls: 5,
} as const;

export const READINESS_RULE_VERSION = 'readiness-v1.0';

/**
 * Computes weighted readiness score (total weight = 100).
 * - Components with denominator === 0 produce ratio: null (never fake 100%).
 * - If assessableWeight === 0, overall score is null and band is NOT_ASSESSABLE.
 * - Any critical blocker forces band = 'BLOCKED' even when numeric score is 99.
 */
export function computeReadinessScore(params: {
  components: ReadinessComponentInput[];
  blockers: ReadinessBlocker[];
  ruleVersion?: string;
}): ReadinessResult {
  const evaluated: ReadinessComponentResult[] = [];
  let assessableWeight = 0;
  let weightedSum = 0;

  for (const c of params.components) {
    if (c.denominator <= 0) {
      evaluated.push({ ...c, ratio: null, weightedPoints: null });
      continue;
    }
    const clampedNum = Math.max(0, Math.min(c.numerator, c.denominator));
    const ratio = clampedNum / c.denominator;
    const weightedPoints = ratio * c.weight;
    assessableWeight += c.weight;
    weightedSum += weightedPoints;
    evaluated.push({ ...c, ratio: Math.round(ratio * 10000) / 10000, weightedPoints: Math.round(weightedPoints * 100) / 100 });
  }

  let score: number | null = null;
  if (assessableWeight > 0) {
    score = Math.round((weightedSum / assessableWeight) * 10000) / 100;
  }

  let band: ReadinessBand;
  if (params.blockers.length > 0) {
    band = 'BLOCKED';
  } else if (score === null) {
    band = 'NOT_ASSESSABLE';
  } else if (score >= 85) {
    band = 'READY_FOR_INTERNAL_REVIEW';
  } else if (score >= 65) {
    band = 'NEEDS_IMPROVEMENT';
  } else {
    band = 'NEEDS_ASSISTANCE';
  }

  return {
    ruleVersion: params.ruleVersion ?? READINESS_RULE_VERSION,
    score,
    band,
    blockers: params.blockers,
    components: evaluated,
    assessableWeight,
  };
}
