/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router, Response } from 'express';
import { dbRepository } from '../db/repository';
import { AuthenticatedRequest, authenticateToken, authorizeRoles } from './authMiddleware';

export const apiRouter = Router();

// 1. Health & Status
apiRouter.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    system: 'TPS3R Operating System API',
    version: '2.4.0',
    timestamp: new Date().toISOString(),
    database: 'Ready (Multi-Tenant Scoped)',
  });
});

// Apply auth middleware to all subsequent endpoints
apiRouter.use(authenticateToken);

// 2. Auth Session
apiRouter.get('/auth/me', (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.user });
});

// 3. Households
apiRouter.get('/households', (req: AuthenticatedRequest, res: Response) => {
  const households = dbRepository.getHouseholds(req.user?.tenantId);
  res.json({ households });
});

apiRouter.get('/households/:id', (req: AuthenticatedRequest, res: Response) => {
  const household = dbRepository.getHouseholdById(req.params.id, req.user?.tenantId);
  if (!household) {
    res.status(404).json({ error: 'Household tidak ditemukan' });
    return;
  }
  res.json({ household });
});

// 4. Pickup Requests
apiRouter.get('/pickups', (req: AuthenticatedRequest, res: Response) => {
  const requests = dbRepository.getPickupRequests(req.user?.tenantId);
  res.json({ requests });
});

apiRouter.post(
  '/pickups',
  authorizeRoles('CITIZEN', 'BUSINESS_PARTNER', 'TPS_MANAGER', 'FIELD_COORDINATOR'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { householdId, wasteType, bagCount, estVolumeLiters, notes } = req.body;
      const request = dbRepository.createPickupRequest(
        { householdId, wasteType, bagCount, estVolumeLiters, notes },
        req.user?.tenantId,
        req.user?.name
      );
      res.status(201).json({ success: true, request });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Gagal membuat pickup request' });
    }
  }
);

apiRouter.post(
  '/pickups/:id/verify',
  authorizeRoles('COLLECTOR', 'TPS_MANAGER', 'FIELD_COORDINATOR'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { rating, contaminations, notes } = req.body;
      const result = dbRepository.verifyAndCompletePickup(
        req.params.id,
        rating,
        contaminations,
        notes,
        req.user?.name
      );
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.post(
  '/pickups/:id/fail',
  authorizeRoles('COLLECTOR', 'FIELD_COORDINATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { reason, notes } = req.body;
      const result = dbRepository.failPickup(req.params.id, reason, notes, req.user?.name);
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

// 5. Bank Sampah & Wallet
apiRouter.post(
  '/waste-bank/transactions',
  authorizeRoles('WASTE_BANK_OPERATOR', 'TPS_MANAGER', 'TREASURER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { householdId, materialId, grossWeightKg, deductionKg, notes, idempotencyKey } = req.body;
      const tx = dbRepository.recordWasteBankDeposit(
        { householdId, materialId, grossWeightKg, deductionKg, notes, idempotencyKey },
        req.user?.name
      );
      res.status(201).json({ success: true, transaction: tx });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.post(
  '/waste-bank/withdraw',
  authorizeRoles('TREASURER', 'TPS_MANAGER', 'CITIZEN'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { householdId, amountRp } = req.body;
      const success = dbRepository.withdrawBankBalance(householdId, amountRp, req.user?.name);
      if (!success) {
        res.status(400).json({ error: 'Saldo tidak mencukupi atau nominal tidak valid.' });
        return;
      }
      res.json({ success: true, message: 'Penarikan saldo berhasil.' });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

// 6. Off-taker Recycler Sales
apiRouter.post(
  '/offtakers/sales',
  authorizeRoles('TPS_MANAGER', 'TREASURER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { offtakerId, materialId, weightKg, salePricePerKg } = req.body;
      const sale = dbRepository.sellMaterialToOfftaker(
        { offtakerId, materialId, weightKg, salePricePerKg },
        req.user?.name
      );
      res.status(201).json({ success: true, sale });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

// 7. TPS Weighing Scale (Gross - Tare = Net)
apiRouter.post(
  '/tps/weighing',
  authorizeRoles('TPS_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { vehiclePlate, collectorName, routeZone, wasteType, grossKg, tareKg } = req.body;
      const record = dbRepository.recordTruckWeighing(
        { vehiclePlate, collectorName, routeZone, wasteType, grossKg, tareKg },
        req.user?.name
      );
      res.status(201).json({ success: true, record });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

// 8. Complaints
apiRouter.get('/complaints', (req: AuthenticatedRequest, res: Response) => {
  const complaints = dbRepository.getComplaints();
  res.json({ complaints });
});

apiRouter.patch(
  '/complaints/:id/resolve',
  authorizeRoles('FIELD_COORDINATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { resolutionNotes } = req.body;
      const ticket = dbRepository.resolveComplaint(req.params.id, resolutionNotes, req.user?.name);
      res.json({ success: true, ticket });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

// 9. North Star Diversion Metrics
apiRouter.get('/analytics/metrics', (req: AuthenticatedRequest, res: Response) => {
  const metrics = dbRepository.getDiversionMetrics();
  res.json({ metrics });
});
