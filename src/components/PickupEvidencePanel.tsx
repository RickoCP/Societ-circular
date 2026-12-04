import {useState,type FormEvent} from 'react';
type Row=Record<string,unknown>;
type Evidence={id:string;receivedAt:string;capturedAt:string;latitude?:number;longitude?:number;accuracyMeters?:number;photoJpeg?:string;notes:string};
type Gps={latitude:number;longitude:number;accuracyMeters:number};
async function compressJpeg(file:File):Promise<string>{
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)throw new Error('Pilih JPG, PNG atau WebP maksimal 8 MB');
 const bitmap=await createImageBitmap(file);
 try{
  const canvas=document.createElement('canvas'),scale=Math.min(1,480/Math.max(bitmap.width,bitmap.height));
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Pemrosesan foto tidak tersedia');
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  for(const quality of [0.75,0.55,0.35,0.2]){const result=canvas.toDataURL('image/jpeg',quality).split(',')[1];if(result&&result.length<=40000)return result;}
  throw new Error('Foto terlalu besar, gunakan foto yang lebih sederhana');
 }finally{bitmap.close();}
}
export function PickupEvidencePanel({pickups,role,online,busy,submit,load}:{pickups:Row[];role:string;online:boolean;busy:boolean;submit:(path:string,body:unknown)=>Promise<boolean>;load:(path:string)=>Promise<{evidence:Evidence[]}>}){
 const [capturedAt,setCapturedAt]=useState('');
 const [id,setId]=useState(''),[gps,setGps]=useState<Gps|null>(null),[photo,setPhoto]=useState(''),[notes,setNotes]=useState(''),[message,setMessage]=useState(''),[consent,setConsent]=useState(false),[loading,setLoading]=useState(false),[items,setItems]=useState<Evidence[]>([]);
 const writable=['COLLECTOR','TPS_MANAGER','FIELD_COORDINATOR','SUPER_ADMIN'].includes(role);
 const rows=pickups.filter(p=>['ARRIVED','COLLECTED','DELIVERED_TO_TPS','WEIGHED','PROCESSED','FAILED_PICKUP'].includes(String(p.status)));
 if(!rows.length)return null;
 const reset=()=>{setCapturedAt('');setGps(null);setPhoto('');setNotes('');setConsent(false);setItems([]);setMessage('');};
 const locate=()=>{if(!navigator.geolocation){setMessage('GPS tidak tersedia');return;}setLoading(true);navigator.geolocation.getCurrentPosition(pos=>{setGps({latitude:pos.coords.latitude,longitude:pos.coords.longitude,accuracyMeters:pos.coords.accuracy});setLoading(false);setMessage('Koordinat perangkat dicatat. Ini bukan verifikasi lokasi independen.');},()=>{setMessage('Izin lokasi ditolak atau GPS tidak tersedia.');setLoading(false);},{enableHighAccuracy:true,timeout:10000,maximumAge:0});};
 async function send(e:FormEvent){e.preventDefault();if(!id||!consent||(!gps&&!photo))return;
 const stamp=capturedAt||new Date().toISOString();setCapturedAt(stamp);
 const ok=await submit('/pickups/'+encodeURIComponent(id)+'/evidence',{capturedAt:stamp,notes,...gps,...(photo?{photoJpeg:photo}:{})});
 if(ok){reset();setMessage('Bukti telah dikonfirmasi server');}
 }
 return <section className="bg-white rounded-xl border p-4 space-y-3"><h2 className="font-bold">Bukti lapangan</h2><label className="block text-sm">Pilih pickup<select className="w-full border p-3 rounded-lg" value={id} disabled={loading||busy} onChange={e=>{setId(e.target.value);reset();}}><option value="">Pilih</option>{rows.map(p=><option key={String(p.id)} value={String(p.id)}>{String(p.headName||p.householdCode)} · {String(p.status)}</option>)}</select></label>
 {id&&<><button className="border rounded-lg p-3" disabled={!online||loading||busy} onClick={async()=>{setLoading(true);try{setItems((await load('/pickups/'+encodeURIComponent(id)+'/evidence')).evidence);}catch{setMessage('Bukti tidak dapat dimuat');}finally{setLoading(false);}}}>Lihat bukti tersimpan</button>
 {items.map(x=><article key={x.id} className="border rounded-lg p-3 text-sm"><p>{new Date(x.receivedAt).toLocaleString('id-ID')}</p>{x.latitude!==undefined&&<p>GPS perangkat: {x.latitude.toFixed(5)}, {x.longitude?.toFixed(5)} · Akurasi {Math.round(x.accuracyMeters||0)} m</p>}{x.photoJpeg&&<img className="max-w-full rounded-lg" alt="Bukti pengambilan sampah" src={'data:image/jpeg;base64,'+x.photoJpeg}/>}<p className="break-words">{x.notes}</p></article>)}
 {writable&&<form onSubmit={send} className="space-y-3"><p className="text-xs text-slate-600">Bukti opsional. Hindari wajah, dokumen pribadi dan area rumah yang tidak relevan. Foto diperkecil dan disimpan di database tenant; tidak dikirim ke penyedia peta.</p>
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Saya memiliki izin untuk merekam bukti lokasi/foto ini.</label>
 <button type="button" disabled={!consent||busy||loading||!online} onClick={locate} className="border rounded-lg p-3">Ambil koordinat perangkat</button>{gps&&<p className="text-sm">GPS dicatat, akurasi ±{Math.round(gps.accuracyMeters)} m.</p>}
 <label className="block text-sm">Foto opsional<input className="block w-full text-sm" type="file" accept="image/jpeg,image/png,image/webp" disabled={!consent||busy||loading||!online} onChange={async e=>{const file=e.target.files?.[0];setPhoto('');if(file){setLoading(true);try{setPhoto(await compressJpeg(file));}catch(err){setMessage((err as Error).message);}finally{setLoading(false);}}}}/></label>
 {photo&&<img alt="Pratinjau bukti" className="max-w-full rounded-lg" src={'data:image/jpeg;base64,'+photo}/>}
 <label className="block text-sm">Catatan<textarea value={notes} maxLength={2000} onChange={e=>setNotes(e.target.value)} className="w-full border rounded-lg p-3"/></label>
 <button disabled={!consent||(!gps&&!photo)||!online||busy||loading} className="bg-emerald-700 text-white p-3 rounded-lg w-full disabled:opacity-50">Simpan bukti</button></form>}</>}
 {message&&<p role="status" className="text-sm">{message}</p>}</section>;
}
