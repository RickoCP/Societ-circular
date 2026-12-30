import type pg from 'pg';
import {Tps3rDatabaseRepository} from './repository.ts';
import {migrateNormalizedFields,saveNormalizedRows,loadNormalizedRows} from './normalizedStore.ts';
import {grams} from '../domain/stockAllocation.ts';
const collections = [
 ['households','households',true], ['vehicles','vehicles',true], ['collectors','collectors',true],
 ['materials','materials',true], ['offtakers','offtakers',true], ['catalog','reward_catalog',true],
 ['routes','routes',true], ['pickupRequests','pickups',true], ['inventory','inventory',true],
 ['batches','batches',true], ['redemptions','redemptions',true], ['complaints','complaints',true],
 ['weighings','weighings',true], ['cashflow','cashflow',true], ['subscriptionInvoices','invoices',true],
 ['priceChanges','price_changes',true],['maintenanceRecords','maintenance_records',true],['safetyChecks','safety_checks',true],['pickupEvidence','pickup_evidence',true],['rewardMovements','reward_movements',true],['openingReviews','opening_reviews',true],['rewardOpeningReviews','reward_opening_reviews',true],['historicalReviews','historical_reviews',true],['fleetPositions','fleet_positions',true],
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
 fleet_positions:[generated('vehicle_id','vehicleId'),generated('route_id','routeId'),generated('collector_id','collectorId'),fk('vehicle_id','vehicles'),fk('route_id','routes'),fk('collector_id','collectors'),"CHECK(vehicle_id=id AND route_id IS NOT NULL AND collector_id IS NOT NULL AND (payload->>'lat')::numeric BETWEEN -90 AND 90 AND (payload->>'lng')::numeric BETWEEN -180 AND 180 AND (payload->>'accuracyMeters')::numeric BETWEEN 0 AND 200)"],
 historical_reviews:["CHECK(payload->>'kind' IN ('FIFO','SALE','INVOICE','WITHDRAWAL','WITHDRAWAL_REVERSAL') AND payload->>'status' IN ('PENDING','APPROVED','REJECTED') AND payload ? 'targetId' AND payload ? 'proposedBy' AND (payload->>'status'='PENDING' OR (payload ? 'decidedBy' AND payload->>'proposedBy'<>payload->>'decidedBy')))"],
 reward_opening_reviews:[generated('reward_id','rewardId'),fk('reward_id','reward_catalog'),"CHECK(reward_id IS NOT NULL AND payload ? 'openingStock' AND (payload->>'openingStock')::numeric>=0 AND trunc((payload->>'openingStock')::numeric)=(payload->>'openingStock')::numeric AND payload->>'status' IN ('PENDING','APPROVED','REJECTED') AND payload ? 'proposedBy' AND (payload->>'status'='PENDING' OR (payload ? 'decidedBy' AND payload->>'proposedBy'<>payload->>'decidedBy')))"],
 opening_reviews:[generated('household_id','householdId'),fk('household_id','households'),"CHECK(household_id IS NOT NULL AND (payload->>'bankRp')::numeric>=0 AND (payload->>'points')::numeric>=0 AND payload->>'status' IN ('PENDING','APPROVED','REJECTED') AND (payload->>'status'='PENDING' OR (payload ? 'decidedBy' AND payload->>'proposedBy'<>payload->>'decidedBy')))"],
 reward_movements:[generated('reward_id','rewardId'),generated('redemption_id','redemptionId'),fk('reward_id','reward_catalog'),fk('redemption_id','redemptions'),"CHECK(reward_id IS NOT NULL AND (payload->>'stockAfter')::numeric>=0 AND payload->>'kind' IN ('OPENING','RESTOCK','REDEEM','REFUND') AND ((payload->>'kind'='OPENING' AND (payload->>'delta')::numeric>=0 AND redemption_id IS NULL) OR (payload->>'kind'='RESTOCK' AND (payload->>'delta')::numeric>0 AND redemption_id IS NULL) OR (payload->>'kind'='REDEEM' AND (payload->>'delta')::numeric=-1 AND redemption_id IS NOT NULL) OR (payload->>'kind'='REFUND' AND (payload->>'delta')::numeric=1 AND redemption_id IS NOT NULL)))"],
 pickup_evidence:[generated('pickup_id','pickupId'),generated('household_id','householdId'),fk('pickup_id','pickups'),fk('household_id','households'),"CHECK(pickup_id IS NOT NULL AND household_id IS NOT NULL AND (payload ? 'photoJpeg' OR (payload ? 'latitude' AND payload ? 'longitude')))"],
 price_changes:[generated('material_id','materialId'),fk('material_id','materials'),"CHECK(material_id IS NOT NULL AND payload->>'status' IN ('PENDING','APPROVED','REJECTED'))"],
 maintenance_records:[generated('vehicle_id','vehicleId'),fk('vehicle_id','vehicles'),"CHECK(vehicle_id IS NOT NULL AND payload->>'status' IN ('PLANNED','IN_PROGRESS','COMPLETED'))"],
 safety_checks:[generated('collector_id','collectorId'),fk('collector_id','collectors'),'CHECK(collector_id IS NOT NULL)'],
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
 await client.query(`CREATE TABLE IF NOT EXISTS societ_v3_route_stops (
   tenant_id varchar(64) NOT NULL,
   id text NOT NULL,
   route_id text NOT NULL,
   household_id text NOT NULL,
   pickup_id text NOT NULL,
   sequence integer NOT NULL CHECK(sequence>0),
   status text NOT NULL CHECK(status IN ('PENDING','ARRIVED','COMPLETED','FAILED')),
   payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object' AND payload->>'id'=id),
   PRIMARY KEY(tenant_id,id),
   UNIQUE(tenant_id,route_id,sequence) DEFERRABLE INITIALLY DEFERRED,
   UNIQUE(tenant_id,route_id,pickup_id) DEFERRABLE INITIALLY DEFERRED,
   FOREIGN KEY(tenant_id,route_id) REFERENCES societ_v2_routes(tenant_id,id) DEFERRABLE INITIALLY DEFERRED,
   FOREIGN KEY(tenant_id,household_id) REFERENCES societ_v2_households(tenant_id,id) DEFERRABLE INITIALLY DEFERRED,
   FOREIGN KEY(tenant_id,pickup_id) REFERENCES societ_v2_pickups(tenant_id,id) DEFERRABLE INITIALLY DEFERRED
 )`);
 await client.query("ALTER TABLE societ_v2_weighings ADD COLUMN IF NOT EXISTS route_id text GENERATED ALWAYS AS (payload->>'routeId') STORED");
 await client.query("ALTER TABLE societ_v2_batches ADD COLUMN IF NOT EXISTS source_weighing_id text GENERATED ALWAYS AS (payload->>'sourceWeighingId') STORED");
 for(const [name,tableName,column,target] of [['societ_weigh_route_fk','societ_v2_weighings','route_id','societ_v2_routes'],['societ_batch_weigh_fk','societ_v2_batches','source_weighing_id','societ_v2_weighings']]){
  await client.query("DO $migration$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='"+name+"' AND conrelid='"+tableName+"'::regclass) THEN ALTER TABLE "+tableName+" ADD CONSTRAINT "+name+" FOREIGN KEY(tenant_id,"+column+") REFERENCES "+target+"(tenant_id,id) DEFERRABLE INITIALLY DEFERRED; END IF; END; $migration$");
 }
 await client.query('CREATE UNIQUE INDEX IF NOT EXISTS societ_weigh_route_unique ON societ_v2_weighings(tenant_id,route_id) WHERE route_id IS NOT NULL');
 await client.query('CREATE INDEX IF NOT EXISTS societ_batch_source_idx ON societ_v2_batches(tenant_id,source_weighing_id)');
 await client.query('CREATE INDEX IF NOT EXISTS societ_route_stops_pickup_idx ON societ_v3_route_stops(tenant_id,pickup_id)');
 await client.query("CREATE UNIQUE INDEX IF NOT EXISTS societ_pickup_active_unique ON societ_v2_pickups(tenant_id,household_id,(payload->>'wasteType')) WHERE payload->>'status' NOT IN ('COLLECTED','DELIVERED_TO_TPS','WEIGHED','PROCESSED','CANCELLED')");
 await client.query("CREATE UNIQUE INDEX IF NOT EXISTS societ_point_pickup_unique ON societ_v2_point_transactions(tenant_id,pickup_id) WHERE pickup_id IS NOT NULL");
 await client.query('CREATE UNIQUE INDEX IF NOT EXISTS societ_inventory_material_unique ON societ_v2_inventory(tenant_id,material_code)');
 await client.query(`CREATE TABLE IF NOT EXISTS societ_sale_allocations (
   tenant_id varchar(64) NOT NULL, sale_id text NOT NULL, deposit_id text NOT NULL,
   weight_grams bigint NOT NULL CHECK(weight_grams>0), cost_rp bigint NOT NULL CHECK(cost_rp>=0),
   PRIMARY KEY(tenant_id,sale_id,deposit_id),
   FOREIGN KEY(tenant_id,sale_id) REFERENCES societ_v2_sales(tenant_id,id) DEFERRABLE INITIALLY DEFERRED,
   FOREIGN KEY(tenant_id,deposit_id) REFERENCES societ_v2_bank_transactions(tenant_id,id) DEFERRABLE INITIALLY DEFERRED
 )`);
 await client.query(`CREATE TABLE IF NOT EXISTS societ_residue_allocations (
   tenant_id varchar(64) NOT NULL, transfer_id text NOT NULL, source_key text NOT NULL,
   weighing_id text, batch_id text, weight_grams bigint NOT NULL CHECK(weight_grams>0),
   PRIMARY KEY(tenant_id,transfer_id,source_key),
   CHECK ((weighing_id IS NOT NULL AND batch_id IS NULL AND source_key='weighing:'||weighing_id)
      OR (batch_id IS NOT NULL AND weighing_id IS NULL AND source_key='batch:'||batch_id)),
   FOREIGN KEY(tenant_id,transfer_id) REFERENCES societ_v2_residue_transfers(tenant_id,id) DEFERRABLE INITIALLY DEFERRED,
   FOREIGN KEY(tenant_id,weighing_id) REFERENCES societ_v2_weighings(tenant_id,id) DEFERRABLE INITIALLY DEFERRED,
   FOREIGN KEY(tenant_id,batch_id) REFERENCES societ_v2_batches(tenant_id,id) DEFERRABLE INITIALLY DEFERRED
 )`);
 await client.query("CREATE UNIQUE INDEX IF NOT EXISTS societ_pending_price_unique ON societ_v2_price_changes(tenant_id,material_id) WHERE payload->>'status'='PENDING'");
 await client.query("CREATE UNIQUE INDEX IF NOT EXISTS societ_active_maintenance_unique ON societ_v2_maintenance_records(tenant_id,vehicle_id) WHERE payload->>'status'='IN_PROGRESS'");
 await client.query("ALTER TABLE societ_v2_cashflow ADD COLUMN IF NOT EXISTS reversal_of text GENERATED ALWAYS AS (payload->>'reversalOf') STORED");
 await client.query("DO $migration$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='societ_cash_reversal_fk' AND conrelid='societ_v2_cashflow'::regclass) THEN ALTER TABLE societ_v2_cashflow ADD CONSTRAINT societ_cash_reversal_fk FOREIGN KEY(tenant_id,reversal_of) REFERENCES societ_v2_cashflow(tenant_id,id) DEFERRABLE INITIALLY DEFERRED; END IF; END; $migration$");
 await client.query("CREATE UNIQUE INDEX IF NOT EXISTS societ_opening_review_once ON societ_v2_opening_reviews(tenant_id,household_id) WHERE payload->>'status' IN ('PENDING','APPROVED')");
 await client.query("CREATE UNIQUE INDEX IF NOT EXISTS societ_reward_opening_review_once ON societ_v2_reward_opening_reviews(tenant_id,reward_id) WHERE payload->>'status' IN ('PENDING','APPROVED')");
 await client.query("CREATE UNIQUE INDEX IF NOT EXISTS societ_historical_review_once ON societ_v2_historical_reviews(tenant_id,(payload->>'kind'),(payload->>'targetId')) WHERE payload->>'status' IN ('PENDING','APPROVED')");
 await client.query('CREATE UNIQUE INDEX IF NOT EXISTS societ_cash_reversal_once ON societ_v2_cashflow(tenant_id,reversal_of) WHERE reversal_of IS NOT NULL');
 await client.query("CREATE UNIQUE INDEX IF NOT EXISTS societ_reward_redemption_movement_once ON societ_v2_reward_movements(tenant_id,redemption_id,(payload->>'kind')) WHERE redemption_id IS NOT NULL");
 await client.query('CREATE INDEX IF NOT EXISTS societ_pickup_evidence_idx ON societ_v2_pickup_evidence(tenant_id,pickup_id)');
 await client.query('ALTER TABLE societ_sale_allocations ADD COLUMN IF NOT EXISTS allocation_order integer NOT NULL DEFAULT 0 CHECK(allocation_order>=0)');
 await client.query('ALTER TABLE societ_residue_allocations ADD COLUMN IF NOT EXISTS allocation_order integer NOT NULL DEFAULT 0 CHECK(allocation_order>=0)');
 await client.query('CREATE INDEX IF NOT EXISTS societ_sale_alloc_deposit_idx ON societ_sale_allocations(tenant_id,deposit_id)');
 await client.query('CREATE INDEX IF NOT EXISTS societ_residue_alloc_source_idx ON societ_residue_allocations(tenant_id,source_key)');
 await client.query(`CREATE TABLE IF NOT EXISTS societ_batch_inputs (
   tenant_id varchar(64) NOT NULL, batch_id text NOT NULL, weighing_id text NOT NULL,
   input_kg numeric NOT NULL CHECK(input_kg>0),
   PRIMARY KEY(tenant_id,batch_id,weighing_id),
   FOREIGN KEY(tenant_id,batch_id) REFERENCES societ_v2_batches(tenant_id,id) DEFERRABLE INITIALLY DEFERRED,
   FOREIGN KEY(tenant_id,weighing_id) REFERENCES societ_v2_weighings(tenant_id,id) DEFERRABLE INITIALLY DEFERRED
 )`);
 await client.query('CREATE INDEX IF NOT EXISTS societ_batch_inputs_weighing_idx ON societ_batch_inputs(tenant_id,weighing_id)');
 await migrateNormalizedFields(client);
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
  if(entry[0]==='routes')for(const row of rows){const {stops:_,...payload}=row.payload;row.payload=payload as Entity;}
  if(entry[0]==='materialSales'||entry[0]==='residueTransfers')for(const row of rows){const {allocations,...payload}=row.payload;row.payload={...payload,allocationRecorded:Array.isArray(allocations)} as Entity;}
  if(entry[0]==='batches')for(const row of rows){const {sourceInputs,...payload}=row.payload;row.payload=Array.isArray(sourceInputs)?{...payload,sourceInputsRecorded:true} as Entity:payload as Entity;}
  await client.query('INSERT INTO '+name+' (tenant_id,id,ordinal,payload) SELECT $1,id,ordinal,payload FROM jsonb_to_recordset($2::jsonb) AS x(id text,ordinal integer,payload jsonb) ON CONFLICT(tenant_id,id) DO UPDATE SET ordinal=EXCLUDED.ordinal,payload=EXCLUDED.payload WHERE ('+name+'.ordinal,'+name+'.payload) IS DISTINCT FROM (EXCLUDED.ordinal,EXCLUDED.payload)',[tenant,JSON.stringify(rows)]);
  await client.query('DELETE FROM '+name+' WHERE tenant_id=$1 AND NOT(id=ANY($2::text[]))',[tenant,rows.map(r=>r.id)]);
  await saveNormalizedRows(client,tenant,entry[1],rows.map(r=>r.payload));
 }
 const batchInputs=rowsFor(state,collections.find(e=>e[0]==='batches')!).flatMap(row=>{
  if(!Array.isArray(row.payload.sourceInputs))return [];
  return (row.payload.sourceInputs as Array<{weighingId:string;inputKg:number}>).map(i=>({batch_id:row.id,weighing_id:i.weighingId,input_kg:i.inputKg}));
 });
 await client.query(`INSERT INTO societ_batch_inputs(tenant_id,batch_id,weighing_id,input_kg)
 SELECT $1,batch_id,weighing_id,input_kg FROM jsonb_to_recordset($2::jsonb) AS x(batch_id text,weighing_id text,input_kg numeric)
 ON CONFLICT(tenant_id,batch_id,weighing_id) DO UPDATE SET input_kg=EXCLUDED.input_kg
 WHERE societ_batch_inputs.input_kg IS DISTINCT FROM EXCLUDED.input_kg`,[tenant,JSON.stringify(batchInputs)]);
 await client.query(`DELETE FROM societ_batch_inputs bi WHERE tenant_id=$1 AND NOT EXISTS(SELECT 1 FROM jsonb_to_recordset($2::jsonb) AS x(batch_id text,weighing_id text) WHERE (bi.batch_id,bi.weighing_id)=(x.batch_id,x.weighing_id))`,[tenant,JSON.stringify(batchInputs)]);
 const stops=rowsFor(state,collections.find(e=>e[0]==='routes')!).flatMap(row=>{
  if(!Array.isArray(row.payload.stops))throw new Error('Invalid route stops');
  return row.payload.stops.map(s=>{
   if(s.routeId!==row.id)throw new Error('Invalid route reference');
   return {id:s.id,route_id:row.id,household_id:s.householdId,pickup_id:s.pickupRequestId,sequence:s.sequence,status:s.status,payload:s};
  });
 });
 await client.query(`INSERT INTO societ_v3_route_stops(tenant_id,id,route_id,household_id,pickup_id,sequence,status,payload)
 SELECT $1,id,route_id,household_id,pickup_id,sequence,status,payload
 FROM jsonb_to_recordset($2::jsonb) AS x(id text,route_id text,household_id text,pickup_id text,sequence integer,status text,payload jsonb)
 ON CONFLICT(tenant_id,id) DO UPDATE SET route_id=EXCLUDED.route_id,household_id=EXCLUDED.household_id,pickup_id=EXCLUDED.pickup_id,sequence=EXCLUDED.sequence,status=EXCLUDED.status,payload=EXCLUDED.payload`,[tenant,JSON.stringify(stops)]);
 await client.query('DELETE FROM societ_v3_route_stops WHERE tenant_id=$1 AND NOT(id=ANY($2::text[]))',[tenant,stops.map(s=>s.id)]);
 await saveNormalizedRows(client,tenant,'route_stops',stops.map(s=>s.payload));
 // Canonical allocation relations. JSON payload stores only whether a source record exists.
 const saleAllocations=rowsFor(state,collections.find(e=>e[0]==='materialSales')!).flatMap(row=>{
  if(!Array.isArray(row.payload.allocations))return [];
  return row.payload.allocations.map((a,allocation_order)=>({sale_id:row.id,deposit_id:a.sourceId,weight_grams:grams(a.weightKg),cost_rp:a.costRp,allocation_order}));
 });
 const residueAllocations=rowsFor(state,collections.find(e=>e[0]==='residueTransfers')!).flatMap(row=>{
  if(!Array.isArray(row.payload.allocations))return [];
  return row.payload.allocations.map((a,allocation_order)=>({allocation_order,transfer_id:row.id,source_key:a.sourceId,weighing_id:String(a.sourceId).startsWith('weighing:')?String(a.sourceId).slice(9):null,batch_id:String(a.sourceId).startsWith('batch:')?String(a.sourceId).slice(6):null,weight_grams:grams(a.weightKg)}));
 });
 await client.query(`INSERT INTO societ_sale_allocations(tenant_id,sale_id,deposit_id,weight_grams,cost_rp,allocation_order)
 SELECT $1,sale_id,deposit_id,weight_grams,cost_rp,allocation_order FROM jsonb_to_recordset($2::jsonb) AS x(sale_id text,deposit_id text,weight_grams bigint,cost_rp bigint,allocation_order integer)
 ON CONFLICT(tenant_id,sale_id,deposit_id) DO UPDATE SET weight_grams=EXCLUDED.weight_grams,cost_rp=EXCLUDED.cost_rp,allocation_order=EXCLUDED.allocation_order
 WHERE (societ_sale_allocations.weight_grams,societ_sale_allocations.cost_rp,societ_sale_allocations.allocation_order) IS DISTINCT FROM (EXCLUDED.weight_grams,EXCLUDED.cost_rp,EXCLUDED.allocation_order)`,[tenant,JSON.stringify(saleAllocations)]);
 await client.query(`DELETE FROM societ_sale_allocations a WHERE tenant_id=$1 AND NOT EXISTS(SELECT 1 FROM jsonb_to_recordset($2::jsonb) AS x(sale_id text,deposit_id text) WHERE (a.sale_id,a.deposit_id)=(x.sale_id,x.deposit_id))`,[tenant,JSON.stringify(saleAllocations)]);
 await client.query(`INSERT INTO societ_residue_allocations(tenant_id,transfer_id,source_key,weighing_id,batch_id,weight_grams,allocation_order)
 SELECT $1,transfer_id,source_key,weighing_id,batch_id,weight_grams,allocation_order FROM jsonb_to_recordset($2::jsonb) AS x(transfer_id text,source_key text,weighing_id text,batch_id text,weight_grams bigint,allocation_order integer)
 ON CONFLICT(tenant_id,transfer_id,source_key) DO UPDATE SET weight_grams=EXCLUDED.weight_grams,allocation_order=EXCLUDED.allocation_order
 WHERE (societ_residue_allocations.weight_grams,societ_residue_allocations.allocation_order) IS DISTINCT FROM (EXCLUDED.weight_grams,EXCLUDED.allocation_order)`,[tenant,JSON.stringify(residueAllocations)]);
 await client.query(`DELETE FROM societ_residue_allocations a WHERE tenant_id=$1 AND NOT EXISTS(SELECT 1 FROM jsonb_to_recordset($2::jsonb) AS x(transfer_id text,source_key text) WHERE (a.transfer_id,a.source_key)=(x.transfer_id,x.source_key))`,[tenant,JSON.stringify(residueAllocations)]);
 // The original tenant row remains the lock and migration marker, no duplicate entity data.
 await client.query('UPDATE societ_tenant_state SET state=$2::jsonb,entity_version=7,updated_at=now() WHERE tenant_id=$1',[tenant,JSON.stringify({processedIdempotencyKeys:state.processedIdempotencyKeys??[]})]);
}
export async function loadEntities(client:pg.PoolClient,tenant:string,row:{entity_version:number;state:Record<string,unknown>}){
 if(row.entity_version===0){
  // Existing snapshot is migrated under the same lock/transaction. Failure rolls back everything.
  const repo=Tps3rDatabaseRepository.fromState(row.state);
  await saveEntities(client,tenant,repo.exportState());
  return repo;
 }
 if(![2,3,4,5,6,7].includes(row.entity_version))throw new Error('Unsupported entity store version');
 const state:Record<string,unknown>={processedIdempotencyKeys:row.state.processedIdempotencyKeys??[]};
 for(const [key,name,isMap] of collections){
  const rows=row.entity_version>=7?await loadNormalizedRows(client,tenant,name):(await client.query('SELECT id,payload FROM '+table(name)+' WHERE tenant_id=$1 ORDER BY ordinal,id',[tenant])).rows.map(r=>r.payload);
  state[key]=rows.map(r=>isMap?[r.id,r]:r);
 }
 if(row.entity_version>=3){
  const rows=row.entity_version>=7?await loadNormalizedRows(client,tenant,'route_stops'):(await client.query('SELECT payload FROM societ_v3_route_stops WHERE tenant_id=$1 ORDER BY sequence,id',[tenant])).rows.map(r=>r.payload);
  const grouped=new Map<string,unknown[]>();
  for(const stop of rows){const routeId=String(stop.routeId);const list=grouped.get(routeId)||[];list.push(stop);grouped.set(routeId,list);}
  for(const [id,payload] of state.routes as [string,Record<string,unknown>][])payload.stops=grouped.get(id)||[];
 }
 if(row.entity_version>=5){
  const sales=await client.query('SELECT sale_id,deposit_id,weight_grams,cost_rp FROM societ_sale_allocations WHERE tenant_id=$1 ORDER BY allocation_order,deposit_id',[tenant]);
  const residues=await client.query('SELECT transfer_id,source_key,weight_grams FROM societ_residue_allocations WHERE tenant_id=$1 ORDER BY allocation_order,source_key',[tenant]);
  const batchInputRows=await client.query('SELECT batch_id,weighing_id,input_kg FROM societ_batch_inputs WHERE tenant_id=$1 ORDER BY batch_id,weighing_id',[tenant]);
  const groupedSales=new Map<string,{sourceId:string;weightKg:number;costRp:number}[]>();
  const groupedResidue=new Map<string,{sourceId:string;weightKg:number}[]>();
  const groupedBatchInputs=new Map<string,{weighingId:string;inputKg:number}[]>();
  for(const x of sales.rows){const list=groupedSales.get(x.sale_id)||[];list.push({sourceId:x.deposit_id,weightKg:Number(x.weight_grams)/1000,costRp:Number(x.cost_rp)});groupedSales.set(x.sale_id,list);}
  for(const x of residues.rows){const list=groupedResidue.get(x.transfer_id)||[];list.push({sourceId:x.source_key,weightKg:Number(x.weight_grams)/1000});groupedResidue.set(x.transfer_id,list);}
  for(const x of batchInputRows.rows){const list=groupedBatchInputs.get(x.batch_id)||[];list.push({weighingId:x.weighing_id,inputKg:Number(x.input_kg)});groupedBatchInputs.set(x.batch_id,list);}
  for(const [,payload] of state.batches as [string,Record<string,unknown>][]){if(payload.sourceInputsRecorded===true){payload.sourceInputs=groupedBatchInputs.get(String(payload.id))||[];delete payload.sourceInputsRecorded;}}
  for(const x of state.materialSales as Entity[]){if(x.allocationRecorded===true){const list=groupedSales.get(x.id)||[];if(list.reduce((n,a)=>n+grams(a.weightKg),0)!==grams(Number(x.weightKg))||list.reduce((n,a)=>n+a.costRp,0)!==Number(x.cogsRp))throw new Error('Sale allocation mismatch');x.allocations=list;}else if(groupedSales.has(x.id))throw new Error('Unexpected sale allocation');delete x.allocationRecorded;}
  for(const x of state.residueTransfers as Entity[]){if(x.allocationRecorded===true){const list=groupedResidue.get(x.id)||[];if(list.reduce((n,a)=>n+grams(a.weightKg),0)!==grams(Number(x.weightKg)))throw new Error('Residue allocation mismatch');x.allocations=list;}else if(groupedResidue.has(x.id))throw new Error('Unexpected residue allocation');delete x.allocationRecorded;}
 }
 const repo=Tps3rDatabaseRepository.fromState(state);
 if(row.entity_version<7)await saveEntities(client,tenant,repo.exportState());
 return repo;
}
