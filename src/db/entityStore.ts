import type pg from 'pg';
import {Tps3rDatabaseRepository} from './repository.ts';
const collections = [
 ['households','households',true], ['vehicles','vehicles',true], ['collectors','collectors',true],
 ['materials','materials',true], ['offtakers','offtakers',true], ['catalog','reward_catalog',true],
 ['routes','routes',true], ['pickupRequests','pickups',true], ['inventory','inventory',true],
 ['batches','batches',true], ['redemptions','redemptions',true], ['complaints','complaints',true],
 ['weighings','weighings',true], ['cashflow','cashflow',true], ['subscriptionInvoices','invoices',true],
 ['materialSales','sales',false], ['residueTransfers','residue_transfers',false],
 ['auditLogs','audit_logs',false], ['bankTransactions','bank_transactions',false], ['pointTransactions','point_transactions',false]
] as const;
type Entity = {id:string;[key:string]:unknown};
type Collection = typeof collections[number];
const table = (name:string)=>'societ_v2_'+name;
const generated=(col:string,key:string)=>col+" text GENERATED ALWAYS AS (payload->>'"+key+"') STORED";
const number=(key:string)=>"((payload->>'"+key+"')::numeric)";
const fk=(col:string,target:string)=>"FOREIGN KEY(tenant_id,"+col+") REFERENCES "+table(target)+"(tenant_id,id) DEFERRABLE INITIALLY DEFERRED";
const checks:Record<string,string[]>={
 households:[generated('code','code'),'UNIQUE(tenant_id,code)',"CHECK (code IS NOT NULL AND "+number('bankBalance')+">=0 AND "+number('greenPoints')+">=0 AND "+number('wasteScore')+" BETWEEN 0 AND 100 AND "+number('lat')+" BETWEEN -90 AND 90 AND "+number('lng')+" BETWEEN -180 AND 180)"],
 vehicles:[generated('plate','plateNumber'),'UNIQUE(tenant_id,plate)',"CHECK (plate IS NOT NULL AND "+number('capacityKg')+">0 AND "+number('currentLoadKg')+" BETWEEN 0 AND "+number('capacityKg')+")"],
 collectors:[generated('vehicle_id','vehicleId'),fk('vehicle_id','vehicles')],
 materials:[generated('code','code'),'UNIQUE(tenant_id,code)',"CHECK (code IS NOT NULL AND "+number('stockKg')+">=0 AND "+number('purchasePricePerKg')+">=0 AND "+number('sellingPricePerKg')+">="+number('purchasePricePerKg')+")"],
 reward_catalog:["CHECK ("+number('stock')+">=0 AND "+number('pointsRequired')+">0)"],
 routes:[generated('collector_id','collectorId'),generated('vehicle_id','vehicleId'),fk('collector_id','collectors'),fk('vehicle_id','vehicles')],
 pickups:[generated('household_id','householdId'),generated('collector_id','assignedCollectorId'),generated('vehicle_id','assignedVehicleId'),generated('route_id','assignedRouteId'),fk('household_id','households'),fk('collector_id','collectors'),fk('vehicle_id','vehicles'),fk('route_id','routes'),"CHECK (household_id IS NOT NULL AND "+number('bagCount')+">0 AND "+number('estVolumeLiters')+">0)"],
 inventory:[generated('material_code','materialCode'),"FOREIGN KEY(tenant_id,material_code) REFERENCES "+table('materials')+"(tenant_id,code) DEFERRABLE INITIALLY DEFERRED","CHECK ("+number('currentStockKg')+">=0)"],
 batches:["CHECK ("+number('inputKg')+">0 AND "+number('outputKg')+">=0 AND "+number('residueKg')+">=0 AND "+number('outputKg')+"+"+number('residueKg')+"<="+number('inputKg')+")"],
 redemptions:[generated('household_id','householdId'),generated('reward_id','rewardId'),fk('household_id','households'),fk('reward_id','reward_catalog'),"CHECK (household_id IS NOT NULL AND reward_id IS NOT NULL AND "+number('pointsSpent')+">0)"],
 complaints:[generated('household_id','householdId'),fk('household_id','households'),generated('ticket_no','ticketNo'),'UNIQUE(tenant_id,ticket_no)','CHECK(household_id IS NOT NULL AND ticket_no IS NOT NULL)'],
 weighings:["CHECK ("+number('grossKg')+">="+number('tareKg')+" AND "+number('tareKg')+">=0 AND "+number('netKg')+">=0 AND abs("+number('netKg')+"-("+number('grossKg')+"-"+number('tareKg')+"))<=0.051)"],
 cashflow:["CHECK ("+number('amountRp')+">0 AND payload->>'type' IN ('INCOME','EXPENSE'))"],
 invoices:[generated('household_id','householdId'),generated('invoice_no','invoiceNo'),fk('household_id','households'),'UNIQUE(tenant_id,invoice_no)',"CHECK (household_id IS NOT NULL AND invoice_no IS NOT NULL AND "+number('amountRp')+">0)"],
 sales:[generated('material_id','materialId'),generated('offtaker_id','offtakerId'),fk('material_id','materials'),fk('offtaker_id','offtakers'),"CHECK (material_id IS NOT NULL AND offtaker_id IS NOT NULL AND "+number('weightKg')+">0 AND "+number('totalSaleRp')+">0)"],
 residue_transfers:["CHECK ("+number('weightKg')+">0)"],
 bank_transactions:[generated('household_id','householdId'),"material_id text GENERATED ALWAYS AS (CASE WHEN payload->>'type'='DEPOSIT' THEN payload->>'materialId' ELSE NULL END) STORED",fk('household_id','households'),fk('material_id','materials'),"CHECK (household_id IS NOT NULL AND ((payload->>'type'='DEPOSIT' AND material_id IS NOT NULL AND "+number('amountRp')+">=0 AND "+number('grossWeightKg')+">="+number('deductionKg')+" AND "+number('deductionKg')+">=0 AND "+number('netWeightKg')+">0) OR (payload->>'type'='WITHDRAWAL' AND "+number('amountRp')+"<0)))"],
 point_transactions:[generated('household_id','householdId'),generated('pickup_id','relatedRequestId'),fk('household_id','households'),fk('pickup_id','pickups'),"CHECK(household_id IS NOT NULL AND "+number('balanceAfter')+">=0)"]
};
export async function migrateEntityStore(client:pg.PoolClient){
 await client.query('ALTER TABLE societ_tenant_state ADD COLUMN IF NOT EXISTS entity_version integer NOT NULL DEFAULT 0');
 for(const [,name] of collections){
  await client.query('CREATE TABLE IF NOT EXISTS '+table(name)+' (tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id),id text NOT NULL,ordinal integer NOT NULL CHECK(ordinal>=0),payload jsonb NOT NULL CHECK(jsonb_typeof(payload)=\'object\' AND payload ? \'id\' AND payload->>\'id\'=id),PRIMARY KEY(tenant_id,id)'+(checks[name]?.length?','+checks[name].join(','):'')+')');
 }
}
function rowsFor(state:Record<string,unknown>,entry:Collection){
 const [key,,isMap]=entry;
 const raw=state[key];
 if(!Array.isArray(raw))throw new Error('Invalid state collection: '+key);
 const rows=raw.map((item,i)=>{
  const payload=(isMap?item[1]:item) as Entity;
  if(!payload||typeof payload.id!=='string'||(isMap&&item[0]!==payload.id))throw new Error('Invalid entity '+key);
  return {id:payload.id,ordinal:i,payload};
 });
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw new Error('Duplicate entity '+key);
 return rows;
}
// FK constraints are deferred; a write and its audit/ledger records commit together.
export async function saveEntities(client:pg.PoolClient,tenant:string,state:Record<string,unknown>){
 for(const entry of collections){
  const rows=rowsFor(state,entry),name=table(entry[1]);
  await client.query('INSERT INTO '+name+' (tenant_id,id,ordinal,payload) SELECT $1,id,ordinal,payload FROM jsonb_to_recordset($2::jsonb) AS x(id text,ordinal integer,payload jsonb) ON CONFLICT(tenant_id,id) DO UPDATE SET ordinal=EXCLUDED.ordinal,payload=EXCLUDED.payload WHERE ('+name+'.ordinal,'+name+'.payload) IS DISTINCT FROM (EXCLUDED.ordinal,EXCLUDED.payload)',[tenant,JSON.stringify(rows)]);
  await client.query('DELETE FROM '+name+' WHERE tenant_id=$1 AND NOT(id=ANY($2::text[]))',[tenant,rows.map(r=>r.id)]);
 }
 // The original tenant row remains the lock and migration marker, no duplicate entity data.
 await client.query('UPDATE societ_tenant_state SET state=$2::jsonb,entity_version=2,updated_at=now() WHERE tenant_id=$1',[tenant,JSON.stringify({processedIdempotencyKeys:state.processedIdempotencyKeys??[]})]);
}
export async function loadEntities(client:pg.PoolClient,tenant:string,row:{entity_version:number;state:Record<string,unknown>}){
 if(row.entity_version===0){
  // Existing snapshot is migrated under the same lock/transaction. Failure rolls back everything.
  const repo=Tps3rDatabaseRepository.fromState(row.state);
  await saveEntities(client,tenant,repo.exportState());
  return repo;
 }
 if(row.entity_version!==2)throw new Error('Unsupported entity store version');
 const state:Record<string,unknown>={processedIdempotencyKeys:row.state.processedIdempotencyKeys??[]};
 for(const [key,name,isMap] of collections){
  const result=await client.query('SELECT id,payload FROM '+table(name)+' WHERE tenant_id=$1 ORDER BY ordinal,id',[tenant]);
  state[key]=result.rows.map(r=>isMap?[r.id,r.payload]:r.payload);
 }
 return Tps3rDatabaseRepository.fromState(state);
}
