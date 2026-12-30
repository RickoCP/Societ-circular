import { Router } from 'express';
import { tryReplayCarbonIdempotency } from '../db/carbonTransaction.ts';
import { appendCarbonAudit } from '../db/carbonRepository.ts';
import { assertExpectedVersion } from '../domain/projectState.ts';
import { assertCarbonAccess } from './carbonAuth.ts';
import { requireCarbonFeature } from './carbonFeatureGuard.ts';
import { carbonHandler } from './carbonHandler.ts';
import {
  assertBodySchema,
  isNonNegInt,
  isRequiredText,
  isText,
  isUuid,
  oneOf,
  parsePaginationLimit,
} from './carbonPolicy.ts';
import { runProjectReadiness } from '../services/readinessService.ts';

export const carbonReadinessRouter = Router({ caseSensitive: true, strict: true });
const readinessGuard = requireCarbonFeature('READINESS');

carbonReadinessRouter.get(
  '/projects/:id/readiness',
  readinessGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    if (!isUuid(req.params.id)) {
      await req.carbonCommitJson!(400, { error: 'ID proyek tidak valid' });
      return;
    }
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'VERIFIER'], {
      projectId: req.params.id,
    });
    const runRes = await client.query(
      `SELECT id, project_id AS "projectId", facility_id AS "facilityId", period_id AS "periodId",
              rule_version AS "ruleVersion", score::text, band, blockers, components, reason,
              computed_by AS "computedBy", created_at AS "createdAt"
       FROM carbon_readiness_runs
       WHERE tenant_id = $1 AND project_id = $2
       ORDER BY created_at DESC LIMIT 1`,
      [user.tenantId, req.params.id]
    );
    const tasksRes = await client.query(
      `SELECT id, project_id AS "projectId", facility_id AS "facilityId", target_type AS "targetType",
              target_id AS "targetId", rule_code AS "ruleCode", title, description, severity, status,
              owner_id AS "ownerId", due_date AS "dueDate", version, created_at AS "createdAt", updated_at AS "updatedAt"
       FROM carbon_tasks
       WHERE tenant_id = $1 AND project_id = $2 AND status IN ('OPEN','IN_PROGRESS')
       ORDER BY CASE severity WHEN 'CRITICAL' THEN 1 WHEN 'MAJOR' THEN 2 WHEN 'MINOR' THEN 3 ELSE 4 END, created_at DESC
       LIMIT 100`,
      [user.tenantId, req.params.id]
    );
    await req.carbonCommitJson!(200, {
      latestRun: runRes.rows[0] ?? null,
      openTasks: tasksRes.rows,
    });
  })
);

carbonReadinessRouter.post(
  '/projects/:id/readiness-runs',
  readinessGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body ?? {},
      { facilityId: isUuid, periodId: isUuid, reason: isText },
      []
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER'], {
      projectId: req.params.id,
    });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const out = await runProjectReadiness(client, {
      tenantId: user.tenantId,
      projectId: req.params.id,
      facilityId: body.facilityId as string | undefined,
      periodId: body.periodId as string | undefined,
      reason: body.reason as string | undefined,
      actorId: user.id,
    });
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      projectId: req.params.id,
      actorId: user.id,
      actorRole: user.role,
      action: 'READINESS_RUN_COMPUTED',
      entityType: 'ReadinessRun',
      entityId: out.runId,
      afterObj: { score: out.result.score, band: out.result.band, tasksCreated: out.tasksCreated },
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(201, {
      id: out.runId,
      ...out.result,
      tasksCreated: out.tasksCreated,
    });
  })
);

carbonReadinessRouter.get(
  '/tasks',
  readinessGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const caps = ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'REGISTRY_OPERATOR', 'MARKET_RECONCILER', 'FINANCE_APPROVER'] as const;
    await assertCarbonAccess(client, user, [...caps], { allowScopedList: true });
    const limit = parsePaginationLimit(req.query.limit, 50);
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : null;
    const projectFilter = typeof req.query.projectId === 'string' && isUuid(req.query.projectId) ? req.query.projectId : null;

    const params: unknown[] = [user.tenantId];
    const wheres = ['tenant_id = $1'];
    if (statusFilter && ['OPEN', 'IN_PROGRESS', 'DONE', 'DISMISSED'].includes(statusFilter)) {
      params.push(statusFilter);
      wheres.push(`status = $${params.length}`);
    }
    if (projectFilter) {
      params.push(projectFilter);
      wheres.push(`project_id = $${params.length}`);
    }
    params.push(limit);
    const tasksRes = await client.query(
      `SELECT id, project_id AS "projectId", facility_id AS "facilityId", target_type AS "targetType",
              target_id AS "targetId", rule_code AS "ruleCode", title, description, severity, status,
              owner_id AS "ownerId", due_date AS "dueDate", version, resolved_by AS "resolvedBy",
              resolution_notes AS "resolutionNotes", created_at AS "createdAt", updated_at AS "updatedAt"
       FROM carbon_tasks
       WHERE ${wheres.join(' AND ')}
       ORDER BY CASE severity WHEN 'CRITICAL' THEN 1 WHEN 'MAJOR' THEN 2 WHEN 'MINOR' THEN 3 ELSE 4 END, created_at DESC
       LIMIT $${params.length}`,
      params
    );
    await req.carbonCommitJson!(200, { tasks: tasksRes.rows });
  })
);

carbonReadinessRouter.post(
  '/tasks/:id/transition',
  readinessGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        status: oneOf('OPEN', 'IN_PROGRESS', 'DONE', 'DISMISSED'),
        expectedVersion: isNonNegInt,
        resolutionNotes: isRequiredText,
        ownerId: isText,
      },
      ['status', 'expectedVersion']
    );
    const tRes = await client.query<{ id: string; project_id: string | null; status: string; version: number }>(
      `SELECT id, project_id, status, version FROM carbon_tasks WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!tRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Tugas tidak ditemukan' });
      return;
    }
    const task = tRes.rows[0];
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER'], {
      projectId: task.project_id ?? undefined,
    });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertExpectedVersion(task.version, Number(body.expectedVersion), 'Task');
    const resolvedBy = body.status === 'DONE' || body.status === 'DISMISSED' ? user.id : null;
    await client.query(
      `UPDATE carbon_tasks
       SET status = $3, owner_id = COALESCE($4, owner_id), resolved_by = COALESCE($5, resolved_by),
           resolution_notes = COALESCE($6, resolution_notes), version = version + 1, updated_at = now()
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, task.id, body.status, body.ownerId ?? null, resolvedBy, body.resolutionNotes ?? null]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      projectId: task.project_id ?? undefined,
      actorId: user.id,
      actorRole: user.role,
      action: 'TASK_TRANSITIONED',
      entityType: 'Task',
      entityId: task.id,
      afterObj: { from: task.status, to: body.status },
      reason: body.resolutionNotes as string | undefined,
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: task.id, status: body.status, version: task.version + 1 });
  })
);
