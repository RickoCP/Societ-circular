import type pg from 'pg';
import type { Principal } from '../../server/authMiddleware.ts';
import type { CarbonCapability } from '../types.ts';

export interface ActiveCarbonGrant {
  id: string;
  projectId: string | null;
  facilityId: string | null;
  capability: CarbonCapability;
  organizationRef: string | null;
}

export async function loadActiveGrants(
  client: pg.PoolClient,
  tenantId: string,
  actorId: string
): Promise<ActiveCarbonGrant[]> {
  const res = await client.query<{
    id: string;
    project_id: string | null;
    facility_id: string | null;
    capability: CarbonCapability;
    organization_ref: string | null;
  }>(
    `SELECT id, project_id, facility_id, capability, organization_ref
     FROM carbon_project_grants
     WHERE tenant_id = $1
       AND actor_id = $2
       AND revoked_at IS NULL
       AND (expires_at IS NULL OR expires_at > now())`,
    [tenantId, actorId]
  );
  return res.rows.map((r) => ({
    id: r.id,
    projectId: r.project_id,
    facilityId: r.facility_id,
    capability: r.capability,
    organizationRef: r.organization_ref,
  }));
}

/**
 * Capability-based authorization strictly scoped to user.tenantId.
 * - Never grants cross-tenant access even for SUPER_ADMIN.
 * - Never grants operational role substitution for independent VERIFIER.
 * - Citizens/Business Partners never receive implicit Carbon buyer/operator access.
 */
export function hasCarbonCapability(
  user: Principal,
  grants: ActiveCarbonGrant[],
  required: CarbonCapability[],
  scope?: { projectId?: string | null; facilityId?: string | null; allowScopedList?: boolean }
): boolean {
  // Check explicit non-expired, non-revoked project/facility grants
  const grantMatch = grants.some((g) => {
    if (!required.includes(g.capability)) return false;
    if (g.projectId && scope?.projectId && g.projectId !== scope.projectId) return false;
    if (g.projectId && !scope?.projectId && !scope?.allowScopedList) return false;
    if (g.facilityId && scope?.facilityId && g.facilityId !== scope.facilityId) return false;
    if (g.facilityId && !scope?.facilityId && !scope?.allowScopedList) return false;
    return true;
  });
  if (grantMatch) return true;

  // VERIFIER MUST ALWAYS have an explicit independent grant — operational roles never substitute
  if (required.length === 1 && required[0] === 'VERIFIER') {
    return false;
  }

  // Tenant-scoped bootstrap capabilities for core operational managers
  if (user.role === 'TPS_MANAGER' || user.role === 'SUPER_ADMIN') {
    const managerAllowed: CarbonCapability[] = [
      'PROJECT_MANAGER',
      'MRV_ANALYST',
      'MRV_REVIEWER',
      'REGISTRY_OPERATOR',
      'MARKET_RECONCILER',
      'FINANCE_APPROVER',
      'PORTFOLIO_PUBLISHER',
      'PACKET_APPROVER',
      'SPONSOR_MANAGER',
    ];
    return required.some((r) => managerAllowed.includes(r));
  }
  if (user.role === 'TREASURER') {
    return required.some((r) => ['FINANCE_APPROVER', 'MARKET_RECONCILER'].includes(r));
  }
  if (user.role === 'WASTE_BANK_OPERATOR') {
    return required.some((r) => ['SPONSOR_MANAGER'].includes(r));
  }
  if (user.role === 'TPS_OPERATOR') {
    return false; // Requires explicit site grant for writes
  }
  return false;
}

export async function assertCarbonAccess(
  client: pg.PoolClient,
  user: Principal,
  required: CarbonCapability[],
  scope?: { projectId?: string | null; facilityId?: string | null; allowScopedList?: boolean }
): Promise<ActiveCarbonGrant[]> {
  const grants = await loadActiveGrants(client, user.tenantId, user.id);
  if (!hasCarbonCapability(user, grants, required, scope)) {
    const err = new Error('Akses Carbon ditolak: kapabilitas atau cakupan proyek tidak mencukupi');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }
  return grants;
}

export function resolveScopedFacilityIds(
  user: Principal,
  grants: ActiveCarbonGrant[],
  allowedCapabilities?: CarbonCapability[]
): string[] | null {
  const matching = allowedCapabilities
    ? grants.filter((g) => allowedCapabilities.includes(g.capability))
    : grants;

  if (matching.some((g) => g.facilityId === null)) {
    return null;
  }

  const bootstrapTenantWide = ['TPS_MANAGER', 'SUPER_ADMIN', 'TREASURER'].includes(user.role);
  const onlyVerifierRequired =
    allowedCapabilities !== undefined &&
    allowedCapabilities.length === 1 &&
    allowedCapabilities[0] === 'VERIFIER';

  if (bootstrapTenantWide && !onlyVerifierRequired) {
    return null;
  }

  return Array.from(new Set(matching.map((g) => g.facilityId).filter((id): id is string => Boolean(id))));
}

export function assertIndependentVerifier(params: {
  verifierActorId: string;
  verifierOrgRef: string;
  projectProponentRef: string;
  reportSubmitterId: string;
  reportPreparerId: string;
}): void {
  if (params.verifierActorId === params.reportSubmitterId || params.verifierActorId === params.reportPreparerId) {
    const err = new Error('Verifikator tidak boleh sama dengan penyusun atau pengirim laporan');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }
  if (!params.verifierOrgRef || params.verifierOrgRef.trim().toLowerCase() === params.projectProponentRef.trim().toLowerCase()) {
    const err = new Error('Organisasi verifikator harus independen dari pemilik/proponent proyek');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }
}

export function isBuyerOnlyActor(user: Principal, grants: ActiveCarbonGrant[]): boolean {
  if (['TPS_MANAGER', 'SUPER_ADMIN', 'TREASURER', 'VILLAGE_ADMIN'].includes(user.role)) return false;
  return grants.length > 0 && grants.every((g) => g.capability === 'ESG_VIEWER');
}

/**
 * Returns null when the actor has tenant-wide visibility (within user.tenantId only),
 * or an explicit array of allowed project UUIDs for strictly project-scoped grants
 * (e.g., independent VERIFIER or ESG_VIEWER). Returns [] if no access.
 */
export function resolveScopedProjectIds(
  user: Principal,
  grants: ActiveCarbonGrant[],
  allowedCapabilities?: CarbonCapability[]
): string[] | null {
  const matching = allowedCapabilities
    ? grants.filter((g) => allowedCapabilities.includes(g.capability))
    : grants;

  if (matching.some((g) => g.projectId === null)) {
    return null;
  }

  const bootstrapTenantWide = ['TPS_MANAGER', 'SUPER_ADMIN', 'TREASURER'].includes(user.role);
  const onlyVerifierRequired =
    allowedCapabilities !== undefined &&
    allowedCapabilities.length === 1 &&
    allowedCapabilities[0] === 'VERIFIER';

  if (bootstrapTenantWide && !onlyVerifierRequired) {
    return null;
  }

  return Array.from(new Set(matching.map((g) => g.projectId).filter((id): id is string => Boolean(id))));
}
