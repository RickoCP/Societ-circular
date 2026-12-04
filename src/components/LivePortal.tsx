import {useEffect,useState,useRef} from 'react';
import {listPending,putPending,removePending,type PendingPickup} from '../services/pickupOutbox';
import type {FormEvent} from 'react';
import {OperationPanel} from './OperationPanel';
import {OperationalMap} from './OperationalMap';
import {pickupId,projectPickups} from '../services/pickupProjection';
type User={id:string;name:string;role:string;tenantId:string;householdId?:string};
type Row=Record<string,unknown>;
class HttpError extends Error {constructor(message:string,public status:number){super(message);}}
const sections=[
 ['Warga','/households','households'],['Penjemputan','/pickups','requests'],['Material','/materials','materials'],
 ['Bank sampah','/waste-bank/transactions','transactions'],['Iuran','/finance/subscriptions','invoices'],['Pengaduan','/complaints','complaints'],
 ['Armada','/vehicles','vehicles'],['Petugas','/collectors','collectors'],['Penimbangan','/tps/weighing','weighings'],
 ['Batch','/tps/batches','batches'],['Residu','/tps/residue-transfer','transfers'],['Pengepul','/offtakers','offtakers'],
 ['Penjualan','/offtakers/sales','sales'],['Kas','/finance/cashflow','cashflow'],['Audit','/audit-logs','auditLogs'],
 ['Reward','/rewards/catalog','catalog'],['Penukaran','/rewards/redemptions','redemptions'],['Green Point','/rewards/points','points'],['Gudang','/inventory','inventory'],['Rute','/routes','routes'],['Akun','/accounts','accounts']
] as const;
export function LivePortal(){
 const [token,setToken]=useState(''),[user,setUser]=useState<User|null>(null);
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[message,setMessage]=useState('');
 const [data,setData]=useState<Record<string,Row[]>>({}),[busy,setBusy]=useState(false);
 const [reconciliation,setReconciliation]=useState<{balanced:boolean;[key:string]:unknown}|null>(null);
 const [waste,setWaste]=useState('ORGANIC'),[bags,setBags]=useState(1),[notes,setNotes]=useState('');
 const [complaint,setComplaint]=useState('');
 const [offlineConsent,setOfflineConsent]=useState(false);
 const [pending,setPending]=useState<PendingPickup[]>([]);
 const [online,setOnline]=useState(navigator.onLine);
 const [lastRefresh,setLastRefresh]=useState<string>('');
 const [refreshErrors,setRefreshErrors]=useState<string[]>([]);
 const [syncing,setSyncing]=useState(false);
 const [tab,setTab]=useState<'overview'|'actions'|'records'>('overview');
 const refreshVersion=useRef(0);
 const sessionRef=useRef('');
 const syncLock=useRef(false);
 const owner=user?user.tenantId+'|'+user.id:'';
 const [requestKey,setRequestKey]=useState<{signature:string;key:string}|null>(null);
 const request=async(path:string,method='GET',body?:unknown,key?:string)=>{
   const r=await fetch('/api'+path,{method,cache:'no-store',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(key?{'Idempotency-Key':key}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
   const value=await r.json();
   if(r.status===401&&token&&sessionRef.current===token){clearSession();}
   if(!r.ok)throw new HttpError(value.error||'Permintaan gagal',r.status);
   return value;
 };
 const refresh=async()=>{
   const version=++refreshVersion.current;
   const results:Array<{label:string;rows?:Row[];denied?:boolean;failed?:boolean}>=[];
   // Limit parallel reads: operational tenant store currently serializes transactions.
   for(let i=0;i<sections.length;i+=4){
     if(sessionRef.current!==token||version!==refreshVersion.current)return;
     results.push(...await Promise.all(sections.slice(i,i+4).map(async ([label,path,key])=>{
       try{const r=await request(path);if(!Array.isArray(r[key]))throw new Error('Invalid response');return {label,rows:r[key] as Row[]};}
       catch(e){return e instanceof HttpError&&e.status===403?{label,denied:true}:{label,failed:true};}
     })));
   }
   if(sessionRef.current===token&&version===refreshVersion.current){
     setData(previous=>{const next={...previous};for(const x of results){if(x.denied)delete next[x.label];else if(x.rows)next[x.label]=x.rows;}return next;});
     setRefreshErrors(results.filter(x=>x.failed).map(x=>x.label));if(!results.some(x=>x.failed))setLastRefresh(new Date().toLocaleString('id-ID'));
   }
 };
 useEffect(()=>{
   const update=()=>setOnline(navigator.onLine);
   window.addEventListener('online',update);window.addEventListener('offline',update);
   return ()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};
 },[]);
 async function syncPending(){
   if(!token||!owner||!navigator.onLine||syncLock.current)return;
   syncLock.current=true;setSyncing(true);
   try{
     const rows=await listPending(owner);
     const blocked=new Set<string>();
     for(const row of rows){
       if(sessionRef.current!==token||!navigator.onLine)break;
       const target=pickupId(row.path);
       if(row.error){if(target)blocked.add(target);continue;}
       if(target&&blocked.has(target)){await putPending({...row,error:'Tindakan sebelumnya ditolak; periksa status server terlebih dahulu'});continue;}
       try{
         const path=row.path||'/pickups';
         if(path!=='/pickups'&&!/^\/pickups\/[A-Za-z0-9_-]+\/(verify|fail|transition)$/.test(path)){await putPending({...row,error:'Jenis antrean tidak diizinkan'});continue;}
         await request(path,'POST',row.body,row.key);
         await removePending(owner,row.key);
       }catch(e){
         if(e instanceof HttpError&&[400,403,404,409,422].includes(e.status)){
           await putPending({...row,error:e.message});if(target)blocked.add(target);
         }else break; // network, authentication expiry or server failure: keep same key
       }
     }
     if(sessionRef.current===token){setPending(await listPending(owner));await refresh();}
   }catch{if(sessionRef.current===token)setMessage('Antrean offline tidak dapat dibaca; periksa penyimpanan browser.');}
   finally{syncLock.current=false;setSyncing(false);}
 }
 useEffect(()=>{
   if(!token||!owner)return;
   void listPending(owner).then(rows=>{if(sessionRef.current===token)setPending(rows);}).catch(()=>{});
   if(online)void syncPending();
 },[token,owner,online]);
 async function submitPickup(body:PendingPickup['body'],path='/pickups'):Promise<boolean>{
   if(!offlineConsent)return mutate(path,body);
   if(busy||syncLock.current||!owner||sessionRef.current!==token)return false;
   setBusy(true);setMessage('');
   try{
     const rows=await listPending(owner);
     if(rows.length>=100)throw new Error('Antrean penuh. Sinkronkan atau hapus laporan yang ditolak.');
     const signature=JSON.stringify(body);
     const target=pickupId(path);
     if(target&&rows.some(r=>pickupId(r.path)===target&&r.error))throw new Error('Selesaikan konflik pickup terlebih dahulu');
     const duplicate=rows.find(r=>!r.error&&(r.path||'/pickups')===path&&JSON.stringify(r.body)===signature);
     if(!duplicate)await putPending({key:crypto.randomUUID(),owner,createdAt:Date.now(),body,path});
     if(sessionRef.current!==token)return false;
     setPending(await listPending(owner));
     setMessage('Laporan masuk antrean lokal. Belum dikonfirmasi server.');
     if(navigator.onLine)await syncPending();
     return true;
   }catch(e){setMessage((e as Error).message+' — laporan belum dikonfirmasi.');return false;}
   finally{setBusy(false);}
 }
 async function signIn(e:FormEvent){e.preventDefault();setBusy(true);setMessage('');try{
   const r=await request('/auth/login','POST',{email,password});sessionRef.current=r.token;setToken(r.token);setUser(r.user);
 }catch(e){setMessage((e as Error).message);}finally{setPassword('');setBusy(false);}}
 async function mutate(path:string,body:unknown,method='POST'):Promise<boolean>{
   if(!navigator.onLine){setMessage('Koneksi dibutuhkan untuk tindakan ini.');return false;}
   if(busy||syncLock.current||sessionRef.current!==token||!token)return false;
   setBusy(true);setMessage('');
   const account=path==='/accounts'||path.startsWith('/accounts/');
   // Do not persist a password or its fingerprint in UI retry state.
   const signature=account?'':method+path+JSON.stringify(body);
   if(!account&&requestKey&&requestKey.signature!==signature){setBusy(false);setMessage('Masih ada transaksi dengan hasil belum pasti. Ulangi input sebelumnya sebelum memulai transaksi lain.');return false;}
   const key=requestKey?.signature===signature?requestKey.key:crypto.randomUUID();
   if(!account)setRequestKey({signature,key});
   try{await request(path,method,method==='DELETE'?undefined:body,account?undefined:key);if(sessionRef.current!==token)return false;setRequestKey(null);setMessage('Data tersimpan di server.');await refresh();return true;}
   catch(e){if(sessionRef.current===token){if(e instanceof HttpError&&[400,403,404,409,422].includes(e.status))setRequestKey(null);setMessage((e as Error).message+(account?'':' — jika mengulang, gunakan input yang sama.'));}return false;}
   finally{setBusy(false);}
 }
 async function actionSubmit(path:string,body:Record<string,unknown>,method:string,offline:boolean){
   if(offline&&method==='POST'&&offlineConsent)return submitPickup(body,path);
   return mutate(path,body,method);
 }
 const displayData=user?.role==='COLLECTOR'?{...data,Penjemputan:projectPickups(data.Penjemputan||[],pending)}:data;
 const clearSession=()=>{sessionRef.current='';refreshVersion.current++;setToken('');setUser(null);setData({});setReconciliation(null);setPending([]);setRequestKey(null);setOfflineConsent(false);setNotes('');setComplaint('');setLastRefresh('');setRefreshErrors([]);setTab('overview');};
 const inputClass='border rounded-lg p-3 w-full bg-white text-slate-900';
 const buttonClass='bg-emerald-700 text-white rounded-lg p-3 font-semibold disabled:opacity-50';
 return <main className="min-h-screen bg-slate-100 text-slate-900 p-4 md:p-8"><div className="max-w-4xl mx-auto space-y-4">
 <header><h1 className="text-2xl font-bold">SocieT Circular</h1><p className="text-sm">Portal operasional • data server</p>{!online&&<p role="status" className="text-amber-800">Offline — hanya laporan pickup dengan izin antrean lokal yang dapat disimpan.</p>}</header>
 {message&&<p role="status" className="bg-white rounded-lg border p-3">{message}</p>}
 {!user?<form onSubmit={signIn} className="bg-white p-5 rounded-xl space-y-3 max-w-md">
 <h2 className="font-bold">Masuk</h2><label className="block">Email<input className={inputClass} type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username"/></label>
 <label className="block">Kata sandi<input className={inputClass} type="password" required value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password"/></label>
 <button disabled={busy} className={buttonClass}>Masuk</button></form>:<>
 <div className="bg-white rounded-xl p-4 flex flex-wrap gap-3 items-center"><div className="flex-1"><strong>{user.name}</strong><p className="text-sm">{user.role}</p></div>
 <button className={buttonClass} disabled={busy||syncing||!online} onClick={()=>void refresh()}>Muat ulang</button>
 <button className="border rounded-lg p-3" onClick={async()=>{try{await request('/auth/logout','POST');}finally{clearSession();}}}>Keluar</button></div>
 <nav aria-label="Navigasi operasional" className="grid grid-cols-3 rounded-xl bg-white p-1 gap-1">{(['overview','actions','records'] as const).map(t=><button key={t} aria-current={tab===t?'page':undefined} className={'rounded-lg p-3 text-sm font-semibold '+(tab===t?'bg-emerald-700 text-white':'text-slate-700')} onClick={()=>setTab(t)}>{t==='overview'?'Ringkasan':t==='actions'?'Tindakan':'Data'}</button>)}</nav>
 <p className="text-xs text-slate-600">{lastRefresh?'Data server diperbarui '+lastRefresh:'Belum ada pembaruan lengkap dari server'}{syncing?' · Sinkronisasi berlangsung':''}</p>
 {refreshErrors.length>0&&<p role="alert" className="bg-amber-50 p-3 rounded-lg text-amber-900">Sebagian data belum berhasil dimuat: {refreshErrors.join(', ')}. Data sebelumnya mungkin sudah tidak aktual.</p>}
 {tab==='overview'&&<OperationalMap households={data.Warga||[]} pickups={data.Penjemputan||[]} role={user.role} />}
 {tab==='actions'&&user.householdId&&['CITIZEN','BUSINESS_PARTNER'].includes(user.role)&&<>
 <form className="bg-white rounded-xl p-4 space-y-3" onSubmit={e=>{e.preventDefault();void submitPickup({householdId:user.householdId,wasteType:waste,bagCount:bags,estVolumeLiters:bags*10,notes});}}>
 <h2 className="font-bold">Laporkan sampah siap diambil</h2><label className="block">Jenis sampah<select className={inputClass} value={waste} onChange={e=>setWaste(e.target.value)}>{['ORGANIC','RECYCLABLE','RESIDUE','B3_SPECIAL'].map(v=><option key={v}>{v}</option>)}</select></label>
 <label className="block">Jumlah kantong<input className={inputClass} type="number" min={1} max={100} required value={bags} onChange={e=>setBags(Number(e.target.value))}/></label>
 <label className="block">Catatan<textarea className={inputClass} value={notes} onChange={e=>setNotes(e.target.value)}/></label><label className="flex gap-2 text-sm items-start"><input type="checkbox" checked={offlineConsent} onChange={e=>setOfflineConsent(e.target.checked)}/> Izinkan antrean offline di perangkat pribadi. Isi laporan disimpan lokal hingga berhasil terkirim; jangan masukkan data sensitif.</label><button className={buttonClass} disabled={busy||(!online&&!offlineConsent)}>Kirim laporan</button></form>

 <form className="bg-white rounded-xl p-4 space-y-3" onSubmit={e=>{e.preventDefault();void mutate('/complaints',{householdId:user.householdId,category:'MISSED_PICKUP',description:complaint});}}>
 <h2 className="font-bold">Pengaduan pengangkutan</h2><label className="block">Keluhan<textarea className={inputClass} required value={complaint} onChange={e=>setComplaint(e.target.value)}/></label><button className={buttonClass} disabled={busy||!online}>Kirim pengaduan</button></form></>}
 {user.role==='COLLECTOR'&&<label className="flex gap-2 bg-white p-4 rounded-xl text-sm"><input type="checkbox" checked={offlineConsent} onChange={e=>setOfflineConsent(e.target.checked)}/> Simpan tindakan pickup sementara pada perangkat pribadi ketika jaringan tidak tersedia.</label>}
  {pending.length>0&&<section className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2"><h2 className="font-bold">Antrean lokal ({pending.length})</h2><p className="text-sm">Belum dikonfirmasi server. Hanya dikirim untuk akun yang sama.</p>{pending.map(row=><div key={row.key} className="border rounded p-2 text-sm">{String(row.body.wasteType||row.body.status||row.body.rating||row.body.reason||'Pickup')} · {row.path&&row.path!=='/pickups'?'Tindakan petugas':String(row.body.bagCount||0)+' kantong'} · {row.error?'Ditolak: '+row.error:'Menunggu sinkronisasi'}{row.error&&<button className="ml-2 underline" onClick={async()=>{await removePending(owner,row.key);setPending(await listPending(owner));}}>Hapus laporan ditolak</button>}</div>)}<button className={buttonClass} disabled={!online||busy||syncing} onClick={()=>void syncPending()}>Sinkronkan</button></section>}
 {['SUPER_ADMIN','TPS_MANAGER','TREASURER'].includes(user.role)&&<section className="bg-white rounded-xl p-4 space-y-2"><h2 className="font-bold">Rekonsiliasi transaksi</h2><button className={buttonClass} disabled={!online||busy} onClick={async()=>{try{const x=await request('/finance/reconciliation');if(sessionRef.current===token)setReconciliation(x.reconciliation);}catch(e){setMessage((e as Error).message);}}}>Periksa saldo dan stok</button>{reconciliation&&<><p role="status" className={reconciliation.balanced?'text-emerald-700':'text-amber-800'}>{reconciliation.balanced?'Tidak ada selisih pada ledger tercatat':'Ditemukan selisih; perlu pemeriksaan saldo awal dan transaksi'}</p><pre className="text-xs overflow-auto max-h-60 whitespace-pre-wrap break-words">{JSON.stringify(reconciliation,null,2)}</pre></>}</section>}
 {tab==='actions'&&<OperationPanel role={user.role} data={displayData} busy={busy||syncing} online={online} consent={offlineConsent} submit={actionSubmit}/>}
 {tab==='records'&&Object.entries(data).map(([label,rows])=><details key={label} className="bg-white rounded-xl p-4"><summary className="font-bold cursor-pointer">{label} ({rows.length})</summary>
 {!rows.length?<p className="text-sm mt-2">Belum ada data.</p>:<div className="space-y-2 mt-3">{rows.map((r,i)=><article key={String(r.id??i)} className="border rounded-lg p-3 break-words">
 {Object.entries(r).filter(([k,v])=>!['id','householdId','lat','lng','phone'].includes(k)&&v!==null&&typeof v!=='object').map(([k,v])=><p key={k} className="text-sm"><span className="text-slate-500">{k}: </span>{String(v)}</p>)}</article>)}</div>}
 </details>)}
 <p className="text-sm text-slate-600">Mode operasional: setiap perubahan harus dikonfirmasi oleh server. Antrean lokal bukan bukti transaksi selesai. Tampilan ini berbeda dari UI demo.</p>
 </>}
 </div></main>;
}
