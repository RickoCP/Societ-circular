import {useEffect,useState,useRef} from 'react';
import {listPending,putPending,removePending,type PendingPickup} from '../services/pickupOutbox';
import type {FormEvent} from 'react';
import {FleetTrackingPanel} from './FleetTrackingPanel';
import {PushSettings} from './PushSettings';
import {OperationPanel} from './OperationPanel';
import {OperationalMap} from './OperationalMap';
import {WorkspaceRecords,WorkspaceSummary} from './WorkspaceRecords';
import {PickupEvidencePanel} from './PickupEvidencePanel';
import {pickupId,projectPickups} from '../services/pickupProjection';
import {CarbonWorkspace} from '../carbon/ui/CarbonWorkspace';
import type {CarbonPublicConfig} from '../carbon/config';
type User={id:string;name:string;role:string;tenantId:string;householdId?:string};
type Row=Record<string,unknown>;
class HttpError extends Error {constructor(message:string,public status:number){super(message);}}
export function LivePortal({carbonConfig}:{carbonConfig?:CarbonPublicConfig}={}){
 const [token,setToken]=useState(''),[user,setUser]=useState<User|null>(null);
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[message,setMessage]=useState('');
 const [data,setData]=useState<Record<string,Row[]>>({}),[busy,setBusy]=useState(false);
 
 const [waste,setWaste]=useState('ORGANIC'),[bags,setBags]=useState(1),[notes,setNotes]=useState('');
 const [complaint,setComplaint]=useState('');
 const [offlineConsent,setOfflineConsent]=useState(false);
 const [pending,setPending]=useState<PendingPickup[]>([]);
 const [online,setOnline]=useState(navigator.onLine);
 const [lastRefresh,setLastRefresh]=useState<string>('');
 const [metrics,setMetrics]=useState<Row|null>(null);
 const [refreshErrors,setRefreshErrors]=useState<string[]>([]);
 const [syncing,setSyncing]=useState(false);
 const [tab,setTab]=useState<'overview'|'actions'|'records'|'carbon'>('overview');
 const [carbonAllowed,setCarbonAllowed]=useState(false);
 const refreshVersion=useRef(0);
 const sessionRef=useRef('');
 const syncLock=useRef(false);
 const owner=user?user.tenantId+'|'+user.id:'';
 const [requestKey,setRequestKey]=useState<{signature:string;key:string;path:string;method:string;body:unknown}|null>(null);
 const request=async(path:string,method='GET',body?:unknown,key?:string)=>{
   const r=await fetch('/api'+path,{method,cache:'no-store',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(key?{'Idempotency-Key':key}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
   const value=await r.json();
   if(r.status===401&&token&&sessionRef.current===token){clearSession();}
   if(!r.ok)throw new HttpError(value.error||'Permintaan gagal',r.status);
   return value;
 };
 const refresh=async()=>{
   const version=++refreshVersion.current;
   try{
    const result=await request('/workspace');
    if(!result.data||typeof result.data!=='object')throw new Error('Data workspace tidak valid');
    let next:Record<string,Row[]>={...result.data};
    let errors:string[]=[];
    if(user&&['TPS_MANAGER','SUPER_ADMIN'].includes(user.role)){
      try{const accounts=await request('/accounts');next.Akun=accounts.accounts||[];}
      catch{errors.push('Akun');}
    }
    if(sessionRef.current===token&&version===refreshVersion.current){
      setData(next);setRefreshErrors(errors);setMetrics(result.metrics||null);setLastRefresh(new Date(result.generatedAt).toLocaleString('id-ID'));
    }
   }catch{if(sessionRef.current===token&&version===refreshVersion.current)setRefreshErrors(['Workspace']);}
 };
 useEffect(()=>{
   const update=()=>setOnline(navigator.onLine);
   window.addEventListener('online',update);window.addEventListener('offline',update);
   return ()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};
 },[]);
 async function syncPending(){
   if(!token||!owner||!navigator.onLine||syncLock.current||requestKey)return;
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
   }catch{if(sessionRef.current===token){setMessage('Antrean offline tidak dapat dibaca; periksa penyimpanan browser.');if(navigator.onLine)await refresh();}}
   finally{syncLock.current=false;setSyncing(false);}
 }
 useEffect(()=>{
   if(!token||!owner)return;
   void listPending(owner).then(rows=>{if(sessionRef.current===token)setPending(rows);}).catch(()=>{});
   if(online)void syncPending();
 },[token,owner,online]);
 useEffect(()=>{
   if(!token||!user||!carbonConfig?.enabled){setCarbonAllowed(false);return;}
   let cancelled=false;
   fetch('/api/carbon/access',{cache:'no-store',headers:{Authorization:'Bearer '+token}})
     .then(r=>r.ok?r.json():null)
     .then(v=>{if(!cancelled&&sessionRef.current===token)setCarbonAllowed(Boolean(v?.canAccess));})
     .catch(()=>{if(!cancelled&&sessionRef.current===token)setCarbonAllowed(false);});
   return ()=>{cancelled=true;};
 },[token,user,carbonConfig?.enabled]);
 async function submitPickup(body:PendingPickup['body'],path='/pickups'):Promise<boolean>{
   if(!offlineConsent)return mutate(path,body);
   if(busy||syncLock.current||!owner||sessionRef.current!==token)return false;
   if(requestKey){setMessage('Konfirmasi transaksi sebelumnya sebelum membuat antrean baru.');return false;}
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
   if(requestKey&&(account||requestKey.signature!==signature)){setBusy(false);setMessage('Masih ada transaksi dengan hasil belum pasti. Ulangi input sebelumnya sebelum memulai transaksi lain.');return false;}
   const key=requestKey?.signature===signature?requestKey.key:crypto.randomUUID();
   if(!account)setRequestKey({signature,key,path,method,body});
   try{await request(path,method,method==='DELETE'?undefined:body,account?undefined:key);if(sessionRef.current!==token)return false;setRequestKey(null);setMessage('Data tersimpan di server.');await refresh();return true;}
   catch(e){if(sessionRef.current===token){if(e instanceof HttpError&&[400,403,404,409,422].includes(e.status))setRequestKey(null);setMessage((e as Error).message+(account?'':' — jika mengulang, gunakan input yang sama.'));}return false;}
   finally{setBusy(false);}
 }
 async function actionSubmit(path:string,body:Record<string,unknown>,method:string,offline:boolean){
   if(offline&&method==='POST'&&offlineConsent)return submitPickup(body,path);
   return mutate(path,body,method);
 }
 async function retryUnknown(){if(!requestKey||busy||syncLock.current||!online)return;await mutate(requestKey.path,requestKey.body,requestKey.method);}
 const displayData=user?.role==='COLLECTOR'?{...data,Penjemputan:projectPickups(data.Penjemputan||[],pending)}:data;
 const showCarbon=Boolean(user&&(carbonAllowed||(!carbonConfig?.enabled&&['SUPER_ADMIN','TPS_MANAGER','VILLAGE_ADMIN','TREASURER'].includes(user.role))));
 const clearSession=()=>{sessionRef.current='';refreshVersion.current++;setToken('');setUser(null);setData({});setMetrics(null);setPending([]);setRequestKey(null);setOfflineConsent(false);setNotes('');setComplaint('');setLastRefresh('');setRefreshErrors([]);setTab('overview');setCarbonAllowed(false);};
 const inputClass='border rounded-lg p-3 w-full bg-white text-slate-900';
 const buttonClass='bg-emerald-700 text-white rounded-lg p-3 font-semibold disabled:opacity-50';
 return <main className="compact-workspace min-h-screen bg-slate-100 text-slate-900 p-3 md:p-8"><div className="max-w-4xl mx-auto min-w-0 space-y-3 md:space-y-4">
 <header><h1 className="text-xl md:text-2xl font-bold">SocieT Circular</h1><p className="text-sm">Portal operasional • data server</p>{!online&&<p role="status" className="text-amber-800">Offline — hanya laporan pickup dengan izin antrean lokal yang dapat disimpan.</p>}</header>
 {message&&<p role="status" className="bg-white rounded-lg border p-3">{message}</p>}
 {user&&requestKey&&!busy&&<section className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2"><p className="text-sm">Hasil transaksi sebelumnya belum pasti. Kirim ulang dengan kunci transaksi yang sama sebelum tindakan lain.</p><button disabled={!online||syncing} className="border rounded-lg p-3" onClick={()=>void retryUnknown()}>Konfirmasi ulang transaksi</button></section>}
 {!user?<form onSubmit={signIn} className="bg-white p-5 rounded-xl space-y-3 max-w-md">
 <h2 className="font-bold">Masuk</h2><label className="block">Email<input className={inputClass} type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username"/></label>
 <label className="block">Kata sandi<input className={inputClass} type="password" required value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password"/></label>
 <button disabled={busy} className={buttonClass}>Masuk</button></form>:<>
 <div className="bg-white rounded-xl p-4 flex flex-wrap gap-3 items-center"><div className="flex-1"><strong>{user.name}</strong><p className="text-sm">{user.role}</p></div>
 <button className={buttonClass} disabled={busy||syncing||!online} onClick={()=>void refresh()}>Muat ulang</button>
 <button className="border rounded-lg p-3" onClick={async()=>{try{await request('/auth/logout','POST');}finally{clearSession();}}}>Keluar</button></div>
 <nav aria-label="Navigasi operasional" className={'grid rounded-xl bg-white p-1 gap-1 '+(showCarbon?'grid-cols-4':'grid-cols-3')}>{(showCarbon?(['overview','actions','records','carbon'] as const):(['overview','actions','records'] as const)).map(t=><button key={t} aria-current={tab===t?'page':undefined} className={'rounded-lg p-2 sm:p-3 min-h-[44px] text-xs sm:text-sm font-semibold '+(tab===t?'bg-emerald-700 text-white':'text-slate-700')} onClick={()=>setTab(t)}>{t==='overview'?'Ringkasan':t==='actions'?'Tindakan':t==='records'?'Data':'Carbon'}</button>)}</nav>
 <p className="text-xs text-slate-600">{lastRefresh?'Data server diperbarui '+lastRefresh:'Belum ada pembaruan lengkap dari server'}{syncing?' · Sinkronisasi berlangsung':''}</p>
 {refreshErrors.length>0&&<p role="alert" className="bg-amber-50 p-3 rounded-lg text-amber-900">Sebagian data belum berhasil dimuat: {refreshErrors.join(', ')}. Data sebelumnya mungkin sudah tidak aktual.</p>}
 {tab==='overview'&&<><WorkspaceSummary data={data} metrics={metrics} role={user.role} onActions={()=>setTab('actions')} onRecords={()=>setTab('records')}/><OperationalMap households={data.Warga||[]} pickups={data.Penjemputan||[]} role={user.role} positions={data['Posisi armada']||[]}/><PushSettings request={request}/></>}
 <div hidden={tab!=='overview'}><FleetTrackingPanel role={user.role} routes={data.Rute||[]} positions={data['Posisi armada']||[]} request={request} onPositions={positions=>setData(d=>({...d,'Posisi armada':positions}))} online={online}/></div>
 {tab==='actions'&&user.householdId&&['CITIZEN','BUSINESS_PARTNER'].includes(user.role)&&<>
 <form className="bg-white rounded-xl p-4 space-y-3" onSubmit={e=>{e.preventDefault();void submitPickup({householdId:user.householdId,wasteType:waste,bagCount:bags,estVolumeLiters:bags*10,notes}).then(ok=>{if(ok){setBags(1);setNotes('');}});}}>
 <h2 className="font-bold">Laporkan sampah siap diambil</h2><p className="text-sm text-slate-600">Organik: 24 jam · Anorganik: 7 hari. B3 memerlukan penanganan khusus.</p><label className="block">Jenis sampah<select className={inputClass} value={waste} onChange={e=>setWaste(e.target.value)}>{['ORGANIC','RECYCLABLE','RESIDUE','B3_SPECIAL'].map(v=><option key={v}>{v}</option>)}</select></label>
 <label className="block">Jumlah kantong<input className={inputClass} type="number" min={1} max={100} required value={bags} onChange={e=>setBags(Number(e.target.value))}/></label>
 <label className="block">Catatan<textarea className={inputClass} value={notes} onChange={e=>setNotes(e.target.value)}/></label><label className="flex gap-2 text-sm items-start"><input type="checkbox" checked={offlineConsent} onChange={e=>setOfflineConsent(e.target.checked)}/> Izinkan antrean offline di perangkat pribadi. Isi laporan disimpan lokal hingga berhasil terkirim; jangan masukkan data sensitif.</label><button className={buttonClass} disabled={busy||(!online&&!offlineConsent)}>Kirim laporan</button></form>

 <form className="bg-white rounded-xl p-4 space-y-3" onSubmit={e=>{e.preventDefault();void mutate('/complaints',{householdId:user.householdId,category:'MISSED_PICKUP',description:complaint}).then(ok=>{if(ok)setComplaint('');});}}>
 <h2 className="font-bold">Pengaduan pengangkutan</h2><label className="block">Keluhan<textarea className={inputClass} required value={complaint} onChange={e=>setComplaint(e.target.value)}/></label><button className={buttonClass} disabled={busy||!online}>Kirim pengaduan</button></form></>}
 {user.role==='COLLECTOR'&&<label className="flex gap-2 bg-white p-4 rounded-xl text-sm"><input type="checkbox" checked={offlineConsent} onChange={e=>setOfflineConsent(e.target.checked)}/> Simpan tindakan pickup sementara pada perangkat pribadi ketika jaringan tidak tersedia.</label>}
  {pending.length>0&&<section className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2"><h2 className="font-bold">Antrean lokal ({pending.length})</h2><p className="text-sm">Belum dikonfirmasi server. Hanya dikirim untuk akun yang sama.</p>{pending.map(row=><div key={row.key} className="border rounded p-2 text-sm">{String(row.body.wasteType||row.body.status||row.body.rating||row.body.reason||'Pickup')} · {row.path&&row.path!=='/pickups'?'Tindakan petugas':String(row.body.bagCount||0)+' kantong'} · {row.error?'Ditolak: '+row.error:'Menunggu sinkronisasi'}{row.error&&<button className="ml-2 underline" onClick={async()=>{await removePending(owner,row.key);setPending(await listPending(owner));}}>Hapus laporan ditolak</button>}</div>)}<button className={buttonClass} disabled={!online||busy||syncing} onClick={()=>void syncPending()}>Sinkronkan</button></section>}
 {tab==='actions'&&<OperationPanel role={user.role} data={displayData} busy={busy||syncing} online={online} consent={offlineConsent} submit={actionSubmit}/>}
 {tab==='records'&&<><WorkspaceRecords data={data} role={user.role}/><PickupEvidencePanel pickups={data.Penjemputan||[]} role={user.role} online={online} busy={busy||syncing} submit={mutate} load={request}/></>}
 {tab==='carbon'&&showCarbon&&<CarbonWorkspace mode="live" token={token} carbonConfig={carbonConfig} onUnauthorized={clearSession}/>}
 <p className="text-sm text-slate-600">Mode operasional: setiap perubahan harus dikonfirmasi oleh server. Antrean lokal bukan bukti transaksi selesai. Tampilan ini berbeda dari UI demo.</p>
 </>}
 </div></main>;
}
