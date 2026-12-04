import {useEffect,useState} from 'react';
type Request=(path:string,method?:string,body?:unknown,key?:string)=>Promise<any>;
const keyBytes=(key:string)=>Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(key.length/4)*4,'=')),c=>c.charCodeAt(0));
export function PushSettings({request}:{request:Request}){
 const [config,setConfig]=useState<{enabled:boolean;publicKey:string}|null>(null),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{let active=true;void request('/push/config').then(c=>{if(active)setConfig(c);}).catch(()=>{});return()=>{active=false;};},[]);
 const supported='serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
 async function change(enable:boolean){
  setBusy(true);try{
   const reg=await Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>setTimeout(()=>reject(new Error('Service worker belum siap')),8000))]);
   let sub=await reg.pushManager.getSubscription();
   if(enable){if(await Notification.requestPermission()!=='granted')throw new Error('Izin notifikasi belum diberikan');if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(config!.publicKey)});await request('/push/subscribe','POST',sub.toJSON());setStatus('Notifikasi diaktifkan. Detail hanya terlihat setelah masuk.');}
   else{if(sub){await request('/push/unsubscribe','POST',{endpoint:sub.endpoint});await sub.unsubscribe();}setStatus('Notifikasi perangkat dinonaktifkan.');}
  }catch(e){setStatus((e as Error).message);}finally{setBusy(false);}
 }
 return <section className="bg-white border rounded-2xl p-4 space-y-2"><h2 className="font-bold">Notifikasi perangkat</h2><p className="text-sm text-slate-600">{!supported?'Browser tidak mendukung Web Push.':!config?.enabled?'Push belum diaktifkan pengelola server.':'Aktifkan pengingat layanan, termasuk saat aplikasi ditutup jika browser mendukung.'}</p>
 {supported&&config?.enabled&&<div className="grid grid-cols-2 gap-2"><button className="bg-emerald-700 text-white rounded-lg p-3" disabled={busy} onClick={()=>void change(true)}>Aktifkan push</button><button className="border rounded-lg p-3" disabled={busy} onClick={()=>void change(false)}>Nonaktifkan</button></div>}
 {status&&<p role="status" className="text-sm">{status}</p>}</section>;
}
