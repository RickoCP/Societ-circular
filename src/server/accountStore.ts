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
 await client.query(`CREATE TABLE IF NOT EXISTS societ_account_audit (id bigserial PRIMARY KEY,tenant_id varchar(64) NOT NULL,actor_id varchar(64) NOT NULL,target_id varchar(64) NOT NULL,action text NOT NULL,created_at timestamptz NOT NULL DEFAULT now())`);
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
 const r=await databasePool().query('SELECT '+columns+',email,password_hash AS "passwordHash" FROM societ_accounts WHERE email=$1 AND active AND (household_id IS NULL OR EXISTS(SELECT 1 FROM societ_v2_households h WHERE h.tenant_id=societ_accounts.tenant_id AND h.id=societ_accounts.household_id AND h.payload->>\'active\'=\'true\')) AND (collector_id IS NULL OR EXISTS(SELECT 1 FROM societ_v2_collectors c WHERE c.tenant_id=societ_accounts.tenant_id AND c.id=societ_accounts.collector_id AND c.payload->>\'active\'=\'true\'))',[email]);
 return r.rows[0];
}
export async function consumeAttempt(key:string,limit=10){
 const pool=databasePool();
 const r=await pool.query(`INSERT INTO societ_login_attempts(attempt_key,count,expires_at) VALUES($1,1,now()+interval '10 minutes')
 ON CONFLICT(attempt_key) DO UPDATE SET count=CASE WHEN societ_login_attempts.expires_at<=now() THEN 1 ELSE least($2+1,societ_login_attempts.count+1) END,
 expires_at=CASE WHEN societ_login_attempts.expires_at<=now() THEN now()+interval '10 minutes' ELSE societ_login_attempts.expires_at END RETURNING count`,[key,limit]);
 return r.rows[0].count<=limit;
}
export async function saveSession(hash:string,user:Principal,expires:number,verifiedHash:string){
 const client=await databasePool().connect();
 try{
  await client.query('BEGIN');
  const account=await client.query('SELECT id FROM societ_accounts WHERE tenant_id=$1 AND id=$2 AND active AND password_hash=$3 FOR UPDATE',[user.tenantId,user.id,verifiedHash]);
  if(!account.rowCount){await client.query('ROLLBACK');return false;}
  await client.query('INSERT INTO societ_sessions(token_hash,tenant_id,actor_id,expires_at) VALUES($1,$2,$3,$4)',[hash,user.tenantId,user.id,new Date(expires)]);
  await client.query('COMMIT');return true;
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}
export async function findSession(hash:string):Promise<Principal|undefined>{
 const r=await databasePool().query(`SELECT a.id,a.name,a.role,a.tenant_id AS "tenantId",a.household_id AS "householdId",a.collector_id AS "collectorId" FROM societ_sessions s JOIN societ_accounts a ON (a.tenant_id,a.id)=(s.tenant_id,s.actor_id) WHERE s.token_hash=$1 AND s.expires_at>now() AND a.active AND (a.household_id IS NULL OR EXISTS(SELECT 1 FROM societ_v2_households h WHERE h.tenant_id=a.tenant_id AND h.id=a.household_id AND h.payload->>'active'='true')) AND (a.collector_id IS NULL OR EXISTS(SELECT 1 FROM societ_v2_collectors c WHERE c.tenant_id=a.tenant_id AND c.id=a.collector_id AND c.payload->>'active'='true'))`,[hash]);
 return r.rows[0];
}
export async function deleteSession(hash:string){await databasePool().query('DELETE FROM societ_sessions WHERE token_hash=$1',[hash]);}
export async function pruneAuth(){const p=databasePool();await p.query('DELETE FROM societ_sessions WHERE expires_at<=now()');await p.query('DELETE FROM societ_login_attempts WHERE expires_at<=now()');}

const subordinateRoles=['FIELD_COORDINATOR','COLLECTOR','TPS_OPERATOR','WASTE_BANK_OPERATOR','TREASURER','CITIZEN','BUSINESS_PARTNER'];
export function manageableRoles(actor:Principal):string[]{
 return actor.role==='SUPER_ADMIN'?['VILLAGE_ADMIN','TPS_MANAGER',...subordinateRoles]:actor.role==='TPS_MANAGER'?subordinateRoles:[];
}
export async function listManagedAccounts(actor:Principal){
 const result=await databasePool().query('SELECT '+columns+',email,active FROM societ_accounts WHERE tenant_id=$1 AND role=ANY($2::text[]) ORDER BY name,id',[actor.tenantId,manageableRoles(actor)]);
 return result.rows;
}
export async function createManagedAccount(actor:Principal,input:StoredAccount){
 const client=await databasePool().connect();
 try{
  await client.query('BEGIN');
  if(!manageableRoles(actor).includes(input.role))throw new Error('Role not permitted');
  if(input.householdId){
   const r=await client.query("SELECT payload->>'type' AS type FROM societ_v2_households WHERE tenant_id=$1 AND id=$2 AND payload->>'active'='true' FOR SHARE",[actor.tenantId,input.householdId]);
   if(!r.rowCount||r.rows[0].type!==(input.role==='BUSINESS_PARTNER'?'BUSINESS':'HOUSEHOLD'))throw new Error('Invalid household');
  }
  if(input.collectorId){
   const r=await client.query("SELECT id FROM societ_v2_collectors WHERE tenant_id=$1 AND id=$2 AND payload->>'active'='true' FOR SHARE",[actor.tenantId,input.collectorId]);
   if(!r.rowCount)throw new Error('Invalid collector');
  }
  await client.query('INSERT INTO societ_accounts(tenant_id,id,email,name,role,household_id,collector_id,password_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[actor.tenantId,input.id,input.email,input.name,input.role,input.householdId??null,input.collectorId??null,input.passwordHash]);
  await client.query('INSERT INTO societ_account_audit(tenant_id,actor_id,target_id,action) VALUES($1,$2,$3,$4)',[actor.tenantId,actor.id,input.id,'CREATE_ACCOUNT']);
  await client.query('COMMIT');
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}
export async function changeManagedAccount(actor:Principal,target:string,patch:{active?:boolean;passwordHash?:string}){
 const client=await databasePool().connect();
 try{
  await client.query('BEGIN');
  const result=await client.query('UPDATE societ_accounts SET active=COALESCE($3,active),password_hash=COALESCE($4,password_hash) WHERE tenant_id=$1 AND id=$2 AND role=ANY($5::text[]) AND id<>$6 RETURNING id',[actor.tenantId,target,patch.active??null,patch.passwordHash??null,manageableRoles(actor),actor.id]);
  if(!result.rowCount)throw new Error('Account not manageable');
  await client.query('DELETE FROM societ_sessions WHERE tenant_id=$1 AND actor_id=$2',[actor.tenantId,target]);
  await client.query('INSERT INTO societ_account_audit(tenant_id,actor_id,target_id,action) VALUES($1,$2,$3,$4)',[actor.tenantId,actor.id,target,patch.passwordHash?'RESET_PASSWORD':patch.active?'ENABLE_ACCOUNT':'DISABLE_ACCOUNT']);
  await client.query('COMMIT');
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}
