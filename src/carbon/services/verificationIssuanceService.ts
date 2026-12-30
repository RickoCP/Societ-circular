import type pg from 'pg';
import { addDec, formatDecimal, parseDecimal } from '../domain/decimal.ts';

function conflictError(message: string, statusCode = 409): Error {
  const err = new Error(message) as Error & { statusCode?: number };
  err.statusCode = statusCode;
  return err;
}

/**
 * Ensures active + confirmed issuances referencing a verified review NEVER exceed
 * the verifier's positive VERIFICATION quantity (without double-counting current issuance).
 */
export async function assertIssuanceWithinVerifiedCapacity(
  client: pg.PoolClient,
  params: {
    tenantId: string;
    projectId: string;
    reportId: string;
    reviewId?: string | null;
    requestedQty: string;
    excludeIssuanceId?: string;
  }
): Promise<{ reviewId: string; verifiedQty: string; usedQty: string; remainingQty: string }> {
  const reviewQuery = params.reviewId
    ? await client.query<{
        id: string;
        report_id: string;
        review_type: string;
        decision: string;
        verified_quantity: string | null;
        project_id: string;
      }>(
        `SELECT rv.id, rv.report_id, rv.review_type, rv.decision, rv.verified_quantity::text, per.project_id
         FROM carbon_reviews rv
         JOIN carbon_mrv_reports r ON (r.tenant_id, r.id) = (rv.tenant_id, rv.report_id)
         JOIN carbon_periods per ON (per.tenant_id, per.id) = (r.tenant_id, r.period_id)
         WHERE rv.tenant_id = $1 AND rv.id = $2
         FOR UPDATE OF rv`,
        [params.tenantId, params.reviewId]
      )
    : await client.query<{
        id: string;
        report_id: string;
        review_type: string;
        decision: string;
        verified_quantity: string | null;
        project_id: string;
      }>(
        `SELECT rv.id, rv.report_id, rv.review_type, rv.decision, rv.verified_quantity::text, per.project_id
         FROM carbon_reviews rv
         JOIN carbon_mrv_reports r ON (r.tenant_id, r.id) = (rv.tenant_id, rv.report_id)
         JOIN carbon_periods per ON (per.tenant_id, per.id) = (r.tenant_id, r.period_id)
         WHERE rv.tenant_id = $1 AND rv.report_id = $2
           AND rv.review_type = 'VERIFICATION' AND rv.decision = 'VERIFIED'
         ORDER BY rv.reviewed_at DESC LIMIT 1
         FOR UPDATE OF rv`,
        [params.tenantId, params.reportId]
      );

  if (!reviewQuery.rowCount) {
    throw conflictError('Belum ada keputusan VERIFICATION positif untuk laporan ini');
  }
  const rv = reviewQuery.rows[0];
  if (rv.review_type !== 'VERIFICATION' || rv.decision !== 'VERIFIED') {
    throw conflictError('Hanya keputusan VERIFICATION berstatus VERIFIED yang dapat digunakan untuk penerbitan');
  }
  if (rv.project_id !== params.projectId || rv.report_id !== params.reportId) {
    throw conflictError('Keputusan verifikasi tidak cocok dengan proyek atau laporan pengajuan');
  }
  if (!rv.verified_quantity) {
    throw conflictError('Keputusan verifikasi belum menetapkan kuantitas terverifikasi');
  }

  const usedRes = await client.query<{ used: string }>(
    `SELECT COALESCE(SUM(eligible_quantity), 0)::text AS used
     FROM carbon_issuances
     WHERE tenant_id = $1 AND review_id = $2
       AND status IN ('REQUESTED','PENDING_REGISTRY','CONFIRMED')
       AND ($3::uuid IS NULL OR id <> $3::uuid)`,
    [params.tenantId, rv.id, params.excludeIssuanceId ?? null]
  );

  const verifiedDec = parseDecimal(rv.verified_quantity);
  const usedDec = parseDecimal(usedRes.rows[0]?.used ?? '0');
  const reqDec = parseDecimal(params.requestedQty);
  if (addDec(usedDec, reqDec) > verifiedDec) {
    const rem = verifiedDec > usedDec ? verifiedDec - usedDec : 0n;
    throw conflictError(
      `Kuantitas penerbitan (${params.requestedQty}) melebihi sisa kapasitas terverifikasi (${formatDecimal(rem)} tCO2e)`
    );
  }

  return {
    reviewId: rv.id,
    verifiedQty: formatDecimal(verifiedDec),
    usedQty: formatDecimal(usedDec),
    remainingQty: formatDecimal(verifiedDec - usedDec),
  };
}

/**
 * Checks for duplicate or overlapping official serial ranges within a registry system.
 */
export async function assertNoSerialRangeOverlap(
  client: pg.PoolClient,
  registrySystem: string,
  serialKey: string,
  rangeStart?: string | null,
  rangeEnd?: string | null
): Promise<void> {
  const dup = await client.query(
    `SELECT id FROM carbon_unit_lots WHERE registry_system = $1 AND official_serial_key = $2 LIMIT 1`,
    [registrySystem, serialKey]
  );
  if (dup.rowCount && dup.rowCount > 0) {
    throw conflictError('Nomor seri resmi sudah terdaftar secara global');
  }
  if (rangeStart && rangeEnd) {
    if (rangeStart > rangeEnd) {
      throw conflictError('Rentang nomor seri tidak valid (start > end)', 422);
    }
    const overlap = await client.query(
      `SELECT id FROM carbon_unit_lots
       WHERE registry_system = $1
         AND serial_range_start IS NOT NULL AND serial_range_end IS NOT NULL
         AND serial_range_start <= $3 AND serial_range_end >= $2
       LIMIT 1`,
      [registrySystem, rangeStart, rangeEnd]
    );
    if (overlap.rowCount && overlap.rowCount > 0) {
      throw conflictError('Rentang nomor seri resmi bertumpang-tindih dengan lot yang sudah terdaftar');
    }
  }
}
