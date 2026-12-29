import type { Response, NextFunction } from 'express';
import { createHash } from 'node:crypto';
import { Tps3rDatabaseRepository } from '../db/repository.ts';
import { isDemoMode, initOperationalAccounts, type AuthenticatedRequest } from './authMiddleware.ts';
import { databasePool } from '../db/pool.ts';
import { migrateEntityStore, loadEntities, saveEntities } from '../db/entityStore.ts';
import {initPushStore} from './push.ts';
import { initAuthStore } from './accountStore.ts';
import { enforceScope } from './requestPolicy.ts';
import { migrateCarbonStore } from '../carbon/db/migrate.ts';
import { emitCarbonOutbox, assertWeighingNotCarbonFrozen } from '../carbon/db/outboxHook.ts';
const demo = new Tps3rDatabaseRepository();
const emptyState = () => new Tps3rDatabaseRepository(false).exportState();
export async function initPersistence() {
  if (isDemoMode()) return;
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL required in operational mode');
  const pool=databasePool();
  const migration=await pool.connect();
  try {
  await migration.query('BEGIN');
  await migration.query('SELECT pg_advisory_xact_lock(74251023)');
  await migration.query(`CREATE TABLE IF NOT EXISTS societ_tenant_state (
    tenant_id varchar(64) PRIMARY KEY, state jsonb NOT NULL CHECK (jsonb_typeof(state)='object'),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`);
  await migration.query(`CREATE TABLE IF NOT EXISTS societ_api_idempotency (
    tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id), actor_id varchar(64) NOT NULL,
    request_key varchar(128) NOT NULL, fingerprint text NOT NULL, response_code integer NOT NULL,
    response_body jsonb NOT NULL, created_at timestamptz DEFAULT now(),
    PRIMARY KEY (tenant_id,actor_id,request_key)
  )`);
  await migrateEntityStore(migration);
  await initAuthStore(migration);
  await initPushStore(migration);
  await migrateCarbonStore(migration);
  await migration.query('COMMIT');
  } catch(e){await migration.query('ROLLBACK');throw e;} finally{migration.release();}
  await initOperationalAccounts();
}
export async function checkPersistence() {
  if (isDemoMode()) return 'demo-memory';
  await databasePool().query('SELECT 1 FROM societ_tenant_state LIMIT 1');
  return 'postgresql-entity-store-v7';
}
// Each write is serialized within its tenant and acknowledged only after commit.
// Reads and writes never load another tenant's state.
export function tenantRepository(req:AuthenticatedRequest,res:Response,next:NextFunction) {
  res.set('Cache-Control','no-store');
  if (!req.user) {res.status(401).json({error:'Autentikasi diperlukan'});return;}
  if (isDemoMode()) {req.repository=demo;enforceScope(req,res,next);return;}
  const user=req.user;
  const write=!['GET','HEAD','OPTIONS'].includes(req.method);
  const key=req.get('Idempotency-Key') || '';
  if(write && !/^[a-zA-Z0-9_-]{16,128}$/.test(key)){res.status(400).json({error:'Idempotency-Key wajib untuk perubahan data'});return;}
  const fingerprint=createHash('sha256').update(req.method+' '+req.originalUrl+' '+JSON.stringify(req.body??null)).digest('hex');
  void (async()=>{
    const client=await databasePool().connect();
    let finalized=false;
    const originalJson=res.json.bind(res);
    async function finish(body:unknown) {
      if(finalized) return;
      finalized=true;
      try {
        if(res.statusCode<400 && write) {
          await saveEntities(client,user.tenantId,req.repository!.exportState());
          await emitCarbonOutbox(client,user.tenantId,req.method,req.path,body);
          await client.query('INSERT INTO societ_api_idempotency(tenant_id,actor_id,request_key,fingerprint,response_code,response_body) VALUES($1,$2,$3,$4,$5,$6::jsonb)',[user.tenantId,user.id,key,fingerprint,res.statusCode,JSON.stringify(body)]);
        }
        await client.query(res.statusCode<400?'COMMIT':'ROLLBACK');
        if(!res.destroyed) originalJson(body);
      } catch {
        await client.query('ROLLBACK').catch(()=>{});
        if(!res.headersSent&&!res.destroyed) {res.status(503);originalJson({error:'Transaksi tidak dapat dikonfirmasi; ulangi dengan kunci yang sama'});}
      } finally {client.release();}
    }
    try {
      await client.query('BEGIN');
      // Serialize session revocation with an already authorized transaction.
      const authorization=await client.query('SELECT a.id FROM societ_sessions s JOIN societ_accounts a ON (a.tenant_id,a.id)=(s.tenant_id,s.actor_id) WHERE s.token_hash=$1 AND s.expires_at>now() AND a.active AND a.tenant_id=$2 AND a.id=$3 AND a.role=$4 FOR SHARE OF a,s',[req.sessionHash,user.tenantId,user.id,user.role]);
      if(!authorization.rowCount){await client.query('ROLLBACK');finalized=true;client.release();if(!res.destroyed)res.status(401).json({error:'Sesi sudah tidak berlaku'});return;}
      await client.query('INSERT INTO societ_tenant_state(tenant_id,state) VALUES($1,$2::jsonb) ON CONFLICT DO NOTHING',[user.tenantId,JSON.stringify(emptyState())]);
      const row=await client.query('SELECT state,entity_version FROM societ_tenant_state WHERE tenant_id=$1 FOR UPDATE',[user.tenantId]);
      req.repository=await loadEntities(client,user.tenantId,row.rows[0]);
      if(res.destroyed){await client.query('ROLLBACK');finalized=true;client.release();return;}
      res.json=((body:unknown)=>{void finish(body);return res;}) as Response['json'];
      // Check current object ownership even when replaying an old idempotency key.
      let permitted=false;enforceScope(req,res,()=>{permitted=true;});
      if(!permitted||finalized)return;
      if(req.method==='PATCH'&&/^\/tps\/weighing\/[^/]+$/.test(req.path)){
        const weighingId=req.path.split('/')[3];
        try{await assertWeighingNotCarbonFrozen(client,user.tenantId,weighingId);}
        catch(err){await client.query('ROLLBACK');finalized=true;client.release();res.json=originalJson;if(!res.destroyed)res.status(409).json({error:err instanceof Error?err.message:'Penimbangan terkunci pada MRV Carbon'});return;}
      }
      if(write){
        const previous=await client.query('SELECT fingerprint,response_code,response_body FROM societ_api_idempotency WHERE tenant_id=$1 AND actor_id=$2 AND request_key=$3',[user.tenantId,user.id,key]);
        if(previous.rowCount){
          const p=previous.rows[0];
          await client.query('COMMIT');finalized=true;client.release();res.json=originalJson;
          if(!res.destroyed){
            if(p.fingerprint!==fingerprint) res.status(409).json({error:'Kunci transaksi telah digunakan untuk permintaan berbeda'});
            else res.status(p.response_code).json(p.response_body);
          }
          return;
        }
      }
      if(res.destroyed){await client.query('ROLLBACK');finalized=true;client.release();return;}
      res.once('close',()=>{if(!finalized){finalized=true;void client.query('ROLLBACK').catch(()=>{}).finally(()=>client.release());}});
      next();
    } catch(e) {
      if(!finalized){finalized=true;await client.query('ROLLBACK').catch(()=>{});client.release();}
      res.json=originalJson;
      throw e;
    }
  })().catch(()=>{if(!res.headersSent&&!res.destroyed)res.status(503).json({error:'Database tidak tersedia'});});
}
