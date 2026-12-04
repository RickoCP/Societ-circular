import {useEffect,useRef,useState} from 'react';
type Row=Record<string,unknown>;
type Request=(path:string,method?:string,body?:unknown,key?:string)=>Promise<any>;
export function FleetTrackingPanel({role,routes,positions,request,onPositions,online}:{role:string;routes:Row[];positions:Row[];request:Request;onPositions:(positions:Row[])=>void;online:boolean}){
 const [routeId,setRouteId]=useState(''),[sharing,setSharing]=useState(false),[message,setMessage]=useState('');
 const watch=useRef<number|null>(null),last=useRef(0),sending=useRef(false),active=useRef(false),requestRef=useRef(request),pollRef=useRef(onPositions);
 requestRef.current=request;pollRef.current=onPositions;
 const allowed=['COLLECTOR','FIELD_COORDINATOR','TPS_MANAGER','SUPER_ADMIN'].includes(role);
 const activeRoutes=routes.filter(r=>r.status!=='COMPLETED');
 useEffect(()=>{if(!allowed||!online)return;let mounted=true;const tick=async()=>{try{const r=await requestRef.current('/fleet/positions');if(mounted)pollRef.current(r.positions||[]);}catch{if(mounted)setMessage('Posisi terbaru belum bisa dimuat.');}};void tick();const interval=setInterval(tick,15000);return()=>{mounted=false;clearInterval(interval);};},[allowed,online]);
 function stopLocal(){active.current=false;if(watch.current!==null){navigator.geolocation.clearWatch(watch.current);watch.current=null;}setSharing(false);}
 async function stop(){stopLocal();try{await requestRef.current('/fleet/stop','POST',{},crypto.randomUUID());setMessage('Berbagi lokasi dihentikan.');}catch{setMessage('GPS dihentikan di perangkat; posisi server kedaluwarsa dalam 2 menit.');}}
 useEffect(()=>()=>{active.current=false;if(watch.current!==null)navigator.geolocation.clearWatch(watch.current);},[]);
 useEffect(()=>{if(sharing&&(!online||!activeRoutes.some(r=>r.id===routeId))){stopLocal();setMessage('Pelacakan berhenti — rute selesai atau koneksi terputus.');}},[sharing,online,routeId,routes]);
 function start(){
  if(!routeId||!navigator.geolocation||!online){setMessage('Pilih rute aktif dan izinkan lokasi pada perangkat online.');return;}
  active.current=true;last.current=0;setSharing(true);setMessage('Menunggu GPS. Biarkan halaman terbuka selama perjalanan.');
  watch.current=navigator.geolocation.watchPosition(async p=>{
   if(!active.current||sending.current||Date.now()-last.current<20000)return;
   if(p.coords.accuracy>200){setMessage('Akurasi GPS belum cukup; menunggu sinyal lebih baik.');return;}
   sending.current=true;last.current=Date.now();
   try{await requestRef.current('/fleet/position','POST',{routeId,lat:p.coords.latitude,lng:p.coords.longitude,accuracyMeters:p.coords.accuracy,capturedAt:new Date(p.timestamp).toISOString()},crypto.randomUUID());if(active.current)setMessage('GPS dikirim '+new Date().toLocaleTimeString('id-ID'));}
   catch(e){if(active.current)setMessage((e as Error).message);}finally{sending.current=false;}
  },e=>{stopLocal();setMessage('GPS tidak tersedia: '+e.message);},{enableHighAccuracy:true,maximumAge:0,timeout:20000});
 }
 if(!allowed)return null;
 return <section className="bg-white border rounded-2xl p-4 space-y-3"><div className="flex items-center justify-between gap-2"><h2 className="font-bold">Pelacakan armada</h2><span className="text-xs bg-emerald-50 text-emerald-800 rounded-full px-3 py-1">{positions.length} posisi aktual</span></div>
 <p className="text-xs text-slate-600">Pembaruan peta setiap 15 detik. Lokasi dilaporkan perangkat, bukan GPS terverifikasi. Posisi lebih dari 2 menit disembunyikan.</p>
 {role==='COLLECTOR'&&<><label className="block text-sm">Rute aktif<select disabled={sharing} className="block w-full border rounded-lg p-3" value={routeId} onChange={e=>setRouteId(e.target.value)}><option value="">Pilih rute</option>{activeRoutes.map(r=><option key={String(r.id)} value={String(r.id)}>{String(r.name)}</option>)}</select></label><p className="text-xs">Dengan menekan Mulai, Anda setuju mengirim lokasi selama rute aktif dan halaman terbuka.</p><button disabled={!online||!routeId} className="bg-emerald-700 text-white rounded-lg p-3 w-full disabled:opacity-50" onClick={()=>sharing?void stop():start()}>{sharing?'Hentikan berbagi GPS':'Mulai berbagi GPS'}</button></>}
 {message&&<p role="status" className="text-sm break-words">{message}</p>}
 </section>;
}
