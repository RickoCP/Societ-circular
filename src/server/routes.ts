/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import type { Response } from 'express';
import { dbRepository } from '../db/repository.ts';
import { authenticateToken, authorizeRoles } from './authMiddleware.ts';
import type { AuthenticatedRequest } from './authMiddleware.ts';

export const apiRouter = Router();

// 1. Health & Status
apiRouter.get('/health', (_req, res) => {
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

// 3. Households CRUD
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

apiRouter.post(
  '/households',
  authorizeRoles('TPS_MANAGER', 'VILLAGE_ADMIN', 'FIELD_COORDINATOR'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const household = dbRepository.createHousehold(req.body, req.user?.name, req.user?.role);
      res.status(201).json({ success: true, household });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Gagal menambah warga/mitra' });
    }
  }
);

apiRouter.patch(
  '/households/:id',
  authorizeRoles('TPS_MANAGER', 'VILLAGE_ADMIN', 'FIELD_COORDINATOR', 'TREASURER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const household = dbRepository.updateHousehold(req.params.id, req.body, req.user?.name, req.user?.role);
      res.json({ success: true, household });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Gagal memperbarui data warga/mitra' });
    }
  }
);

apiRouter.delete(
  '/households/:id',
  authorizeRoles('TPS_MANAGER', 'VILLAGE_ADMIN', 'FIELD_COORDINATOR'),
  (req: AuthenticatedRequest, res: Response) => {
    const deleted = dbRepository.deleteHousehold(req.params.id, req.user?.name, req.user?.role);
    if (!deleted) {
      res.status(404).json({ error: 'Household tidak ditemukan' });
      return;
    }
    res.json({ success: true });
  }
);

// 4. Pickup Requests CRUD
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

apiRouter.patch(
  '/pickups/:id',
  authorizeRoles('CITIZEN', 'BUSINESS_PARTNER', 'TPS_MANAGER', 'FIELD_COORDINATOR'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const request = dbRepository.updatePickupRequest(req.params.id, req.body, req.user?.name, req.user?.role);
      res.json({ success: true, request });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Gagal memperbarui pickup request' });
    }
  }
);

