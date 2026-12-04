import type pg from 'pg';
import {databasePool} from '../db/pool.ts';
import type {Principal} from './authMiddleware.ts';
export interface StoredAccount extends Principal {email:string;passwordHash:string}
export async function initAuthStore(client:pg.PoolClient){
 await client.query(`CREATE TABLE IF NOT EXISTS societ_accounts (
  tenant_id varchar(64) NOT NULL,id varchar(64) NOT NULL,email text NOT NULL UNIQUE,
  name text NOT NULL,role text NOT NULL,household_id text,collector_id text,
  password_hash text NOT NULL,active boolean NOT NULL DEFAULT true,
  PRIMARY KEY(tenant_id,id),
  CHECK(role IN ('SUPER_ADMIN','VILLAGE_ADMIN','TPS_MANAGER','FIELD_COORDINATOR','COLLECTOR','TPS_OPERATOR','WASTE_BANK_OPERATOR','TREASURER','CITIZEN','BUSINESS_PARTNER')),
  CHECK(role NOT IN ('CITIZEN','BUSINESS_PARTNER') OR household_id IS NOT NULL),
  CHECK(role <> 'COLLECTOR' OR collector_id IS NOT NULL)
 )`);
 await client.query(`CREATE TABLE IF NOT EXISTS societ_sessions (
  token_hash char(64) PRIMARY KEY,tenant_id varchar(64) NOT NULL,actor_id varchar(64) NOT NULL,expires_at timestamptz NOT NULL,
  FOREIGN KEY(tenant_id,actor_id) REFERENCES societ_accounts(tenant_id,id) ON DELETE CASCADE
 )`);
 await client.query('CREATE INDEX IF NOT EXISTS societ_sessions_expiry ON societ_sessions(expires_at)');
 await client.query(`CREATE TABLE IF NOT EXISTS societ_login_attempts (
  attempt_key text PRIMARY KEY,count integer NOT NULL,expires_at timestamptz NOT NULL
 )`);
}
const columns='id,name,role,tenant_id AS "tenantId",household_id AS "householdId",collector_id AS "collectorId"';
export async function bootstrapAccounts(accounts:StoredAccount[]){
 const pool=databasePool(),client=await pool.connect();
 try{
  await client.query('BEGIN');
  for(const a of accounts){
   await client.query('INSERT INTO societ_accounts(tenant_id,id,email,name,role,household_id,collector_id,password_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(tenant_id,id) DO NOTHING',[a.tenantId,a.id,a.email,a.name,a.role,a.householdId??null,a.collectorId??null,a.passwordHash]);
  }
  await client.query('COMMIT');
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}
export async function findAccount(email:string):Promise<StoredAccount|undefined>{
 const r=await databasePool().query('SELECT '+columns+',email,password_hash AS "passwordHash" FROM societ_accounts WHERE email=$1 AND active',[email]);
 return r.rows[0];
}
export async function consumeAttempt(key:string){
 const pool=databasePool();
 const r=await pool.query(`INSERT INTO societ_login_attempts(attempt_key,count,expires_at) VALUES($1,1,now()+interval '10 minutes')
 ON CONFLICT(attempt_key) DO UPDATE SET count=CASE WHEN societ_login_attempts.expires_at<=now() THEN 1 ELSE least(11,societ_login_attempts.count+1) END,
 expires_at=CASE WHEN societ_login_attempts.expires_at<=now() THEN now()+interval '10 minutes' ELSE societ_login_attempts.expires_at END RETURNING count`,[key]);
 return r.rows[0].count<=10;
}
export async function saveSession(hash:string,user:Principal,expires:number){
 await databasePool().query('INSERT INTO societ_sessions(token_hash,tenant_id,actor_id,expires_at) VALUES($1,$2,$3,$4)',[hash,user.tenantId,user.id,new Date(expires)]);
}
export async function findSession(hash:string):Promise<Principal|undefined>{
 const r=await databasePool().query('SELECT a.id,a.name,a.role,a.tenant_id AS "tenantId",a.household_id AS "householdId",a.collector_id AS "collectorId" FROM societ_sessions s JOIN societ_accounts a ON (a.tenant_id,a.id)=(s.tenant_id,s.actor_id) WHERE s.token_hash=$1 AND s.expires_at>now() AND a.active',[hash]);
 return r.rows[0];
}
export async function deleteSession(hash:string){await databasePool().query('DELETE FROM societ_sessions WHERE token_hash=$1',[hash]);}
export async function pruneAuth(){const p=databasePool();await p.query('DELETE FROM societ_sessions WHERE expires_at<=now()');await p.query('DELETE FROM societ_login_attempts WHERE expires_at<=now()');}
