import {useEffect,useState} from 'react';
import type {FormEvent} from 'react';
type User={id:string;name:string;role:string;tenantId:string;householdId?:string};
type Row=Record<string,unknown>;
const sections=[
 ['Warga','/households','households'],['Penjemputan','/pickups','requests'],['Material','/materials','materials'],
 ['Bank sampah','/waste-bank/transactions','transactions'],['Iuran','/finance/subscriptions','invoices'],['Pengaduan','/complaints','complaints'],
 ['Armada','/vehicles','vehicles'],['Petugas','/collectors','collectors'],['Penimbangan','/tps/weighing','weighings'],
 ['Batch','/tps/batches','batches'],['Residu','/tps/residue-transfer','transfers'],['Pengepul','/offtakers','offtakers'],
 ['Penjualan','/offtakers/sales','sales'],['Kas','/finance/cashflow','cashflow'],['Audit','/audit-logs','auditLogs']
] as const;
export function LivePortal(){
 const [token,setToken]=useState(''),[user,setUser]=useState<User|null>(null);
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[message,setMessage]=useState('');
 const [data,setData]=useState<Record<string,Row[]>>({}),[busy,setBusy]=useState(false);
 const [waste,setWaste]=useState('ORGANIC'),[bags,setBags]=useState(1),[notes,setNotes]=useState('');
 const [complaint,setComplaint]=useState('');
 const [requestKey,setRequestKey]=useState<{signature:string;key:string}|null>(null);
 const request=async(path:string,method='GET',body?:unknown,key?:string)=>{
   const r=await fetch('/api'+path,{method,cache:'no-store',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(key?{'Idempotency-Key':key}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
   const value=await r.json();
   if(r.status===401&&token){setToken('');setUser(null);setData({});}
   if(!r.ok)throw new Error(value.error||'Permintaan gagal');
   return value;
 };
 const refresh=async()=>{
   const results=await Promise.all(sections.map(async ([label,path,key])=>{
     try{const r=await request(path);return [label,Array.isArray(r[key])?r[key]:[]] as const;}catch{return null;}
   }));
   setData(Object.fromEntries(results.filter((x):x is NonNullable<typeof x>=>x!==null)));
 };
 useEffect(()=>{if(token)void refresh();},[token]);
 async function signIn(e:FormEvent){e.preventDefault();setBusy(true);setMessage('');try{
   const r=await request('/auth/login','POST',{email,password});setToken(r.token);setUser(r.user);
 }catch(e){setMessage((e as Error).message);}finally{setPassword('');setBusy(false);}}
 async function mutate(path:string,body:unknown){
   setBusy(true);setMessage('');
   const signature=path+JSON.stringify(body);
   const key=requestKey?.signature===signature?requestKey.key:crypto.randomUUID();
   setRequestKey({signature,key});
   try{await request(path,'POST',body,key);setRequestKey(null);setMessage('Data tersimpan di server.');await refresh();}
   catch(e){setMessage((e as Error).message+' — jika mengulang, gunakan input yang sama.');}
   finally{setBusy(false);}
 }
 const inputClass='border rounded-lg p-3 w-full bg-white text-slate-900';
 const buttonClass='bg-emerald-700 text-white rounded-lg p-3 font-semibold disabled:opacity-50';
 return <main className="min-h-screen bg-slate-100 text-slate-900 p-4 md:p-8"><div className="max-w-4xl mx-auto space-y-4">
 <header><h1 className="text-2xl font-bold">SocieT Circular</h1><p className="text-sm">Portal operasional • data server</p></header>
 {message&&<p role="status" className="bg-white rounded-lg border p-3">{message}</p>}
 {!user?<form onSubmit={signIn} className="bg-white p-5 rounded-xl space-y-3 max-w-md">
 <h2 className="font-bold">Masuk</h2><label className="block">Email<input className={inputClass} type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username"/></label>
 <label className="block">Kata sandi<input className={inputClass} type="password" required value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password"/></label>
 <button disabled={busy} className={buttonClass}>Masuk</button></form>:<>
 <div className="bg-white rounded-xl p-4 flex flex-wrap gap-3 items-center"><div className="flex-1"><strong>{user.name}</strong><p className="text-sm">{user.role}</p></div>
 <button className={buttonClass} disabled={busy} onClick={()=>void refresh()}>Muat ulang</button>
 <button className="border rounded-lg p-3" onClick={async()=>{try{await request('/auth/logout','POST');}finally{setToken('');setUser(null);setData({});setRequestKey(null);}}}>Keluar</button></div>
 {user.householdId&&['CITIZEN','BUSINESS_PARTNER'].includes(user.role)&&<>
 <form className="bg-white rounded-xl p-4 space-y-3" onSubmit={e=>{e.preventDefault();void mutate('/pickups',{householdId:user.householdId,wasteType:waste,bagCount:bags,estVolumeLiters:bags*10,notes});}}>
 <h2 className="font-bold">Laporkan sampah siap diambil</h2><label className="block">Jenis sampah<select className={inputClass} value={waste} onChange={e=>setWaste(e.target.value)}>{['ORGANIC','RECYCLABLE','RESIDUE','B3_SPECIAL'].map(v=><option key={v}>{v}</option>)}</select></label>
 <label className="block">Jumlah kantong<input className={inputClass} type="number" min={1} max={100} required value={bags} onChange={e=>setBags(Number(e.target.value))}/></label>
 <label className="block">Catatan<textarea className={inputClass} value={notes} onChange={e=>setNotes(e.target.value)}/></label><button className={buttonClass} disabled={busy}>Kirim laporan</button></form>
 <form className="bg-white rounded-xl p-4 space-y-3" onSubmit={e=>{e.preventDefault();void mutate('/complaints',{householdId:user.householdId,category:'MISSED_PICKUP',description:complaint});}}>
 <h2 className="font-bold">Pengaduan pengangkutan</h2><label className="block">Keluhan<textarea className={inputClass} required value={complaint} onChange={e=>setComplaint(e.target.value)}/></label><button className={buttonClass} disabled={busy}>Kirim pengaduan</button></form></>}
 {Object.entries(data).map(([label,rows])=><details key={label} className="bg-white rounded-xl p-4"><summary className="font-bold cursor-pointer">{label} ({rows.length})</summary>
 {!rows.length?<p className="text-sm mt-2">Belum ada data.</p>:<div className="space-y-2 mt-3">{rows.slice(0,100).map((r,i)=><article key={String(r.id??i)} className="border rounded-lg p-3 break-words">
 {Object.entries(r).filter(([k,v])=>!['id','householdId','lat','lng','phone'].includes(k)&&v!==null&&typeof v!=='object').map(([k,v])=><p key={k} className="text-sm"><span className="text-slate-500">{k}: </span>{String(v)}</p>)}</article>)}</div>}
 </details>)}
 <p className="text-sm text-slate-600">Portal operasional tahap awal. Modul mutasi lainnya masih memerlukan migrasi UI; mode demo tidak menyimpan data operasional.</p>
 </>}
 </div></main>;
}
