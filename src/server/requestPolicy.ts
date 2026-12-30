import type { Response, NextFunction } from 'express';
import { isDemoMode, type AuthenticatedRequest } from './authMiddleware.ts';

import {canRead} from '../domain/readAccess.ts';
const citizen=['CITIZEN','BUSINESS_PARTNER'];
export function enforceScope(req:AuthenticatedRequest,res:Response,next:NextFunction) {
 const u=req.user!,repo=req.repository!,path=req.path,role=u.role;
 const deny=()=>res.status(403).json({error:'Akses ditolak'});
 const read=req.method==='GET'||req.method==='HEAD';
 if(citizen.includes(role)&&(!u.householdId||!repo.getHouseholdById(u.householdId)?.active)){deny();return;}
 if(role==='COLLECTOR'&&(!u.collectorId||!repo.getCollectors().some(c=>c.id===u.collectorId&&c.active))){deny();return;}
 if(read){
  const evidence=/^\/pickups\/([^/]+)\/evidence$/.exec(path);
  if(evidence){const p=repo.getPickupRequests().find(p=>p.id===evidence[1]);if(!p){res.status(404).json({error:'Pickup tidak ditemukan'});return;}if(citizen.includes(role)&&p.householdId!==u.householdId||role==='COLLECTOR'&&p.assignedCollectorId!==u.collectorId){deny();return;}}
  if(path!=='/workspace'&&!canRead(u,path)){deny();return;}
 }else if(citizen.includes(role)){
  if(!/^\/pickups(?:\/[^/]+)?$/.test(path)&&path!='/complaints'&&path!='/rewards/redemptions'){deny();return;}
  if(req.method==='POST'&&req.body?.householdId!==u.householdId){deny();return;}
  if(path.startsWith('/pickups/')&&!repo.getPickupRequests().some(p=>p.id===path.split('/')[2]&&p.householdId===u.householdId)){deny();return;}
 }else if(role==='COLLECTOR'&&(!['/fleet/position','/fleet/stop'].includes(path)&&(!/^\/pickups\/[^/]+\/(verify|fail|transition|evidence)$/.test(path)||!repo.getPickupRequests().some(p=>p.id===path.split('/')[2]&&p.assignedCollectorId===u.collectorId)))){deny();return;}
  if(role==='COLLECTOR'&&path==='/fleet/position'&&!repo.getRoutes().some(r=>r.id===req.body?.routeId&&r.collectorId===u.collectorId&&r.status!=='COMPLETED')){deny();return;}
  // Preserve historical references and generated financial entries until dedicated
  // archival/reversal endpoints and normalized foreign keys are implemented.
  if(!isDemoMode() && ((req.method==='DELETE' && !path.startsWith('/pickups/')) ||
     (req.method==='PATCH' && path.startsWith('/finance/cashflow/')))){
    res.status(409).json({error:'Gunakan prosedur arsip atau koreksi terotorisasi; perubahan destruktif dinonaktifkan'});return;
  }
  next();
}
type Rule=(v:unknown)=>boolean;
const str:Rule=v=>typeof v==='string'&&v.length<=2000;
const required:Rule=v=>str(v)&&String(v).trim().length>0;
const id:Rule=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const num:Rule=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e12;
const positive:Rule=v=>num(v)&&Number(v)>0;
const integer:Rule=v=>num(v)&&Number.isSafeInteger(v);
const positiveInt:Rule=v=>integer(v)&&Number(v)>0;
const bool:Rule=v=>typeof v==='boolean';
const one=(...values:string[]):Rule=>v=>typeof v==='string'&&values.includes(v);
const date:Rule=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const list=(rule:Rule):Rule=>v=>Array.isArray(v)&&v.length<=100&&v.every(rule);
const waste=one('ORGANIC','RECYCLABLE','RESIDUE','B3_SPECIAL');
const subscription=one('RESIDENTIAL','BUSINESS_SMALL','BUSINESS_MEDIUM','BUSINESS_LARGE');
const batch=one('COMPOST_AEROBIC','MAGGOT_BSF','SHREDDING','RESIDUE_BALING');
const category=one('PLASTIC','PAPER','METAL','GLASS','ORGANIC_PROCESSED','OTHER');
const complaint=one('MISSED_PICKUP','LATE_PICKUP','SPILLAGE','STAFF_CONDUCT','ODOR','SYSTEM_AUTO_SLA');
const priority=one('LOW','MEDIUM','HIGH','EMERGENCY');
const household={village:required,zone:required,headName:required,phone:str,address:required,rt:required,rw:required,type:one('HOUSEHOLD','BUSINESS'),subscriptionPlan:subscription,membersCount:positiveInt,businessName:str,active:bool,lat:(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=90,lng:(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=180};
const pickup={wasteType:waste,bagCount:positiveInt,estVolumeLiters:positive,notes:str};
const vehicle={plateNumber:required,name:required,type:one('Motor Roda Tiga','Pick-up','Dump Truck'),capacityKg:positive,currentLoadKg:num,status:one('AVAILABLE','ASSIGNED','ON_ROUTE','FULL','MAINTENANCE','BROKEN'),driverName:str,fuelPercent:(v:unknown)=>integer(v)&&Number(v)<=100,odometerKm:integer,lat:(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=90,lng:(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=180};
const collector={name:required,phone:str,vehicleId:id,rating:(v:unknown)=>num(v)&&Number(v)<=5,active:bool,attendanceStatus:one('PRESENT','ON_DUTY','LEAVE','OFF'),completedTodayCount:integer};
const material={code:required,name:required,category,unit:required,grade:required,purchasePricePerKg:integer,sellingPricePerKg:integer,effectiveDate:date,stockKg:num};
const off={name:required,companyName:required,phone:str,materialsAccepted:list(required),paymentTerm:required,contractStatus:one('ACTIVE','EXPIRED','TRIAL')};
const weighing={vehiclePlate:required,collectorName:required,routeZone:required,wasteType:waste,grossKg:positive,tareKg:num};
const cash={type:one('INCOME','EXPENSE'),category:one('SUBSCRIPTION_IURAN','RECYCLABLE_SALE','COMPOST_SALE','MAGGOT_SALE','SALARY','FUEL_MAINTENANCE','ELECTRICITY_UTILITY','OPERATIONAL_OTHER'),title:required,amountRp:positiveInt,date,referenceNo:str};
const schemas:Record<string,[Record<string,Rule>,string[]]>={
 'POST /households':[household,['headName','address','rt','rw']], 'PATCH /households/:id':[household,[]],
 'POST /pickups':[{...pickup,householdId:id},['householdId','wasteType','bagCount','estVolumeLiters']], 'PATCH /pickups/:id':[pickup,[]],
 'POST /fleet/position':[{routeId:id,lat:household.lat,lng:household.lng,accuracyMeters:v=>num(v)&&Number(v)<=200,capturedAt:required},['routeId','lat','lng','accuracyMeters','capturedAt']],
 'POST /fleet/stop':[{},[]],
 'POST /routes/:id/road-plan':[{},[]],
 'POST /routes':[{name:required,zone:required,date,collectorId:id,vehicleId:id,pickupIds:list(id),ordering:one('MANUAL','OPTIMIZED'),estimatedLoadKg:positive},['name','zone','date','collectorId','vehicleId','pickupIds']],
 'POST /finance/subscriptions/generate':[{period:required},['period']],
 'POST /pickups/:id/schedule':[{date},['date']],
 'POST /operations/routine':[{weeklyDay:v=>integer(v)&&Number(v)>=1&&Number(v)<=7},['weeklyDay']],
 'POST /price-changes':[{materialId:id,purchasePricePerKg:integer,sellingPricePerKg:integer,reason:required},['materialId','purchasePricePerKg','sellingPricePerKg','reason']],
 'POST /price-changes/:id/decide':[{decision:one('APPROVED','REJECTED'),reason:required},['decision','reason']],
 'POST /maintenance':[{vehicleId:id,scheduledDate:date,description:required},['vehicleId','scheduledDate','description']],
 'POST /maintenance/:id/transition':[{status:one('IN_PROGRESS','COMPLETED'),notes:required},['status','notes']],
 'POST /safety-checks':[{collectorId:id,gloves:bool,mask:bool,boots:bool,vest:bool,tools:bool,notes:str},['collectorId','gloves','mask','boots','vest','tools','notes']],
 'POST /pickups/:id/assign':[{collectorId:id,vehicleId:id},['collectorId','vehicleId']],
 'POST /pickups/:id/transition':[{status:one('ON_ROUTE','ARRIVED','DELIVERED_TO_TPS','WEIGHED','PROCESSED')},['status']],
 'POST /rewards/catalog':[{name:required,category:one('SEED','FERTILIZER','GARDEN_KIT','GROCERY'),pointsRequired:positiveInt,stock:integer,description:str,imageUrl:str},['name','category','pointsRequired','stock','description','imageUrl']],
 'POST /rewards/catalog/:id/restock':[{quantity:positiveInt,reason:required},['quantity','reason']],
 'POST /rewards/redemptions/:id/cancel':[{reason:required},['reason']],
 'POST /rewards/opening-reviews':[{rewardId:id,openingStock:integer,reference:required,reason:required},['rewardId','openingStock','reference','reason']],
 'POST /rewards/opening-reviews/:id/decide':[{decision:one('APPROVED','REJECTED'),reason:required},['decision','reason']],
 'POST /finance/historical-reviews':[{kind:one('FIFO','SALE','INVOICE','WITHDRAWAL','WITHDRAWAL_REVERSAL'),targetId:id,reference:required,reason:required},['kind','targetId','reference','reason']],
 'POST /finance/historical-reviews/:id/decide':[{decision:one('APPROVED','REJECTED'),reason:required},['decision','reason']],
 'POST /finance/opening-reviews':[{householdId:id,bankRp:integer,points:integer,reference:required,reason:required},['householdId','bankRp','points','reference','reason']],
 'POST /finance/opening-reviews/:id/decide':[{decision:one('APPROVED','REJECTED'),reason:required},['decision','reason']],
 'POST /finance/cashflow/:id/reverse':[{reason:required},['reason']],
 'POST /rewards/redemptions':[{householdId:id,rewardId:id},['householdId','rewardId']],
 'POST /rewards/redemptions/:id/transition':[{status:one('READY_FOR_PICKUP','COLLECTED')},['status']],
 'POST /pickups/:id/evidence':[{capturedAt:v=>typeof v==='string'&&v.length<=40&&Number.isFinite(Date.parse(v)),latitude:v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=90,longitude:v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=180,accuracyMeters:v=>num(v)&&Number(v)<=10000,photoJpeg:v=>typeof v==='string'&&v.length<=40000&&/^[A-Za-z0-9+/]+={0,2}$/.test(v),notes:str},['capturedAt','notes']],
 'POST /pickups/:id/verify':[{rating:one('EXCELLENT','GOOD','CONTAMINATED','UNSORTED'),contaminations:list(one('PLASTIC','DIAPERS','GLASS','METAL','HAZARDOUS','OTHER')),notes:str},['rating']],
 'POST /pickups/:id/fail':[{reason:one('NOT_FOUND','NOT_PUT_OUT','UNSORTED','ACCESS_BLOCKED','VEHICLE_FULL','VEHICLE_BROKEN','ROAD_IMPASSABLE','HAZARDOUS_CONDITION','OTHER'),notes:str},['reason','notes']],
 'POST /vehicles':[vehicle,['plateNumber','name','type','capacityKg']], 'PATCH /vehicles/:id':[vehicle,[]],
 'POST /collectors':[collector,['name','phone']], 'PATCH /collectors/:id':[collector,[]],
 'POST /materials':[material,['code','name','category','purchasePricePerKg','sellingPricePerKg']], 'PATCH /materials/:id':[material,[]],
 'POST /waste-bank/transactions':[{householdId:id,materialId:id,grossWeightKg:positive,deductionKg:num,notes:str},['householdId','materialId','grossWeightKg','deductionKg']],
 'POST /waste-bank/transactions/:id/void':[{},[]],
 'POST /waste-bank/withdraw':[{householdId:id,amountRp:positiveInt},['householdId','amountRp']],
 'POST /offtakers':[off,['name','companyName','phone','materialsAccepted','paymentTerm','contractStatus']], 'PATCH /offtakers/:id':[off,[]],
 'POST /offtakers/sales':[{offtakerId:id,materialId:id,weightKg:positive,salePricePerKg:positiveInt,paymentMode:one('CASH','CREDIT'),paymentReference:str},['offtakerId','materialId','weightKg','salePricePerKg']],
 'POST /offtakers/sales/:id/settle':[{reference:required},['reference']],
 'POST /tps/weighing':[{...weighing,routeId:id,facilityId:id,externalTicketRef:str},Object.keys(weighing)], 'PATCH /tps/weighing/:id':[{...weighing,facilityId:id,externalTicketRef:str},[]],
 'POST /tps/batches':[{method:batch,inputKg:positive,notes:str,sourceWeighingId:id,sourceInputs:v=>Array.isArray(v)&&v.length>0&&v.length<=100&&v.every(i=>{if(!i||typeof i!=='object'||Array.isArray(i))return false;const o=i as Record<string,unknown>;const keys=Object.keys(o);if(!keys.every(k=>k==='weighingId'||k==='inputKg'||k==='quantityGram'))return false;if(!id(o.weighingId))return false;const hasKg=o.inputKg!==undefined;const hasG=o.quantityGram!==undefined;if(!hasKg&&!hasG)return false;if(hasKg&&!positive(o.inputKg))return false;if(hasG&&!((typeof o.quantityGram==='number'&&Number.isSafeInteger(o.quantityGram)&&o.quantityGram>0)||(typeof o.quantityGram==='string'&&/^[1-9]\d{0,14}$/.test(o.quantityGram))))return false;return true;})},['method','notes']],
 'PATCH /tps/batches/:id':[{method:batch,inputKg:positive,estimatedFinishDate:date,notes:str},[]],
 'POST /tps/batches/:id/harvest':[{outputKg:num,residueKg:num},['outputKg','residueKg']],
 'POST /tps/residue-transfer':[{weightKg:positive,vehiclePlate:required,destinationTpa:required,notes:str},['weightKg','vehiclePlate','destinationTpa']],
 'POST /finance/cashflow':[cash,['type','category','title','amountRp','date']], 'PATCH /finance/cashflow/:id':[cash,[]],
 'POST /finance/subscriptions':[{householdId:id,period:required},['householdId','period']],
 'POST /complaints':[{householdId:id,category:complaint,description:required,priority},['householdId','category','description']],
 'PATCH /complaints/:id':[{status:one('OPEN','ASSIGNED','IN_PROGRESS','RESOLVED','CLOSED'),assignedStaff:required,resolutionNotes:str},[]],
 'PATCH /complaints/:id/resolve':[{resolutionNotes:required,assignedStaff:str},['resolutionNotes']]
};
function pattern(path:string){
 return path.replace(/^\/routes\/[^/]+\/road-plan$/,'/routes/:id/road-plan').replace(/^\/(price-changes|maintenance)\/[^/]+(?=\/|$)/,'/$1/:id').replace(/^\/offtakers\/sales\/[^/]+\/settle$/,'/offtakers/sales/:id/settle').replace(/^\/(households|pickups|vehicles|collectors|materials|complaints)\/[^/]+(?=\/|$)/,'/$1/:id')
  .replace(/^\/(offtakers|rewards\/catalog|rewards\/redemptions|rewards\/opening-reviews|finance\/cashflow|finance\/opening-reviews|finance\/historical-reviews|tps\/weighing|tps\/batches|waste-bank\/transactions)\/(?!sales(?:\/|$))[^/]+(?=\/|$)/,'/$1/:id');
}
export function validateMutation(req:AuthenticatedRequest,res:Response,next:NextFunction){
  if(!['POST','PATCH'].includes(req.method)){next();return;}
  const route=pattern(req.path);
  const schema=schemas[req.method+' '+route];
  const body=req.body??{};
  if(!schema||typeof body!=='object'||Array.isArray(body)||body===null){
    res.status(400).json({error:'Permintaan tidak valid'});return;
  }
  const [rules,needed]=schema;
  const bad=Object.keys(body).find(k=>!Object.prototype.hasOwnProperty.call(rules,k)||!rules[k](body[k]));
  if(bad||needed.some(k=>!Object.prototype.hasOwnProperty.call(body,k))||(req.method==='PATCH'&&!Object.keys(body).length)){
    res.status(400).json({error:'Field tidak valid atau tidak diizinkan'});return;
  }
  if(!isDemoMode() && route==='/offtakers/sales' && req.method==='POST' && !body.paymentMode){res.status(400).json({error:'Pilih pembayaran tunai atau piutang'});return;}
  if(!isDemoMode() && route==='/households' && req.method==='POST' && (!('lat' in body)||!('lng' in body)||(body.lat===0&&body.lng===0))){
    res.status(400).json({error:'Koordinat rumah wajib dikonfirmasi'});return;
  }
  if(!isDemoMode()&&req.method==='PATCH'&&route==='/households/:id'&&req.user?.role==='TREASURER'&&Object.keys(body).some(k=>k!=='subscriptionPlan')){res.status(403).json({error:'Bendahara hanya dapat mengubah paket iuran'});return;}
  if(!isDemoMode() && req.method==='POST' && route==='/materials' && Number(body.stockKg||0)!==0){
    res.status(400).json({error:'Stok awal harus nol; gunakan setoran atau prosedur saldo awal terotorisasi'});return;
  }
  if(!isDemoMode() && req.method==='POST' && route==='/finance/cashflow' && ['SUBSCRIPTION_IURAN','RECYCLABLE_SALE','BANK_WITHDRAWAL','BANK_WITHDRAWAL_REVERSAL'].includes(body.category)){
    res.status(400).json({error:'Gunakan transaksi iuran atau penjualan untuk mutasi otomatis'});return;
  }
  if(!isDemoMode()&&route.startsWith('/collectors')&&('rating' in body||'completedTodayCount' in body)){res.status(400).json({error:'Statistik petugas dihitung dari aktivitas'});return;}
  if(!isDemoMode() && (('stockKg' in body && req.method==='PATCH') || ('currentLoadKg' in body && req.method==='PATCH'))){
    res.status(400).json({error:'Gunakan transaksi pergerakan stok atau muatan'});return;
  }
  next();
}
