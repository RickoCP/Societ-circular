import type pg from 'pg';
import {normalizedFields} from './normalizedFields.ts';
type Entity={id:string;[key:string]:unknown};
const table=(name:string)=>name==='route_stops'?'societ_v3_route_stops':'societ_v2_'+name;
const column=(key:string)=>'"f_'+key+'"';
const arrays=(name:string)=>Object.entries(normalizedFields[name]).filter(([,type])=>type==='array').map(([key])=>key);
const arrayTable=(name:string,key:string)=>'societ_v7_'+name+'_'+key.toLowerCase();
export async function migrateNormalizedFields(c:pg.PoolClient){
 for(const [name,fields] of Object.entries(normalizedFields)){
  const defs=Object.entries(fields).map(([key,type])=>'ADD COLUMN IF NOT EXISTS '+column(key)+' '+(type==='array'?'boolean':type));
  if(defs.length)await c.query('ALTER TABLE '+table(name)+' '+defs.join(', '));
  for(const key of arrays(name))await c.query('CREATE TABLE IF NOT EXISTS '+arrayTable(name,key)+' (tenant_id varchar(64) NOT NULL,entity_id text NOT NULL,sequence integer NOT NULL CHECK(sequence>=0),value text NOT NULL,PRIMARY KEY(tenant_id,entity_id,sequence),FOREIGN KEY(tenant_id,entity_id) REFERENCES '+table(name)+'(tenant_id,id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED)');
 }
}
// Typed columns and ordered child rows are canonical on V7 reads. Legacy payload stays as a checked mirror for existing constraints/accounts.
export async function saveNormalizedRows(c:pg.PoolClient,tenant:string,name:string,rows:Entity[]){
 const fields=normalizedFields[name];if(!fields)throw new Error('Unknown normalized collection '+name);
 for(const row of rows)for(const key of Object.keys(row))if(key!=='id'&&!Object.hasOwn(fields,key)&&row[key]!==undefined)throw new Error('Unknown entity field '+name+'.'+key);
 const keys=Object.keys(fields);
 const encoded=rows.map(r=>({id:r.id,...Object.fromEntries(keys.map(key=>[key,fields[key]==='array'?Array.isArray(r[key]):r[key]??null]))}));
 if(keys.length){
  const types=keys.map(key=>'"'+key+'" '+(fields[key]==='array'?'boolean':fields[key])).join(',');
  const set=keys.map(key=>column(key)+'=x."'+key+'"').join(',');
  const compare=keys.map(key=>'t.'+column(key)).join(',');
  const values=keys.map(key=>'x."'+key+'"').join(',');
  await c.query('UPDATE '+table(name)+' t SET '+set+' FROM jsonb_to_recordset($2::jsonb) AS x(id text,'+types+') WHERE t.tenant_id=$1 AND t.id=x.id AND ROW('+compare+') IS DISTINCT FROM ROW('+values+')',[tenant,JSON.stringify(encoded)]);
 }
 for(const key of arrays(name)){
  const children=rows.flatMap(r=>(Array.isArray(r[key])?r[key] as string[]:[]).map((value,sequence)=>({entity_id:r.id,sequence,value})));
  const target=arrayTable(name,key);
  await c.query('INSERT INTO '+target+'(tenant_id,entity_id,sequence,value) SELECT $1,entity_id,sequence,value FROM jsonb_to_recordset($2::jsonb) AS x(entity_id text,sequence integer,value text) ON CONFLICT(tenant_id,entity_id,sequence) DO UPDATE SET value=EXCLUDED.value WHERE '+target+'.value IS DISTINCT FROM EXCLUDED.value',[tenant,JSON.stringify(children)]);
  await c.query('DELETE FROM '+target+' t WHERE tenant_id=$1 AND NOT EXISTS(SELECT 1 FROM jsonb_to_recordset($2::jsonb) AS x(entity_id text,sequence integer) WHERE (x.entity_id,x.sequence)=(t.entity_id,t.sequence))',[tenant,JSON.stringify(children)]);
 }
}
export async function loadNormalizedRows(c:pg.PoolClient,tenant:string,name:string){
 const fields=normalizedFields[name],keys=Object.keys(fields);
 const select=keys.map(key=>column(key)+' AS "'+key+'"').join(',');
 const order=name==='route_stops'?'sequence,id':'ordinal,id';
 const result=await c.query('SELECT id,payload'+(select?','+select:'')+' FROM '+table(name)+' WHERE tenant_id=$1 ORDER BY '+order,[tenant]);
 const rows:Entity[]=result.rows.map(r=>{
  const out:Entity={id:r.id};
  for(const key of keys)if(r[key]!==null&&r[key]!==undefined)out[key]=fields[key]==='numeric'?Number(r[key]):fields[key]==='array'?(r[key]?[]:undefined):r[key];
  return out;
 });
 const index=new Map(rows.map(r=>[r.id,r]));
 for(const key of arrays(name)){
  const children=await c.query('SELECT entity_id,sequence,value FROM '+arrayTable(name,key)+' WHERE tenant_id=$1 ORDER BY entity_id,sequence',[tenant]);
  for(const child of children.rows){const row=index.get(child.entity_id);if(!row||!Array.isArray(row[key]))throw new Error('Invalid normalized child');(row[key] as string[]).push(child.value);}
 }
 // Detect out-of-band mirror changes instead of silently discarding legacy data.
 const canonical=(x:unknown):unknown=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v)])):x;
 for(let i=0;i<rows.length;i++)if(JSON.stringify(canonical(rows[i]))!==JSON.stringify(canonical(result.rows[i].payload)))throw new Error('Normalized entity mirror mismatch: '+name+'/'+rows[i].id);
 return rows;
}
