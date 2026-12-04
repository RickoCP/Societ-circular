import type { Response, NextFunction } from 'express';
import { createHash } from 'node:crypto';
import { Tps3rDatabaseRepository } from '../db/repository.ts';
import { isDemoMode, type AuthenticatedRequest } from './authMiddleware.ts';
import pg from 'pg';

let pool: pg.Pool | undefined;
const demo = new Tps3rDatabaseRepository();
const emptyState = () => new Tps3rDatabaseRepository(false).exportState();
export async function initPersistence() {
  if (isDemoMode()) return;
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL required in operational mode');
  pool = new pg.Pool({connectionString:process.env.DATABASE_URL, max:8, connectionTimeoutMillis:5000, statement_timeout:10000, idle_in_transaction_session_timeout:15000});
  await pool.query(`CREATE TABLE IF NOT EXISTS societ_tenant_state (
    tenant_id varchar(64) PRIMARY KEY, state jsonb NOT NULL CHECK (jsonb_typeof(state)='object'),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS societ_api_idempotency (
    tenant_id varchar(64) NOT NULL REFERENCES societ_tenant_state(tenant_id), actor_id varchar(64) NOT NULL,
    request_key varchar(128) NOT NULL, fingerprint text NOT NULL, response_code integer NOT NULL,
    response_body jsonb NOT NULL, created_at timestamptz DEFAULT now(),
    PRIMARY KEY (tenant_id,actor_id,request_key)
  )`);
}
export async function checkPersistence() {
  if (isDemoMode()) return 'demo-memory';
  if (!pool) throw new Error('Database not initialized');
  await pool.query('SELECT 1');
  return 'postgresql-tenant-snapshot';
}
// Each write is serialized within its tenant and acknowledged only after commit.
// Reads and writes never load another tenant's state.
export function tenantRepository(req:AuthenticatedRequest,res:Response,next:NextFunction) {
  res.set('Cache-Control','no-store');
  if (!req.user) {res.status(401).json({error:'Autentikasi diperlukan'});return;}
  if (isDemoMode()) {req.repository=demo;next();return;}
  const user=req.user;
  const write=!['GET','HEAD','OPTIONS'].includes(req.method);
  const key=req.get('Idempotency-Key') || '';
  if(write && !/^[a-zA-Z0-9_-]{16,128}$/.test(key)){res.status(400).json({error:'Idempotency-Key wajib untuk perubahan data'});return;}
  const fingerprint=createHash('sha256').update(req.method+' '+req.originalUrl+' '+JSON.stringify(req.body??null)).digest('hex');
  void (async()=>{
    if(!pool) throw new Error('Database unavailable');
    const client=await pool.connect();
    let finalized=false;
    const originalJson=res.json.bind(res);
    async function finish(body:unknown) {
      if(finalized) return;
      finalized=true;
      try {
        if(res.statusCode<400 && write) {
          await client.query('UPDATE societ_tenant_state SET state=$2::jsonb, updated_at=now() WHERE tenant_id=$1',[user.tenantId,JSON.stringify(req.repository!.exportState())]);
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
      await client.query('INSERT INTO societ_tenant_state(tenant_id,state) VALUES($1,$2::jsonb) ON CONFLICT DO NOTHING',[user.tenantId,JSON.stringify(emptyState())]);
      const row=await client.query('SELECT state FROM societ_tenant_state WHERE tenant_id=$1'+(write?' FOR UPDATE':''),[user.tenantId]);
      req.repository=Tps3rDatabaseRepository.fromState(row.rows[0].state);
      if(write){
        const previous=await client.query('SELECT fingerprint,response_code,response_body FROM societ_api_idempotency WHERE tenant_id=$1 AND actor_id=$2 AND request_key=$3',[user.tenantId,user.id,key]);
        if(previous.rowCount){
          const p=previous.rows[0];
          await client.query('COMMIT');finalized=true;client.release();
          if(p.fingerprint!==fingerprint) res.status(409).json({error:'Kunci transaksi telah digunakan untuk permintaan berbeda'});
          else res.status(p.response_code).json(p.response_body);
          return;
        }
      }
      res.json=((body:unknown)=>{void finish(body);return res;}) as Response['json'];
      res.once('close',()=>{if(!finalized){finalized=true;void client.query('ROLLBACK').catch(()=>{}).finally(()=>client.release());}});
      next();
    } catch(e) {
      if(!finalized){finalized=true;await client.query('ROLLBACK').catch(()=>{});client.release();}
      throw e;
    }
  })().catch(()=>{if(!res.headersSent&&!res.destroyed)res.status(503).json({error:'Database tidak tersedia'});});
}
