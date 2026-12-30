import {projectMaterialCatalog} from '../domain/operationalProjection.ts';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import type { Response } from 'express';
import { accountRouter } from './accountRoutes.ts';
import { tenantRepository } from './persistence.ts';
import { validateMutation } from './requestPolicy.ts';
import {pushRouter} from './push.ts';
import {planRoad} from './roadRouter.ts';
import {buildWorkspace} from './workspace.ts';
import { authenticateToken, authorizeRoles, login, logout } from './authMiddleware.ts';
import type { AuthenticatedRequest } from './authMiddleware.ts';
import { carbonRouter } from '../carbon/server/carbonRoutes.ts';

export const apiRouter = Router({caseSensitive:true,strict:true});

// 1. Health & Status
apiRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    system: 'TPS3R Operating System API',
    version: '2.4.0',
    timestamp: new Date().toISOString(),
    database: 'See /api/health for connectivity',
  });
});

// Apply auth middleware to all subsequent endpoints
apiRouter.post('/auth/login', login);
apiRouter.use(authenticateToken);
apiRouter.post('/auth/logout', logout);
apiRouter.get('/auth/me', (req: AuthenticatedRequest, res: Response) => res.json({ user: req.user }));
apiRouter.use('/accounts',accountRouter);
apiRouter.use('/push',pushRouter);
apiRouter.use('/carbon', carbonRouter);
apiRouter.use(tenantRepository);
apiRouter.use(validateMutation);
apiRouter.get('/workspace',(req:AuthenticatedRequest,res:Response)=>res.json(buildWorkspace(req.repository!,req.user!)));
apiRouter.get('/fleet/positions',authorizeRoles('COLLECTOR','TPS_MANAGER','FIELD_COORDINATOR'),(req:AuthenticatedRequest,res:Response)=>res.json({positions:req.repository!.getFleetPositions(req.user!.role==='COLLECTOR'?req.user!.collectorId:undefined)}));
apiRouter.post('/fleet/position',authorizeRoles('COLLECTOR'),(req:AuthenticatedRequest,res:Response)=>{try{const u=req.user!;if(u.role!=='COLLECTOR'||!u.collectorId)throw new Error('Petugas diperlukan');const {routeId,...position}=req.body;res.status(201).json({position:req.repository!.reportFleetPosition(routeId,position,u.collectorId,u.id)});}catch(e){res.status(409).json({error:e instanceof Error?e.message:'GPS ditolak'});}});
apiRouter.post('/fleet/stop',authorizeRoles('COLLECTOR'),(req:AuthenticatedRequest,res:Response)=>{const u=req.user!;if(u.role!=='COLLECTOR'||!u.collectorId){res.status(403).json({error:'Petugas diperlukan'});return;}req.repository!.stopFleetPosition(u.collectorId,u.id);res.json({ok:true});});
apiRouter.post('/routes/:id/road-plan',authorizeRoles('TPS_MANAGER','FIELD_COORDINATOR'),async(req:AuthenticatedRequest,res:Response)=>{
 try{const input=req.repository!.getRoadPlanningInput(req.params.id);const plan=await planRoad(input.origin,input.stops);res.json({route:req.repository!.applyRoadPlan(req.params.id,plan,req.user!.name,req.user!.role)});}catch(e){res.status(409).json({error:e instanceof Error?e.message:'Rute jalan tidak tersedia'});}
});




// 3. Households CRUD
apiRouter.get('/households', (req: AuthenticatedRequest, res: Response) => {
  const households = req.repository!.getHouseholds(req.user?.tenantId);
  res.json({ households: req.user?.householdId ? households.filter(h => h.id === req.user!.householdId) : households });
});

