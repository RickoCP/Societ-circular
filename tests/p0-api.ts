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
 const admin=(id:string,tenantId:string)=>({id,name:id,role:'TPS_MANAGER',email:id+'@example.invalid',tenantId,passwordHash});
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
   const a=await login('managerA@example.invalid',password),b=await login('managerB@example.invalid',password);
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
