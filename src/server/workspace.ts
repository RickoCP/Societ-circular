import type {Principal} from './authMiddleware.ts';
import type {Tps3rDatabaseRepository} from '../db/repository.ts';
import {canRead} from '../domain/readAccess.ts';
export function buildWorkspace(repo:Tps3rDatabaseRepository,u:Principal){
 const data:Record<string,unknown[]>={};
 const include=(label:string,path:string,read:()=>unknown[])=>{if(canRead(u,path))data[label]=read();};
 const own=(id:string)=>!u.householdId||u.householdId===id;
 include('Warga','/households',()=>repo.getHouseholds().filter(h=>own(h.id)));
 include('Penjemputan','/pickups',()=>repo.getPickupRequests().filter(p=>own(p.householdId)&&(u.role!=='COLLECTOR'||p.assignedCollectorId===u.collectorId)));
 include('Material','/materials',()=>repo.getMaterials());
 include('Bank sampah','/waste-bank/transactions',()=>repo.getWasteBankTransactions().filter(t=>own(t.householdId)));
 include('Iuran','/finance/subscriptions',()=>repo.getSubscriptionInvoices().filter(t=>own(t.householdId)));
 include('Pengaduan','/complaints',()=>repo.getComplaints().filter(t=>own(t.householdId)));
 include('Armada','/vehicles',()=>repo.getVehicles());
 include('Petugas','/collectors',()=>repo.getCollectors());
 include('Penimbangan','/tps/weighing',()=>repo.getWeighings());
 include('Batch','/tps/batches',()=>repo.getBatches());
 include('Residu','/tps/residue-transfer',()=>repo.getResidueTransfers());
 include('Pengepul','/offtakers',()=>repo.getOfftakers());
 include('Penjualan','/offtakers/sales',()=>repo.getMaterialSales());
 include('Kas','/finance/cashflow',()=>repo.getCashflow());
 include('Audit','/audit-logs',()=>repo.getAuditLogs());
 include('Reward','/rewards/catalog',()=>repo.getRewardCatalog());
 include('Penukaran','/rewards/redemptions',()=>repo.getRedemptions().filter(t=>own(t.householdId)));
 include('Green Point','/rewards/points',()=>repo.getPointTransactions().filter(t=>own(t.householdId)));
 include('Gudang','/inventory',()=>repo.getInventory());
 include('Rute','/routes',()=>repo.getRoutes().filter(r=>u.role!=='COLLECTOR'||r.collectorId===u.collectorId));
 return {data,metrics:canRead(u,'/analytics/metrics')?repo.getDiversionMetrics():null,generatedAt:new Date().toISOString()};
}