apiRouter.delete(
  '/pickups/:id',
  authorizeRoles('CITIZEN', 'BUSINESS_PARTNER', 'TPS_MANAGER', 'FIELD_COORDINATOR'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const cancelled = dbRepository.cancelPickupRequest(req.params.id, req.user?.name, req.user?.role);
      if (!cancelled) {
        res.status(404).json({ error: 'Request penjemputan tidak ditemukan' });
        return;
      }
      res.json({ success: true });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Gagal membatalkan pickup request' });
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

// 5. Vehicles & Collectors CRUD
apiRouter.get('/vehicles', (_req: AuthenticatedRequest, res: Response) => {
  res.json({ vehicles: dbRepository.getVehicles() });
});

apiRouter.post(
  '/vehicles',
  authorizeRoles('FIELD_COORDINATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const vehicle = dbRepository.createVehicle(req.body, req.user?.name, req.user?.role);
      res.status(201).json({ success: true, vehicle });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.patch(
  '/vehicles/:id',
  authorizeRoles('FIELD_COORDINATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const vehicle = dbRepository.updateVehicle(req.params.id, req.body, req.user?.name, req.user?.role);
      res.json({ success: true, vehicle });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.delete(
  '/vehicles/:id',
  authorizeRoles('FIELD_COORDINATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    const deleted = dbRepository.deleteVehicle(req.params.id, req.user?.name, req.user?.role);
    if (!deleted) {
      res.status(404).json({ error: 'Armada tidak ditemukan' });
      return;
    }
    res.json({ success: true });
  }
);

apiRouter.get('/collectors', (_req: AuthenticatedRequest, res: Response) => {
  res.json({ collectors: dbRepository.getCollectors() });
});

apiRouter.post(
  '/collectors',
  authorizeRoles('FIELD_COORDINATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const collector = dbRepository.createCollector(req.body, req.user?.name, req.user?.role);
      res.status(201).json({ success: true, collector });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.patch(
  '/collectors/:id',
  authorizeRoles('FIELD_COORDINATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const collector = dbRepository.updateCollector(req.params.id, req.body, req.user?.name, req.user?.role);
      res.json({ success: true, collector });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.delete(
  '/collectors/:id',
  authorizeRoles('FIELD_COORDINATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    const deleted = dbRepository.deleteCollector(req.params.id, req.user?.name, req.user?.role);
    if (!deleted) {
      res.status(404).json({ error: 'Petugas tidak ditemukan' });
      return;
    }
    res.json({ success: true });
  }
);

// 6. Bank Sampah: Materials, Transactions & Wallet
apiRouter.get('/materials', (_req: AuthenticatedRequest, res: Response) => {
  res.json({ materials: dbRepository.getMaterials() });
});

apiRouter.post(
  '/materials',
  authorizeRoles('WASTE_BANK_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const material = dbRepository.createMaterial(req.body, req.user?.name, req.user?.role);
      res.status(201).json({ success: true, material });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.patch(
  '/materials/:id',
  authorizeRoles('WASTE_BANK_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const material = dbRepository.updateMaterial(req.params.id, req.body, req.user?.name, req.user?.role);
      res.json({ success: true, material });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.delete(
  '/materials/:id',
  authorizeRoles('WASTE_BANK_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    const deleted = dbRepository.deleteMaterial(req.params.id, req.user?.name, req.user?.role);
    if (!deleted) {
      res.status(404).json({ error: 'Material tidak ditemukan' });
      return;
    }
    res.json({ success: true });
  }
);

apiRouter.get('/waste-bank/transactions', (_req: AuthenticatedRequest, res: Response) => {
  res.json({ transactions: dbRepository.getWasteBankTransactions() });
});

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
  '/waste-bank/transactions/:id/void',
  authorizeRoles('TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const tx = dbRepository.voidWasteBankTransaction(req.params.id, req.user?.name, req.user?.role);
      res.json({ success: true, transaction: tx });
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

// 7. Off-taker Partners & Recycler Sales
apiRouter.get('/offtakers', (_req: AuthenticatedRequest, res: Response) => {
  res.json({ offtakers: dbRepository.getOfftakers() });
});

apiRouter.post(
  '/offtakers',
  authorizeRoles('WASTE_BANK_OPERATOR', 'TPS_MANAGER', 'TREASURER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const offtaker = dbRepository.createOfftaker(req.body, req.user?.name, req.user?.role);
      res.status(201).json({ success: true, offtaker });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.patch(
  '/offtakers/:id',
  authorizeRoles('WASTE_BANK_OPERATOR', 'TPS_MANAGER', 'TREASURER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const offtaker = dbRepository.updateOfftaker(req.params.id, req.body, req.user?.name, req.user?.role);
      res.json({ success: true, offtaker });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.delete(
  '/offtakers/:id',
  authorizeRoles('WASTE_BANK_OPERATOR', 'TPS_MANAGER', 'TREASURER'),
  (req: AuthenticatedRequest, res: Response) => {
    const deleted = dbRepository.deleteOfftaker(req.params.id, req.user?.name, req.user?.role);
    if (!deleted) {
      res.status(404).json({ error: 'Offtaker tidak ditemukan' });
      return;
    }
    res.json({ success: true });
  }
);

apiRouter.get('/offtakers/sales', (_req: AuthenticatedRequest, res: Response) => {
  res.json({ sales: dbRepository.getMaterialSales() });
});

apiRouter.post(
  '/offtakers/sales',
  authorizeRoles('TPS_MANAGER', 'TREASURER', 'WASTE_BANK_OPERATOR'),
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

// 8. TPS Weighing Scale, Processing Batches & Residue Transfers
apiRouter.get('/tps/weighing', (_req: AuthenticatedRequest, res: Response) => {
  res.json({ weighings: dbRepository.getWeighings() });
});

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

apiRouter.patch(
  '/tps/weighing/:id',
  authorizeRoles('TPS_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const record = dbRepository.updateTruckWeighing(req.params.id, req.body, req.user?.name);
      res.json({ success: true, record });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.delete(
  '/tps/weighing/:id',
  authorizeRoles('TPS_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    const deleted = dbRepository.deleteTruckWeighing(req.params.id, req.user?.name);
    if (!deleted) {
      res.status(404).json({ error: 'Catatan timbangan tidak ditemukan' });
      return;
    }
    res.json({ success: true });
  }
);

apiRouter.get('/tps/batches', (_req: AuthenticatedRequest, res: Response) => {
  res.json({ batches: dbRepository.getBatches() });
});

apiRouter.post(
  '/tps/batches',
  authorizeRoles('TPS_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const batch = dbRepository.startProcessingBatch(req.body, req.user?.name);
      res.status(201).json({ success: true, batch });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.patch(
  '/tps/batches/:id',
  authorizeRoles('TPS_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const batch = dbRepository.updateProcessingBatch(req.params.id, req.body, req.user?.name);
      res.json({ success: true, batch });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.post(
  '/tps/batches/:id/harvest',
  authorizeRoles('TPS_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { outputKg, residueKg } = req.body;
      const batch = dbRepository.harvestProcessingBatch(req.params.id, outputKg, residueKg, req.user?.name);
      res.json({ success: true, batch });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.delete(
  '/tps/batches/:id',
  authorizeRoles('TPS_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    const deleted = dbRepository.deleteProcessingBatch(req.params.id, req.user?.name);
    if (!deleted) {
      res.status(404).json({ error: 'Batch tidak ditemukan' });
      return;
    }
    res.json({ success: true });
  }
);

apiRouter.get('/tps/residue-transfer', (_req: AuthenticatedRequest, res: Response) => {
  res.json({ transfers: dbRepository.getResidueTransfers() });
});

apiRouter.post(
  '/tps/residue-transfer',
  authorizeRoles('TPS_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const transfer = dbRepository.transferResidueToTpa(req.body, req.user?.name);
      res.status(201).json({ success: true, transfer });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

// 9. Finance: Cashflow & Subscriptions
apiRouter.get('/finance/cashflow', (_req: AuthenticatedRequest, res: Response) => {
  res.json({ cashflow: dbRepository.getCashflow() });
});

apiRouter.post(
  '/finance/cashflow',
  authorizeRoles('TREASURER', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const entry = dbRepository.addCashflowEntry(req.body, req.user?.name, req.user?.role);
      res.status(201).json({ success: true, entry });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.patch(
  '/finance/cashflow/:id',
  authorizeRoles('TREASURER', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const entry = dbRepository.updateCashflowEntry(req.params.id, req.body, req.user?.name, req.user?.role);
      res.json({ success: true, entry });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.delete(
  '/finance/cashflow/:id',
  authorizeRoles('TREASURER', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    const deleted = dbRepository.deleteCashflowEntry(req.params.id, req.user?.name, req.user?.role);
    if (!deleted) {
      res.status(404).json({ error: 'Data kas tidak ditemukan' });
      return;
    }
    res.json({ success: true });
  }
);

apiRouter.get('/finance/subscriptions', (_req: AuthenticatedRequest, res: Response) => {
  res.json({ invoices: dbRepository.getSubscriptionInvoices() });
});

apiRouter.post(
  '/finance/subscriptions',
  authorizeRoles('TREASURER', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { householdId, period } = req.body;
      const result = dbRepository.recordSubscriptionPayment(householdId, period, req.user?.name, req.user?.role);
      res.status(201).json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

// 10. Complaints
apiRouter.get('/complaints', (_req: AuthenticatedRequest, res: Response) => {
  const complaints = dbRepository.getComplaints();
  res.json({ complaints });
});

apiRouter.post(
  '/complaints',
  authorizeRoles('CITIZEN', 'BUSINESS_PARTNER', 'FIELD_COORDINATOR', 'TPS_MANAGER', 'VILLAGE_ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const ticket = dbRepository.createComplaint(req.body, req.user?.name);
      res.status(201).json({ success: true, ticket });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.patch(
  '/complaints/:id',
  authorizeRoles('FIELD_COORDINATOR', 'TPS_MANAGER', 'VILLAGE_ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { status, assignedStaff, resolutionNotes } = req.body;
      const ticket = status
        ? dbRepository.updateComplaintStatus(req.params.id, status, assignedStaff, resolutionNotes, req.user?.name, req.user?.role)
        : dbRepository.assignComplaint(req.params.id, assignedStaff, req.user?.name, req.user?.role);
      res.json({ success: true, ticket });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

apiRouter.patch(
  '/complaints/:id/resolve',
  authorizeRoles('FIELD_COORDINATOR', 'TPS_MANAGER', 'VILLAGE_ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { resolutionNotes, assignedStaff } = req.body;
      const ticket = dbRepository.resolveComplaint(req.params.id, resolutionNotes, req.user?.name, assignedStaff);
      res.json({ success: true, ticket });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

// 11. Audit Logs & North Star Diversion Metrics
apiRouter.get('/audit-logs', (_req: AuthenticatedRequest, res: Response) => {
  res.json({ auditLogs: dbRepository.getAuditLogs() });
});

apiRouter.get('/analytics/metrics', (_req: AuthenticatedRequest, res: Response) => {
  const metrics = dbRepository.getDiversionMetrics();
  res.json({ metrics });
});
