import type pg from 'pg';
import {Router} from 'express';
import {createHash} from 'node:crypto';
import webpush from 'web-push';
import {databasePool} from '../db/pool.ts';
import {isDemoMode,type AuthenticatedRequest} from './authMiddleware.ts';
import {loadEntities} from '../db/entityStore.ts';
import {buildWorkspace} from './workspace.ts';
import {buildAlerts,type AlertRow} from '../domain/operationalAlerts.ts';
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const defaultHosts=['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com','wns.windows.com'];
export function validSubscription(input:unknown){
 const x=input as {endpoint?:unknown;keys?:{p256dh?:unknown;auth?:unknown}};
 if(!x||typeof x.endpoint!=='string'||x.endpoint.length>2000||typeof x.keys?.p256dh!=='string'||typeof x.keys.auth!=='string')throw new Error('Subscription tidak valid');
 const u=new URL(x.endpoint);const hosts=(process.env.SOCIET_PUSH_HOSTS||defaultHosts.join(',')).split(',').map(v=>v.trim());
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||!hosts.some(h=>u.hostname===h))throw new Error('Provider push tidak diizinkan');
 if(!/^[A-Za-z0-9_-]+$/.test(x.keys.p256dh)||!/^[A-Za-z0-9_-]+$/.test(x.keys.auth)||Buffer.from(x.keys.p256dh,'base64url').length!==65||Buffer.from(x.keys.auth,'base64url').length!==16)throw new Error('Kunci subscription tidak valid');
 return {endpoint:u.href,keys:{p256dh:x.keys.p256dh,auth:x.keys.auth}};
}
export async function initPushStore(c:pg.PoolClient){
 await c.query(`CREATE TABLE IF NOT EXISTS societ_push_subscriptions(tenant_id varchar(64) NOT NULL,actor_id varchar(64) NOT NULL,endpoint_hash text NOT NULL,endpoint text NOT NULL,p256dh text NOT NULL,auth text NOT NULL,created_at timestamptz DEFAULT now(),PRIMARY KEY(tenant_id,actor_id,endpoint_hash),UNIQUE(endpoint_hash),FOREIGN KEY(tenant_id,actor_id) REFERENCES societ_accounts(tenant_id,id) ON DELETE CASCADE)`);
 await c.query('ALTER TABLE societ_push_subscriptions ADD COLUMN IF NOT EXISTS last_checked timestamptz');
 await c.query(`CREATE TABLE IF NOT EXISTS societ_push_delivery(tenant_id varchar(64) NOT NULL,actor_id varchar(64) NOT NULL,endpoint_hash text NOT NULL,digest_key text NOT NULL,status text NOT NULL CHECK(status IN ('PENDING','SENT','FAILED')),attempts integer NOT NULL DEFAULT 0,next_attempt timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(tenant_id,actor_id,endpoint_hash,digest_key),FOREIGN KEY(tenant_id,actor_id,endpoint_hash) REFERENCES societ_push_subscriptions(tenant_id,actor_id,endpoint_hash) ON DELETE CASCADE)`);
}
function configured(){return !!(process.env.SOCIET_VAPID_PUBLIC_KEY&&process.env.SOCIET_VAPID_PRIVATE_KEY&&process.env.SOCIET_VAPID_SUBJECT);}
export const pushRouter=Router();
pushRouter.get('/config',(_req,res)=>res.json({enabled:!isDemoMode()&&configured(),publicKey:!isDemoMode()&&configured()?process.env.SOCIET_VAPID_PUBLIC_KEY:null}));
pushRouter.post('/subscribe',async(req:AuthenticatedRequest,res)=>{
 if(isDemoMode()||!configured()){res.status(503).json({error:'Push belum dikonfigurasi'});return;}
 try{const s=validSubscription(req.body),u=req.user!,p=databasePool();
 const r=await p.query(`INSERT INTO societ_push_subscriptions(tenant_id,actor_id,endpoint_hash,endpoint,p256dh,auth) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(endpoint_hash) DO UPDATE SET p256dh=EXCLUDED.p256dh,auth=EXCLUDED.auth WHERE societ_push_subscriptions.tenant_id=EXCLUDED.tenant_id AND societ_push_subscriptions.actor_id=EXCLUDED.actor_id RETURNING endpoint_hash`,[u.tenantId,u.id,hash(s.endpoint),s.endpoint,s.keys.p256dh,s.keys.auth]);
 if(!r.rowCount){res.status(409).json({error:'Perangkat sudah berlangganan untuk akun berbeda; nonaktifkan sebelumnya'});return;}res.status(201).json({ok:true});
 }catch{res.status(400).json({error:'Subscription tidak dapat disimpan'});}
});
pushRouter.post('/unsubscribe',async(req:AuthenticatedRequest,res)=>{
 if(isDemoMode()){res.status(503).json({error:'Push tidak aktif'});return;}
 try{if(typeof req.body?.endpoint!=='string'||req.body.endpoint.length>2000)throw new Error();const u=req.user!;await databasePool().query('DELETE FROM societ_push_subscriptions WHERE tenant_id=$1 AND actor_id=$2 AND endpoint_hash=$3',[u.tenantId,u.id,hash(req.body.endpoint)]);res.json({ok:true});}catch{res.status(400).json({error:'Subscription tidak dapat dihapus'});}
});
export async function runPushWorker(){
 if(isDemoMode()||!configured())throw new Error('Push belum dikonfigurasi');
 webpush.setVapidDetails(process.env.SOCIET_VAPID_SUBJECT!,process.env.SOCIET_VAPID_PUBLIC_KEY!,process.env.SOCIET_VAPID_PRIVATE_KEY!);
 const pool=databasePool(),subs=await pool.query(`SELECT s.*,a.name,a.role,a.household_id AS "householdId",a.collector_id AS "collectorId" FROM societ_push_subscriptions s JOIN societ_accounts a ON (a.tenant_id,a.id)=(s.tenant_id,s.actor_id) WHERE a.active ORDER BY s.last_checked NULLS FIRST,s.created_at LIMIT 500`);
 let sent=0,failed=0;
 for(const s of subs.rows){
  await pool.query('UPDATE societ_push_subscriptions SET last_checked=now() WHERE tenant_id=$1 AND actor_id=$2 AND endpoint_hash=$3',[s.tenant_id,s.actor_id,s.endpoint_hash]);
  const c=await pool.connect();let key='';
  try{
   await c.query('BEGIN');
   const t=await c.query('SELECT state,entity_version FROM societ_tenant_state WHERE tenant_id=$1 FOR UPDATE',[s.tenant_id]);
   if(!t.rowCount){await c.query('ROLLBACK');continue;}
   const repo=await loadEntities(c,s.tenant_id,t.rows[0]);
   if(s.householdId&&!repo.getHouseholdById(s.householdId)?.active||s.collectorId&&!repo.getCollectors().some(x=>x.id===s.collectorId&&x.active)){await c.query('ROLLBACK');continue;}
   const data=buildWorkspace(repo,{id:s.actor_id,tenantId:s.tenant_id,name:s.name,role:s.role,householdId:s.householdId,collectorId:s.collectorId}).data;
   const alerts=buildAlerts(data as Record<string,AlertRow[]>);
   if(!alerts.length){await c.query('COMMIT');continue;}
   key=hash(new Date().toISOString().slice(0,10)+JSON.stringify(alerts.map(a=>[a.id,a.severity]).sort()));
   await c.query(`INSERT INTO societ_push_delivery(tenant_id,actor_id,endpoint_hash,digest_key,status) VALUES($1,$2,$3,$4,'PENDING') ON CONFLICT DO NOTHING`,[s.tenant_id,s.actor_id,s.endpoint_hash,key]);
   const claim=await c.query(`UPDATE societ_push_delivery SET attempts=attempts+1,next_attempt=now()+interval '15 minutes' WHERE tenant_id=$1 AND actor_id=$2 AND endpoint_hash=$3 AND digest_key=$4 AND status<>'SENT' AND attempts<4 AND next_attempt<=now() RETURNING attempts`,[s.tenant_id,s.actor_id,s.endpoint_hash,key]);
   await c.query('COMMIT');if(!claim.rowCount)key='';
  }catch{await c.query('ROLLBACK').catch(()=>{});failed++;key='';}finally{c.release();}
  if(!key)continue;
  const params=[s.tenant_id,s.actor_id,s.endpoint_hash,key];
  try{
   const current=await pool.query('SELECT 1 FROM societ_push_subscriptions s JOIN societ_accounts a ON (a.tenant_id,a.id)=(s.tenant_id,s.actor_id) WHERE s.tenant_id=$1 AND s.actor_id=$2 AND s.endpoint_hash=$3 AND a.active',params.slice(0,3));if(!current.rowCount)continue;
   await webpush.sendNotification(validSubscription({endpoint:s.endpoint,keys:{p256dh:s.p256dh,auth:s.auth}}),JSON.stringify({title:'SocieT Circular',body:'Ada pembaruan layanan. Masuk untuk melihat detail.',url:'/'}),{TTL:900,timeout:10000});
   await pool.query("UPDATE societ_push_delivery SET status='SENT' WHERE tenant_id=$1 AND actor_id=$2 AND endpoint_hash=$3 AND digest_key=$4",params);sent++;
  }catch(e){failed++;if([404,410].includes((e as {statusCode?:number}).statusCode||0))await pool.query('DELETE FROM societ_push_subscriptions WHERE tenant_id=$1 AND actor_id=$2 AND endpoint_hash=$3',params.slice(0,3));else await pool.query("UPDATE societ_push_delivery SET status='FAILED' WHERE tenant_id=$1 AND actor_id=$2 AND endpoint_hash=$3 AND digest_key=$4",params);}
 }
 await pool.query("DELETE FROM societ_push_delivery WHERE next_attempt<now()-interval '7 days'");
 return {sent,failed};
}
