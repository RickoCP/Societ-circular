import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { apiRouter } from '../src/server/routes.ts';
import { initPersistence } from '../src/server/persistence.ts';
import { validateAuthConfig } from '../src/server/authMiddleware.ts';
import { Tps3rDatabaseRepository } from '../src/db/repository.ts';

async function main(){
 const operational=process.env.P0_TEST_POSTGRES==='true';
 process.env.SOCIET_DEMO_MODE=operational?'false':'true';
 const password='test-only-'+randomUUID();
 const salt=randomBytes(16);const passwordHash=salt.toString('hex')+':'+scryptSync(password,salt,64).toString('hex');
 const tenant1='test_'+randomUUID(),tenant2='test_'+randomUUID();
 const suffix=randomUUID().slice(0,8);
 const admin=(id:string,tenantId:string)=>({id,name:id,role:'TPS_MANAGER',email:id+suffix+'@example.invalid',tenantId,passwordHash});
 if(operational)process.env.SOCIET_ACCOUNTS_JSON=JSON.stringify([admin('managerA',tenant1),admin('managerB',tenant2)]);
 validateAuthConfig();await initPersistence();
 const app=express();app.use(express.json());app.use('/api',apiRouter);
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');
 const address=server.address();if(!address||typeof address==='string')throw new Error('no address');
 const root='http://127.0.0.1:'+address.port+'/api';
 async function call(path:string,method='GET',body?:unknown,token?:string,key?:string,extra?:Record<string,string>){
  const res=await fetch(root+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(key?{'Idempotency-Key':key}:{}),...extra},...(body!==undefined?{body:JSON.stringify(body)}:{})});
  return {status:res.status,body:await res.json()};
 }
 async function login(email:string,pw:string){
  const r=await call('/auth/login','POST',{email,password:pw});assert.equal(r.status,200);assert.ok(r.body.token);return r.body.token as string;
 }
 try {
  assert.equal((await call('/households','GET',undefined,undefined,undefined,{'X-Role':'SUPER_ADMIN'})).status,401);
  assert.equal((await call('/auth/login','POST',{email:'unknown@example.invalid',password:''})).status,400);
  if(operational){
   const a=await login('managerA'+suffix+'@example.invalid',password),b=await login('managerB'+suffix+'@example.invalid',password);
   const body={headName:'Synthetic Test',address:'Test Street',rt:'01',rw:'01',lat:-6.1,lng:107.1};
   assert.equal((await call('/households','POST',body,a)).status,400);
   const key=randomUUID();
   const first=await call('/households','POST',body,a,key);assert.equal(first.status,201);
   const replay=await call('/households','POST',body,a,key);assert.equal(replay.status,201);assert.equal(replay.body.household.id,first.body.household.id);
   assert.equal((await call('/households','POST',{...body,headName:'Changed'},a,key)).status,409);
   assert.equal((await call('/households','GET',undefined,b)).body.households.length,0);
   assert.equal((await call('/households/'+first.body.household.id,'GET',undefined,b)).status,404);
   assert.equal((await call('/households/'+first.body.household.id,'PATCH',{bankBalance:999999},a,randomUUID())).status,400);
   assert.equal((await call('/households/'+first.body.household.id,'DELETE',undefined,a,randomUUID())).status,409);
   assert.equal((await call('/households','GET',undefined,a)).body.households.length,1);
   const hh=first.body.household.id;
   const post=async(path:string,body:unknown,token=a,expected=201)=>{
    const r=await call(path,'POST',body,token,randomUUID());assert.equal(r.status,expected,JSON.stringify(r));return r.body;
   };
   const citizenEmail='citizen'+suffix+'@example.invalid';
   assert.equal((await call('/accounts','POST',{name:'Forbidden',email:'bad'+suffix+'@example.invalid',role:'SUPER_ADMIN',password},a)).status,400);
   assert.equal((await call('/accounts','POST',{name:'Cross tenant',email:'cross'+suffix+'@example.invalid',role:'CITIZEN',password,householdId:hh},b)).status,409);
   const account=await post('/accounts',{name:'Citizen',email:citizenEmail,role:'CITIZEN',password,householdId:hh});
   const citizenToken=await login(citizenEmail,password);
   assert.equal((await call('/households','GET',undefined,citizenToken)).body.households.length,1);
   const citizenWorkspace=(await call('/workspace','GET',undefined,citizenToken)).body;
   assert.equal(citizenWorkspace.data.Warga.length,1);assert.equal(citizenWorkspace.data.Kas,undefined);assert.equal(citizenWorkspace.data.Audit,undefined);assert.equal(citizenWorkspace.metrics,null);
   const otherWorkspace=(await call('/workspace','GET',undefined,b)).body;
   assert.equal(otherWorkspace.data.Warga.length,0);
   const vehicle=(await post('/vehicles',{plateNumber:'TEST-'+suffix,name:'Armada',type:'Pick-up',capacityKg:250})).vehicle;
   const collector=(await post('/collectors',{name:'Driver',phone:'-',vehicleId:vehicle.id})).collector;
   const check=(await post('/safety-checks',{collectorId:collector.id,gloves:true,mask:true,boots:true,vest:true,tools:true,notes:'Test'})).check;
   assert.equal(check.passed,true);
   const maintenance=(await post('/maintenance',{vehicleId:vehicle.id,scheduledDate:'2026-12-04',description:'Test'})).record;
   await post('/maintenance/'+maintenance.id+'/transition',{status:'IN_PROGRESS',notes:'Service'},a,200);
   await post('/maintenance/'+maintenance.id+'/transition',{status:'COMPLETED',notes:'Done'},a,200);
   const pick=(await post('/pickups',{householdId:hh,wasteType:'ORGANIC',bagCount:1,estVolumeLiters:10},citizenToken)).request;
   const route=(await post('/routes',{name:'Test route',zone:'Test',date:'2026-12-04',collectorId:collector.id,vehicleId:vehicle.id,pickupIds:[pick.id]})).route;
   assert.equal(route.totalStops,1);
   assert.equal((await call('/pickups','POST',{householdId:hh,wasteType:'ORGANIC',bagCount:1,estVolumeLiters:10},citizenToken,randomUUID())).status,400);
   await post('/pickups/'+pick.id+'/transition',{status:'ON_ROUTE'},a,200);
   await post('/pickups/'+pick.id+'/transition',{status:'ARRIVED'},a,200);
   await post('/pickups/'+pick.id+'/verify',{rating:'EXCELLENT'},a,200);
   const routeAfter=(await call('/routes','GET',undefined,a)).body.routes.find((x:any)=>x.id===route.id);
   assert.equal(routeAfter.status,'IN_PROGRESS');assert.equal(routeAfter.completedStops,1);
   await post('/pickups/'+pick.id+'/transition',{status:'DELIVERED_TO_TPS'},a,200);
   const closedRoute=(await call('/routes','GET',undefined,a)).body.routes.find((x:any)=>x.id===route.id);
   assert.equal(closedRoute.status,'COMPLETED');assert.equal(closedRoute.stops.length,1);
   const weighBody={routeId:route.id,vehiclePlate:vehicle.plateNumber,collectorName:collector.name,routeZone:'Test',wasteType:'ORGANIC',grossKg:120,tareKg:100};
   const weighing=(await post('/tps/weighing',weighBody)).record;
   assert.equal((await call('/tps/weighing','POST',weighBody,a,randomUUID())).status,400);
   const batch=(await post('/tps/batches',{sourceWeighingId:weighing.id,method:'COMPOST_AEROBIC',inputKg:20,notes:'Test'})).batch;
   assert.equal((await call('/tps/batches','POST',{sourceWeighingId:weighing.id,method:'COMPOST_AEROBIC',inputKg:1,notes:'Overflow'},a,randomUUID())).status,400);
   await post('/tps/batches/'+batch.id+'/harvest',{outputKg:10,residueKg:2},a,200);
   assert.equal((await call('/pickups','GET',undefined,a)).body.requests.find((p:any)=>p.id===pick.id).status,'PROCESSED');
   const transfer=(await post('/tps/residue-transfer',{weightKg:1,vehiclePlate:vehicle.plateNumber,destinationTpa:'TPA Test'})).transfer;
   assert.equal(transfer.allocations[0].sourceId,'batch:'+batch.id);
   assert.equal((await call('/tps/residue-stock','GET',undefined,a)).body.availableKg,1);
   assert.equal((await call('/tps/residue-transfer','POST',{weightKg:2,vehiclePlate:vehicle.plateNumber,destinationTpa:'TPA Test'},a,randomUUID())).status,400);
   const invoice=(await call('/finance/subscriptions','GET',undefined,a)).body.invoices[0];
   await post('/finance/subscriptions/generate',{period:invoice.period},a,200);
   await post('/finance/subscriptions',{householdId:hh,period:invoice.period},a,201);
   const reward=(await post('/rewards/catalog',{name:'Bibit',category:'SEED',pointsRequired:10,stock:2,description:'Test',imageUrl:''})).reward;
   await post('/rewards/redemptions',{householdId:hh,rewardId:reward.id},citizenToken);
   const material=(await post('/materials',{code:'TEST',name:'PET',category:'PLASTIC',purchasePricePerKg:1000,sellingPricePerKg:2000})).material;
   const deposit=(await post('/waste-bank/transactions',{householdId:hh,materialId:material.id,grossWeightKg:5,deductionKg:0})).transaction;
   assert.equal((await call('/materials/'+material.id,'PATCH',{purchasePricePerKg:1500},a,randomUUID())).status,400);
   const operatorEmail='bank'+suffix+'@example.invalid';
   await post('/accounts',{name:'Bank operator',email:operatorEmail,role:'WASTE_BANK_OPERATOR',password});
   const operator=await login(operatorEmail,password);
   const proposed=(await post('/price-changes',{materialId:material.id,purchasePricePerKg:1500,sellingPricePerKg:2000,reason:'Test change'},operator)).change;
   await post('/price-changes/'+proposed.id+'/decide',{decision:'APPROVED',reason:'Verified'},a,200);
   assert.equal((await call('/materials','GET',undefined,a)).body.materials.find((m:any)=>m.id===material.id).purchasePricePerKg,1500);
   const off=(await post('/offtakers',{name:'Buyer',companyName:'Test Buyer',phone:'-',materialsAccepted:['PET'],paymentTerm:'CASH',contractStatus:'ACTIVE'})).offtaker;
   const sale=(await post('/offtakers/sales',{offtakerId:off.id,materialId:material.id,weightKg:2,salePricePerKg:2000,paymentMode:'CREDIT'})).sale;
   assert.equal(sale.cogsRp,2000);assert.equal(sale.allocations[0].sourceId,deposit.id);
   assert.equal(sale.paymentStatus,'UNPAID');
   assert.equal((await call('/finance/reconciliation','GET',undefined,a)).body.reconciliation.outstandingReceivables,4000);
   assert.equal((await call('/finance/cashflow','GET',undefined,a)).body.cashflow.some((c:any)=>c.referenceNo===sale.id),false);
   await post('/offtakers/sales/'+sale.id+'/settle',{reference:'TEST-RECEIPT'},a,200);
   assert.equal((await call('/offtakers/sales/'+sale.id+'/settle','POST',{reference:'DUPLICATE'},a,randomUUID())).status,409);
   assert.equal((await call('/waste-bank/transactions/'+deposit.id+'/void','POST',{},a,randomUUID())).status,400);
   await post('/waste-bank/withdraw',{householdId:hh,amountRp:2000},a,200);
   const ledger=await call('/finance/reconciliation','GET',undefined,a);
   assert.equal(ledger.status,200);assert.equal(ledger.body.reconciliation.balanced,true,JSON.stringify(ledger.body));
   assert.equal((await call('/accounts/'+account.id,'PATCH',{active:false},a)).status,200);
   assert.equal((await call('/auth/me','GET',undefined,citizenToken)).status,401);
  }else{
   const token=await login('dewi.sartika@gmail.com','password123');
   const rows=await call('/households','GET',undefined,token,undefined,{'X-Role':'SUPER_ADMIN'});
   assert.equal(rows.status,200);assert.equal(rows.body.households.length,1);assert.equal(rows.body.households[0].id,'hh_rt05_01');
   assert.equal((await call('/households/hh_rt03_02','GET',undefined,token)).status,403);
   assert.equal((await call('/audit-logs','GET',undefined,token)).status,403);
   assert.equal((await call('/pickups','POST',{householdId:'hh_rt03_02',wasteType:'ORGANIC',bagCount:1,estVolumeLiters:10},token)).status,403);
   assert.equal((await call('/pickups','POST',{householdId:'hh_rt05_01',wasteType:'ORGANIC',bagCount:1,estVolumeLiters:10,status:'COLLECTED'},token)).status,400);
   assert.equal((await call('/waste-bank/withdraw','POST',{householdId:'hh_rt05_01',amountRp:1},token)).status,403);
   const own=await call('/pickups','POST',{householdId:'hh_rt05_01',wasteType:'ORGANIC',bagCount:1,estVolumeLiters:10},token);assert.equal(own.status,201);
   assert.equal((await call('/auth/logout','POST',undefined,token)).status,200);
   assert.equal((await call('/households','GET',undefined,token)).status,401);
  }
  const repo=new Tps3rDatabaseRepository(false);
  const restored=Tps3rDatabaseRepository.fromState(repo.exportState());
  assert.deepEqual(restored.getHouseholds(),[]);
  console.log('P0 API tests passed: '+(operational?'PostgreSQL tenant isolation and idempotency':'authentication and ownership'));
 }finally{server.close();await once(server,'close');}
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1);});
