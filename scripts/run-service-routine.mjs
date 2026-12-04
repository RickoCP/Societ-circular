// Run from an external scheduler; credentials must come from secrets, never the repository.
import {createHash} from 'node:crypto';
const {SOCIET_BASE_URL,SOCIET_ROUTINE_EMAIL,SOCIET_ROUTINE_PASSWORD,SOCIET_RECYCLABLE_WEEKDAY}=process.env;
const day=Number(SOCIET_RECYCLABLE_WEEKDAY);
if(!SOCIET_BASE_URL||!SOCIET_ROUTINE_EMAIL||!SOCIET_ROUTINE_PASSWORD||!Number.isInteger(day)||day<1||day>7)throw new Error('Required service routine configuration missing');
const base=new URL(SOCIET_BASE_URL);
if(base.protocol!=='https:'&&!(base.protocol==='http:'&&['localhost','127.0.0.1'].includes(base.hostname)))throw new Error('HTTPS required outside localhost');
const root=base.origin+'/api';
async function request(path,body,token,key){
 const r=await fetch(root+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(key?{'Idempotency-Key':key}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 if(!r.ok)throw new Error('Routine endpoint failed with HTTP '+r.status);
 return r.json();
}
const {token,user}=await request('/auth/login',{email:SOCIET_ROUTINE_EMAIL,password:SOCIET_ROUTINE_PASSWORD});
try{
 if(!['TPS_MANAGER','SUPER_ADMIN'].includes(user.role))throw new Error('Routine account must be a tenant manager');
 const date=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'});
 const key=createHash('sha256').update('service-routine:'+user.tenantId+':'+date+':'+day).digest('hex');
 const result=await request('/operations/routine',{weeklyDay:day},token,key);
 console.log(JSON.stringify({date:result.date,scheduled:result.scheduled,invoicesCreated:result.invoicesCreated}));
}finally{await request('/auth/logout',undefined,token).catch(()=>{});}