apiRouter.get('/households/:id', (req: AuthenticatedRequest, res: Response) => {
  const household = req.repository!.getHouseholdById(req.params.id, req.user?.tenantId);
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
      const household = req.repository!.createHousehold(req.body, req.user?.name, req.user?.role);
      res.status(201).json({ success: true, household });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.patch(
  '/households/:id',
  authorizeRoles('TPS_MANAGER', 'VILLAGE_ADMIN', 'FIELD_COORDINATOR', 'TREASURER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const household = req.repository!.updateHousehold(req.params.id, req.body, req.user?.name, req.user?.role);
      res.json({ success: true, household });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.delete(
  '/households/:id',
  authorizeRoles('TPS_MANAGER', 'VILLAGE_ADMIN', 'FIELD_COORDINATOR'),
  (req: AuthenticatedRequest, res: Response) => {
    const deleted = req.repository!.deleteHousehold(req.params.id, req.user?.name, req.user?.role);
    if (!deleted) {
      res.status(404).json({ error: 'Household tidak ditemukan' });
      return;
    }
    res.json({ success: true });
  }
);

// 4. Pickup Requests CRUD
apiRouter.get('/pickups', (req: AuthenticatedRequest, res: Response) => {
  const requests = req.repository!.getPickupRequests(req.user?.tenantId);
  res.json({ requests: requests.filter(p => (!req.user?.householdId || p.householdId === req.user.householdId) && (req.user?.role !== 'COLLECTOR' || p.assignedCollectorId === req.user.collectorId)) });
});

apiRouter.post(
  '/pickups',
  authorizeRoles('CITIZEN', 'BUSINESS_PARTNER', 'TPS_MANAGER', 'FIELD_COORDINATOR'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { householdId, wasteType, bagCount, estVolumeLiters, notes } = req.body;
      const request = req.repository!.createPickupRequest(
        { householdId, wasteType, bagCount, estVolumeLiters, notes },
        req.user?.tenantId,
        req.user?.name
      );
      res.status(201).json({ success: true, request });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.patch(
  '/pickups/:id',
  authorizeRoles('CITIZEN', 'BUSINESS_PARTNER', 'TPS_MANAGER', 'FIELD_COORDINATOR'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const request = req.repository!.updatePickupRequest(req.params.id, req.body, req.user?.name, req.user?.role);
      res.json({ success: true, request });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.delete(
  '/pickups/:id',
  authorizeRoles('CITIZEN', 'BUSINESS_PARTNER', 'TPS_MANAGER', 'FIELD_COORDINATOR'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const cancelled = req.repository!.cancelPickupRequest(req.params.id, req.user?.name, req.user?.role);
      if (!cancelled) {
        res.status(404).json({ error: 'Request penjemputan tidak ditemukan' });
        return;
      }
      res.json({ success: true });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.post(
  '/pickups/:id/verify',
  authorizeRoles('COLLECTOR', 'TPS_MANAGER', 'FIELD_COORDINATOR'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { rating, contaminations, notes } = req.body;
      if(req.user?.role==='COLLECTOR'&&!req.repository!.getPickupRequests().some(p=>p.id===req.params.id&&p.status==='ARRIVED')){res.status(409).json({error:'Petugas harus tiba sebelum verifikasi'});return;}
      const result = req.repository!.verifyAndCompletePickup(
        req.params.id,
        rating,
        contaminations,
        notes,
        req.user?.name
      );
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.post(
  '/pickups/:id/fail',
  authorizeRoles('COLLECTOR', 'FIELD_COORDINATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { reason, notes } = req.body;
      const result = req.repository!.failPickup(req.params.id, reason, notes, req.user?.name);
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

// 5. Vehicles & Collectors CRUD
apiRouter.get('/vehicles', (req: AuthenticatedRequest, res: Response) => {
  res.json({ vehicles: req.repository!.getVehicles() });
});

apiRouter.post(
  '/vehicles',
  authorizeRoles('FIELD_COORDINATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const vehicle = req.repository!.createVehicle(req.body, req.user?.name, req.user?.role);
      res.status(201).json({ success: true, vehicle });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.patch(
  '/vehicles/:id',
  authorizeRoles('FIELD_COORDINATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const vehicle = req.repository!.updateVehicle(req.params.id, req.body, req.user?.name, req.user?.role);
      res.json({ success: true, vehicle });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.delete(
  '/vehicles/:id',
  authorizeRoles('FIELD_COORDINATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    const deleted = req.repository!.deleteVehicle(req.params.id, req.user?.name, req.user?.role);
    if (!deleted) {
      res.status(404).json({ error: 'Armada tidak ditemukan' });
      return;
    }
    res.json({ success: true });
  }
);

apiRouter.get('/collectors', (req: AuthenticatedRequest, res: Response) => {
  res.json({ collectors: req.repository!.getCollectors() });
});

apiRouter.post(
  '/collectors',
  authorizeRoles('FIELD_COORDINATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const collector = req.repository!.createCollector(req.body, req.user?.name, req.user?.role);
      res.status(201).json({ success: true, collector });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.patch(
  '/collectors/:id',
  authorizeRoles('FIELD_COORDINATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const collector = req.repository!.updateCollector(req.params.id, req.body, req.user?.name, req.user?.role);
      res.json({ success: true, collector });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.delete(
  '/collectors/:id',
  authorizeRoles('FIELD_COORDINATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    const deleted = req.repository!.deleteCollector(req.params.id, req.user?.name, req.user?.role);
    if (!deleted) {
      res.status(404).json({ error: 'Petugas tidak ditemukan' });
      return;
    }
    res.json({ success: true });
  }
);

// 6. Bank Sampah: Materials, Transactions & Wallet
apiRouter.get('/materials', (req: AuthenticatedRequest, res: Response) => {
  res.json({ materials: projectMaterialCatalog(req.repository!.getMaterials(),req.user!.role) });
});

apiRouter.post(
  '/materials',
  authorizeRoles('WASTE_BANK_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const material = req.repository!.createMaterial(req.body, req.user?.name, req.user?.role);
      res.status(201).json({ success: true, material });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.patch(
  '/materials/:id',
  authorizeRoles('WASTE_BANK_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const material = req.repository!.updateMaterial(req.params.id, req.body, req.user?.name, req.user?.role);
      res.json({ success: true, material });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.delete(
  '/materials/:id',
  authorizeRoles('WASTE_BANK_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    const deleted = req.repository!.deleteMaterial(req.params.id, req.user?.name, req.user?.role);
    if (!deleted) {
      res.status(404).json({ error: 'Material tidak ditemukan' });
      return;
    }
    res.json({ success: true });
  }
);

apiRouter.get('/waste-bank/transactions', (req: AuthenticatedRequest, res: Response) => {
  res.json({ transactions: req.repository!.getWasteBankTransactions().filter(t => !req.user?.householdId || t.householdId === req.user.householdId) });
});

apiRouter.post(
  '/waste-bank/transactions',
  authorizeRoles('WASTE_BANK_OPERATOR', 'TPS_MANAGER', 'TREASURER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { householdId, materialId, grossWeightKg, deductionKg, notes } = req.body;
      const key = req.get('Idempotency-Key');
      const idempotencyKey=key?req.user!.id+':'+key:undefined;
      const tx = req.repository!.recordWasteBankDeposit(
        { householdId, materialId, grossWeightKg, deductionKg, notes, idempotencyKey },
        req.user?.name
      );
      res.status(201).json({ success: true, transaction: tx });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.post(
  '/waste-bank/transactions/:id/void',
  authorizeRoles('TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const tx = req.repository!.voidWasteBankTransaction(req.params.id, req.user?.name, req.user?.role);
      res.json({ success: true, transaction: tx });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.post(
  '/waste-bank/withdraw',
  authorizeRoles('TREASURER', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { householdId, amountRp } = req.body;
      const success = req.repository!.withdrawBankBalance(householdId, amountRp, req.user?.name);
      if (!success) {
        res.status(400).json({ error: 'Saldo tidak mencukupi atau nominal tidak valid.' });
        return;
      }
      res.json({ success: true, message: 'Penarikan saldo berhasil.' });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

// 7. Off-taker Partners & Recycler Sales
apiRouter.get('/offtakers', (req: AuthenticatedRequest, res: Response) => {
  res.json({ offtakers: req.repository!.getOfftakers() });
});

apiRouter.post(
  '/offtakers',
  authorizeRoles('WASTE_BANK_OPERATOR', 'TPS_MANAGER', 'TREASURER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const offtaker = req.repository!.createOfftaker(req.body, req.user?.name, req.user?.role);
      res.status(201).json({ success: true, offtaker });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.patch(
  '/offtakers/:id',
  authorizeRoles('WASTE_BANK_OPERATOR', 'TPS_MANAGER', 'TREASURER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const offtaker = req.repository!.updateOfftaker(req.params.id, req.body, req.user?.name, req.user?.role);
      res.json({ success: true, offtaker });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.delete(
  '/offtakers/:id',
  authorizeRoles('WASTE_BANK_OPERATOR', 'TPS_MANAGER', 'TREASURER'),
  (req: AuthenticatedRequest, res: Response) => {
    const deleted = req.repository!.deleteOfftaker(req.params.id, req.user?.name, req.user?.role);
    if (!deleted) {
      res.status(404).json({ error: 'Offtaker tidak ditemukan' });
      return;
    }
    res.json({ success: true });
  }
);

apiRouter.get('/offtakers/sales', (req: AuthenticatedRequest, res: Response) => {
  res.json({ sales: req.repository!.getMaterialSales() });
});

apiRouter.post(
  '/offtakers/sales',
  authorizeRoles('TPS_MANAGER', 'TREASURER', 'WASTE_BANK_OPERATOR'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { offtakerId, materialId, weightKg, salePricePerKg, paymentMode, paymentReference } = req.body;
      const sale = req.repository!.sellMaterialToOfftaker(
        { offtakerId, materialId, weightKg, salePricePerKg, paymentMode, paymentReference },
        req.user?.name
      );
      res.status(201).json({ success: true, sale });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.post('/offtakers/sales/:id/settle',authorizeRoles('TREASURER','TPS_MANAGER'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.json({sale:req.repository!.settleMaterialSale(req.params.id,req.body.reference,req.user!.name,req.user!.role)});}catch{res.status(409).json({error:'Piutang tidak tersedia atau sudah lunas'});}
});

// 8. TPS Weighing Scale, Processing Batches & Residue Transfers
apiRouter.get('/tps/weighing', (req: AuthenticatedRequest, res: Response) => {
  res.json({ weighings: req.repository!.getWeighings() });
});

apiRouter.post(
  '/tps/weighing',
  authorizeRoles('TPS_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { vehiclePlate, collectorName, routeZone, wasteType, grossKg, tareKg, routeId, facilityId, externalTicketRef } = req.body;
      const record = req.repository!.recordTruckWeighing(
        { vehiclePlate, collectorName, routeZone, wasteType, grossKg, tareKg, routeId, facilityId, externalTicketRef },
        req.user?.name
      );
      res.status(201).json({ success: true, record });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.patch(
  '/tps/weighing/:id',
  authorizeRoles('TPS_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const record = req.repository!.updateTruckWeighing(req.params.id, req.body, req.user?.name);
      res.json({ success: true, record });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.delete(
  '/tps/weighing/:id',
  authorizeRoles('TPS_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    const deleted = req.repository!.deleteTruckWeighing(req.params.id, req.user?.name);
    if (!deleted) {
      res.status(404).json({ error: 'Catatan timbangan tidak ditemukan' });
      return;
    }
    res.json({ success: true });
  }
);

apiRouter.get('/tps/batches', (req: AuthenticatedRequest, res: Response) => {
  res.json({ batches: req.repository!.getBatches() });
});

apiRouter.post(
  '/tps/batches',
  authorizeRoles('TPS_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const batch = req.repository!.startProcessingBatch(req.body, req.user?.name);
      res.status(201).json({ success: true, batch });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.patch(
  '/tps/batches/:id',
  authorizeRoles('TPS_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const batch = req.repository!.updateProcessingBatch(req.params.id, req.body, req.user?.name);
      res.json({ success: true, batch });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.post(
  '/tps/batches/:id/harvest',
  authorizeRoles('TPS_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { outputKg, residueKg } = req.body;
      const batch = req.repository!.harvestProcessingBatch(req.params.id, outputKg, residueKg, req.user?.name);
      res.json({ success: true, batch });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.delete(
  '/tps/batches/:id',
  authorizeRoles('TPS_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    const deleted = req.repository!.deleteProcessingBatch(req.params.id, req.user?.name);
    if (!deleted) {
      res.status(404).json({ error: 'Batch tidak ditemukan' });
      return;
    }
    res.json({ success: true });
  }
);

apiRouter.get('/tps/residue-stock', (req:AuthenticatedRequest,res:Response)=>{try{res.json(req.repository!.getResidueStock());}catch{res.status(409).json({error:'Stok residu lama perlu rekonsiliasi'});}});
apiRouter.get('/tps/residue-transfer', (req: AuthenticatedRequest, res: Response) => {
  res.json({ transfers: req.repository!.getResidueTransfers() });
});

apiRouter.post(
  '/tps/residue-transfer',
  authorizeRoles('TPS_OPERATOR', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const transfer = req.repository!.transferResidueToTpa(req.body, req.user?.name);
      res.status(201).json({ success: true, transfer });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

// 9. Finance: Cashflow & Subscriptions
apiRouter.get('/finance/cashflow', (req: AuthenticatedRequest, res: Response) => {
  res.json({ cashflow: req.repository!.getCashflow() });
});

apiRouter.post(
  '/finance/cashflow',
  authorizeRoles('TREASURER', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const entry = req.repository!.addCashflowEntry(req.body, req.user?.name, req.user?.role);
      res.status(201).json({ success: true, entry });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.patch(
  '/finance/cashflow/:id',
  authorizeRoles('TREASURER', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const entry = req.repository!.updateCashflowEntry(req.params.id, req.body, req.user?.name, req.user?.role);
      res.json({ success: true, entry });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.delete(
  '/finance/cashflow/:id',
  authorizeRoles('TREASURER', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    const deleted = req.repository!.deleteCashflowEntry(req.params.id, req.user?.name, req.user?.role);
    if (!deleted) {
      res.status(404).json({ error: 'Data kas tidak ditemukan' });
      return;
    }
    res.json({ success: true });
  }
);

apiRouter.get('/finance/subscriptions', (req: AuthenticatedRequest, res: Response) => {
  res.json({ invoices: req.repository!.getSubscriptionInvoices().filter(t => !req.user?.householdId || t.householdId === req.user.householdId) });
});

apiRouter.post(
  '/finance/subscriptions',
  authorizeRoles('TREASURER', 'TPS_MANAGER'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { householdId, period } = req.body;
      const result = req.repository!.recordSubscriptionPayment(householdId, period, req.user?.name, req.user?.role);
      res.status(201).json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

// 10. Complaints
apiRouter.get('/complaints', (req: AuthenticatedRequest, res: Response) => {
  const complaints = req.repository!.getComplaints();
  res.json({ complaints: complaints.filter(t => !req.user?.householdId || t.householdId === req.user.householdId) });
});

apiRouter.post(
  '/complaints',
  authorizeRoles('CITIZEN', 'BUSINESS_PARTNER', 'FIELD_COORDINATOR', 'TPS_MANAGER', 'VILLAGE_ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const ticket = req.repository!.createComplaint(req.body, req.user?.name);
      res.status(201).json({ success: true, ticket });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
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
        ? req.repository!.updateComplaintStatus(req.params.id, status, assignedStaff, resolutionNotes, req.user?.name, req.user?.role)
        : req.repository!.assignComplaint(req.params.id, assignedStaff, req.user?.name, req.user?.role);
      res.json({ success: true, ticket });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

apiRouter.patch(
  '/complaints/:id/resolve',
  authorizeRoles('FIELD_COORDINATOR', 'TPS_MANAGER', 'VILLAGE_ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { resolutionNotes, assignedStaff } = req.body;
      const ticket = req.repository!.resolveComplaint(req.params.id, resolutionNotes, req.user?.name, assignedStaff);
      res.json({ success: true, ticket });
    } catch (err: any) {
      res.status(400).json({ error: 'Permintaan tidak valid atau melanggar aturan bisnis' });
    }
  }
);

// 11. Audit Logs & North Star Diversion Metrics
apiRouter.get('/audit-logs', (req: AuthenticatedRequest, res: Response) => {
  res.json({ auditLogs: req.repository!.getAuditLogs() });
});

apiRouter.get('/analytics/metrics', (req: AuthenticatedRequest, res: Response) => {
  const metrics = req.repository!.getDiversionMetrics();
  res.json({ metrics });
});


apiRouter.post('/routes',authorizeRoles('TPS_MANAGER','FIELD_COORDINATOR'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.status(201).json({route:req.repository!.createRoute(req.body,req.user!.name,req.user!.role)});}catch{res.status(409).json({error:'Rute, jenis sampah, petugas atau armada tidak valid'});}
});
apiRouter.post('/finance/subscriptions/generate',authorizeRoles('TPS_MANAGER','TREASURER'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.json(req.repository!.generateInvoices(req.body.period,req.user!.name,req.user!.role));}catch{res.status(400).json({error:'Periode tagihan tidak valid'});}
});
apiRouter.get('/routes',(req:AuthenticatedRequest,res:Response)=>res.json({routes:req.repository!.getRoutes().filter(x=>req.user!.role!=='COLLECTOR'||x.collectorId===req.user!.collectorId)}));
apiRouter.get('/inventory',(req:AuthenticatedRequest,res:Response)=>res.json({inventory:req.repository!.getInventory()}));
apiRouter.get('/rewards/catalog',(req:AuthenticatedRequest,res:Response)=>res.json({catalog:req.repository!.getRewardCatalog()}));
apiRouter.get('/rewards/points',(req:AuthenticatedRequest,res:Response)=>res.json({points:req.repository!.getPointTransactions().filter(x=>!req.user!.householdId||x.householdId===req.user!.householdId)}));
apiRouter.get('/rewards/redemptions',(req:AuthenticatedRequest,res:Response)=>res.json({redemptions:req.repository!.getRedemptions().filter(x=>!req.user!.householdId||x.householdId===req.user!.householdId)}));
apiRouter.post('/pickups/:id/assign',authorizeRoles('TPS_MANAGER','FIELD_COORDINATOR'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.json({request:req.repository!.assignPickup(req.params.id,req.body.collectorId,req.body.vehicleId,req.user!.name,req.user!.role)});}
 catch{res.status(409).json({error:'Penugasan tidak valid atau armada tidak tersedia'});}
});
apiRouter.post('/pickups/:id/transition',authorizeRoles('COLLECTOR','TPS_MANAGER','FIELD_COORDINATOR','TPS_OPERATOR'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.json({request:req.repository!.transitionPickup(req.params.id,req.body.status,req.user!.name,req.user!.role)});}
 catch{res.status(409).json({error:'Transisi pickup tidak valid'});}
});
apiRouter.post('/rewards/catalog',authorizeRoles('TPS_MANAGER','WASTE_BANK_OPERATOR'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.status(201).json({reward:req.repository!.createReward(req.body,req.user!.name,req.user!.role)});}catch{res.status(400).json({error:'Reward tidak valid'});}
});
apiRouter.get('/rewards/opening-reviews',authorizeRoles('TPS_MANAGER','WASTE_BANK_OPERATOR','TREASURER'),(req:AuthenticatedRequest,res:Response)=>res.json({reviews:req.repository!.getRewardOpeningReviews(),candidates:req.repository!.getRewardOpeningCandidates()}));
apiRouter.post('/rewards/opening-reviews',authorizeRoles('TPS_MANAGER','WASTE_BANK_OPERATOR'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.status(201).json({review:req.repository!.proposeRewardOpening(req.body,req.user!.id,req.user!.name,req.user!.role)});}catch{res.status(409).json({error:'Stok awal tidak sesuai selisih ledger atau pengajuan sudah ada'});}
});
apiRouter.post('/rewards/opening-reviews/:id/decide',authorizeRoles('TPS_MANAGER'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.json({review:req.repository!.decideRewardOpening(req.params.id,req.body.decision,req.body.reason,req.user!.id,req.user!.name,req.user!.role)});}catch{res.status(409).json({error:'Pengajuan perlu pemeriksa berbeda atau selisih telah berubah'});}
});
apiRouter.get('/rewards/stock-movements',authorizeRoles('TPS_MANAGER','WASTE_BANK_OPERATOR','TREASURER'),(req:AuthenticatedRequest,res:Response)=>res.json({movements:req.repository!.getRewardMovements()}));
apiRouter.post('/rewards/catalog/:id/restock',authorizeRoles('TPS_MANAGER','WASTE_BANK_OPERATOR'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.status(201).json({movement:req.repository!.restockReward(req.params.id,req.body.quantity,req.body.reason,req.user!.name,req.user!.role)});}catch{res.status(400).json({error:'Penambahan stok reward tidak valid'});}
});
apiRouter.post('/rewards/redemptions/:id/cancel',authorizeRoles('TPS_MANAGER'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.json({redemption:req.repository!.cancelRedemption(req.params.id,req.body.reason,req.user!.name,req.user!.role)});}catch{res.status(409).json({error:'Penukaran tidak dapat dibatalkan'});}
});
apiRouter.post('/finance/cashflow/:id/reverse',authorizeRoles('TPS_MANAGER'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.status(201).json({entry:req.repository!.reverseCashflowEntry(req.params.id,req.body.reason,req.user!.name,req.user!.role)});}catch{res.status(409).json({error:'Mutasi otomatis, mutasi pembalik atau transaksi yang sudah dikoreksi tidak dapat dibalik'});}
});
apiRouter.post('/rewards/redemptions',authorizeRoles('CITIZEN','BUSINESS_PARTNER','TPS_MANAGER','WASTE_BANK_OPERATOR'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.status(201).json({redemption:req.repository!.redeemReward(req.body.householdId,req.body.rewardId,req.user!.name,req.user!.role)});}catch{res.status(409).json({error:'Poin atau stok reward tidak cukup'});}
});
apiRouter.post('/rewards/redemptions/:id/transition',authorizeRoles('TPS_MANAGER','WASTE_BANK_OPERATOR'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.json({redemption:req.repository!.transitionRedemption(req.params.id,req.body.status,req.user!.name,req.user!.role)});}catch{res.status(409).json({error:'Status reward tidak valid'});}
});

apiRouter.get('/pickups/:id/evidence',(req:AuthenticatedRequest,res:Response)=>res.json({evidence:req.repository!.getPickupEvidence(req.params.id)}));
apiRouter.post('/pickups/:id/evidence',authorizeRoles('COLLECTOR','TPS_MANAGER','FIELD_COORDINATOR'),(req:AuthenticatedRequest,res:Response)=>{
 try{const e=req.repository!.recordPickupEvidence(req.params.id,req.body,req.user!.id,req.user!.name,req.user!.role);const {photoJpeg,...metadata}=e;res.status(201).json({evidence:metadata,hasPhoto:!!photoJpeg});}catch{res.status(400).json({error:'Bukti tidak valid, terlalu besar atau batas bukti tercapai'});}
});
apiRouter.post('/pickups/:id/schedule',authorizeRoles('TPS_MANAGER','FIELD_COORDINATOR'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.json({request:req.repository!.schedulePickup(req.params.id,req.body.date,req.user!.name,req.user!.role)});}catch{res.status(409).json({error:'Jadwal tidak valid atau pickup tidak tersedia'});}
});
apiRouter.get('/price-changes',(req:AuthenticatedRequest,res:Response)=>res.json({changes:req.repository!.getPriceChanges()}));
apiRouter.post('/price-changes',authorizeRoles('TPS_MANAGER','WASTE_BANK_OPERATOR'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.status(201).json({change:req.repository!.proposePrice(req.body,req.user!.id,req.user!.name,req.user!.role)});}catch{res.status(409).json({error:'Pengajuan harga tidak valid atau masih aktif'});}
});
apiRouter.post('/price-changes/:id/decide',authorizeRoles('TPS_MANAGER'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.json({change:req.repository!.decidePrice(req.params.id,req.body.decision,req.body.reason,req.user!.id,req.user!.name,req.user!.role)});}catch{res.status(409).json({error:'Butuh peninjau lain dan pengajuan aktif'});}
});
apiRouter.get('/maintenance',(req:AuthenticatedRequest,res:Response)=>res.json({records:req.repository!.getMaintenanceRecords()}));
apiRouter.post('/maintenance',authorizeRoles('TPS_MANAGER','FIELD_COORDINATOR'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.status(201).json({record:req.repository!.createMaintenance(req.body,req.user!.name,req.user!.role)});}catch{res.status(400).json({error:'Data maintenance tidak valid'});}
});
apiRouter.post('/maintenance/:id/transition',authorizeRoles('TPS_MANAGER','FIELD_COORDINATOR'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.json({record:req.repository!.transitionMaintenance(req.params.id,req.body.status,req.body.notes,req.user!.name,req.user!.role)});}catch{res.status(409).json({error:'Status atau armada tidak tersedia'});}
});
apiRouter.get('/safety-checks',(req:AuthenticatedRequest,res:Response)=>res.json({checks:req.repository!.getSafetyChecks()}));
apiRouter.post('/safety-checks',authorizeRoles('TPS_MANAGER','FIELD_COORDINATOR'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.status(201).json({check:req.repository!.recordSafetyCheck(req.body,req.user!.name,req.user!.role)});}catch{res.status(400).json({error:'Checklist tidak valid'});}
});
apiRouter.post('/operations/routine',authorizeRoles('TPS_MANAGER'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.json(req.repository!.runServiceRoutine(req.body.weeklyDay,req.user!.name,req.user!.role));}catch{res.status(400).json({error:'Rutinitas gagal; periksa hari layanan dan data tenant'});}
});
apiRouter.get('/analytics/mass-balance',authorizeRoles('TPS_MANAGER','TPS_OPERATOR','VILLAGE_ADMIN'),(req:AuthenticatedRequest,res:Response)=>res.json(req.repository!.getMassBalance()));
apiRouter.get('/finance/opening-reviews',authorizeRoles('TREASURER','TPS_MANAGER'),(req:AuthenticatedRequest,res:Response)=>res.json({reviews:req.repository!.getOpeningReviews()}));
apiRouter.post('/finance/opening-reviews',authorizeRoles('TREASURER','TPS_MANAGER'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.status(201).json({review:req.repository!.proposeOpening(req.body,req.user!.id,req.user!.name,req.user!.role)});}catch{res.status(409).json({error:'Saldo awal tidak sesuai selisih ledger atau pengajuan sudah ada'});}
});
apiRouter.post('/finance/opening-reviews/:id/decide',authorizeRoles('TPS_MANAGER'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.json({review:req.repository!.decideOpening(req.params.id,req.body.decision,req.body.reason,req.user!.id,req.user!.name,req.user!.role)});}catch{res.status(409).json({error:'Pengajuan perlu pemeriksa berbeda atau selisih telah berubah'});}
});
apiRouter.get('/finance/historical-reviews',authorizeRoles('TPS_MANAGER','TREASURER'),(req:AuthenticatedRequest,res:Response)=>res.json({reviews:req.repository!.getHistoricalReviews()}));
apiRouter.post('/finance/historical-reviews',authorizeRoles('TPS_MANAGER','TREASURER'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.status(201).json(req.repository!.proposeHistoricalReview(req.body,req.user!.id,req.user!.name,req.user!.role));}catch(e){res.status(409).json({error:e instanceof Error?e.message:'Rekonsiliasi tidak valid'});}
});
apiRouter.post('/finance/historical-reviews/:id/decide',authorizeRoles('TPS_MANAGER'),(req:AuthenticatedRequest,res:Response)=>{
 try{res.json({review:req.repository!.decideHistoricalReview(req.params.id,req.body.decision,req.body.reason,req.user!.id,req.user!.name,req.user!.role)});}catch(e){res.status(409).json({error:e instanceof Error?e.message:'Keputusan tidak valid'});}
});
apiRouter.get('/finance/reconciliation',authorizeRoles('TPS_MANAGER','TREASURER'),(req:AuthenticatedRequest,res:Response)=>res.json({reconciliation:req.repository!.reconcileLedgers()}));

apiRouter.use((_req, res) => { res.status(404).json({error:'Endpoint tidak ditemukan'}); });
