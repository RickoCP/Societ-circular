import {useEffect,useMemo,useRef,useState} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
type Row=Record<string,unknown>;
const colors:Record<string,string>={NO_REQUEST:'#94a3b8',NORMAL:'#2563eb',WARNING:'#ca8a04',CRITICAL:'#ea580c',BREACH:'#dc2626',FAILED:'#9333ea',COLLECTED:'#16a34a'};
const labels:Record<string,string>={NO_REQUEST:'Belum ada laporan',NORMAL:'Dalam SLA',WARNING:'Mendekati batas',CRITICAL:'Hampir jatuh tempo',BREACH:'Melewati SLA',FAILED:'Pickup gagal',COLLECTED:'Sudah diambil'};
const priority:Record<string,number>={NO_REQUEST:0,COLLECTED:1,NORMAL:2,WARNING:3,CRITICAL:4,BREACH:5,FAILED:6};
const valid=(r:Row)=>typeof r.lat==='number'&&typeof r.lng==='number'&&Number.isFinite(r.lat)&&Number.isFinite(r.lng)&&Math.abs(r.lat)<=90&&Math.abs(r.lng)<=180&&!(r.lat===0&&r.lng===0);
export function OperationalMap({households,pickups,role,positions=[]}:{households:Row[];pickups:Row[];role:string;positions?:Row[]}){
 const [filter,setFilter]=useState('ALL'),[tiles,setTiles]=useState(false),[selected,setSelected]=useState<Row|null>(null);
 const container=useRef<HTMLDivElement>(null),mapRef=useRef<L.Map|null>(null);
 const points=useMemo(()=>{
  const grouped=new Map<string,Row>();
  for(const h of households)if(h.active!==false)grouped.set(String(h.id),{...h,slaStatus:'NO_REQUEST'});
  const latest=new Map<string,Row>();
  for(const p of pickups){if(p.status==='CANCELLED')continue;const key=String(p.householdId)+'|'+String(p.wasteType);const old=latest.get(key);if(!old||String(p.reportedAt||'')>String(old.reportedAt||''))latest.set(key,p);}
  for(const p of latest.values()){
   if(filter!=='ALL'&&p.wasteType!==filter)continue;
   const key=String(p.householdId),previous=grouped.get(key);
   // Latest completed record is not allowed to hide a more urgent active report.
   const rank=priority[String(p.slaStatus)]||0,old=priority[String(previous?.slaStatus)]||0;
   if(!previous||rank>old||rank===old&&String(p.reportedAt||'')>String(previous.reportedAt||''))grouped.set(key,{...previous,...p});
  }
  return [...grouped.values()];
 },[households,pickups,filter]);
 const visible=points.filter(valid);
 const activeSelection=selected?points.find(p=>String(p.householdId||p.id)===String(selected.householdId||selected.id)):undefined;
 useEffect(()=>{
  if(!container.current)return;
  const map=L.map(container.current,{attributionControl:true,zoomControl:true});
  mapRef.current=map;map.setView([-2.5,118],5);
  return()=>{map.remove();mapRef.current=null;};
 },[]);
 useEffect(()=>{
  const map=mapRef.current;if(!map)return;
  // No external tile requests without explicit opt-in.
  if(!tiles)return;
  const layer=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
  return()=>{layer.remove();};
 },[tiles]);
 useEffect(()=>{
  const map=mapRef.current;if(!map)return;
  const layer=L.layerGroup().addTo(map);
  const bounds:L.LatLngExpression[]=[];
  for(const p of visible){
   const pos:L.LatLngExpression=[Number(p.lat),Number(p.lng)];bounds.push(pos);
   const marker=L.circleMarker(pos,{radius:9,color:'#fff',weight:2,fillOpacity:1,fillColor:colors[String(p.slaStatus)]||colors.NO_REQUEST}).addTo(layer);
   // Text nodes only: household strings are never injected as HTML.
   const tooltip=document.createElement('span');tooltip.textContent=String(p.headName||p.householdCode||'Lokasi pickup')+' · '+(labels[String(p.slaStatus)]||'Tidak diketahui');
   marker.bindTooltip(tooltip);marker.on('click',()=>setSelected(p));
  }
  if(bounds.length)map.fitBounds(L.latLngBounds(bounds),{padding:[25,25],maxZoom:16});
  return()=>{layer.remove();};
 },[points]);
 useEffect(()=>{
  const map=mapRef.current;if(!map)return;const layer=L.layerGroup().addTo(map);
  for(const p of positions.filter(valid)){const marker=L.circleMarker([Number(p.lat),Number(p.lng)],{radius:11,color:'#0f766e',weight:3,fillColor:'#5eead4',fillOpacity:1}).addTo(layer);const label=document.createElement('span');label.textContent='Armada · GPS ±'+String(p.accuracyMeters)+' m';marker.bindTooltip(label);}
  if(!visible.length&&positions.some(valid))map.fitBounds(L.latLngBounds(positions.filter(valid).map(p=>[Number(p.lat),Number(p.lng)] as L.LatLngTuple)),{padding:[30,30],maxZoom:16});
  return()=>{layer.remove();};
 },[positions,points]);
 if(!['SUPER_ADMIN','TPS_MANAGER','VILLAGE_ADMIN','FIELD_COORDINATOR','COLLECTOR','CITIZEN','BUSINESS_PARTNER','TPS_OPERATOR'].includes(role))return null;
 return <section className="bg-white rounded-xl p-4 space-y-3">
 <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold text-lg">Peta pengangkutan</h2><select aria-label="Jenis sampah" className="border rounded-lg p-2" value={filter} onChange={e=>{setSelected(null);setFilter(e.target.value);}}><option value="ALL">Semua jenis</option><option value="ORGANIC">Organik</option><option value="RECYCLABLE">Anorganik</option><option value="RESIDUE">Residu</option><option value="B3_SPECIAL">B3</option></select></div>
 <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{Object.entries(labels).map(([k,label])=><div key={k} className="rounded-lg border p-2 text-xs flex gap-2 items-center"><span className="w-3 h-3 shrink-0 rounded-full" style={{background:colors[k]}}/><span>{label} <strong>{points.filter(p=>p.slaStatus===k).length}</strong></span></div>)}</div>
 <label className="flex gap-2 text-xs items-center"><input type="checkbox" checked={tiles} onChange={e=>setTiles(e.target.checked)}/> Tampilkan peta dasar OpenStreetMap (area peta akan diminta dari layanan eksternal).</label>
 <div ref={container} aria-label="Peta lokasi pengambilan sampah" className="h-72 rounded-xl bg-slate-100 z-0"/>
 <p className="text-xs text-slate-600">{visible.length} lokasi valid · {points.length-visible.length} lokasi tanpa koordinat valid. Warna berasal dari status server, bukan antrean lokal.</p>
 <details className="border rounded-lg p-3 text-sm"><summary>Daftar lokasi dan status ({points.length})</summary><div className="max-h-72 overflow-y-auto space-y-1 mt-2">{points.map((p,i)=><button key={String(p.householdId||p.id||i)} type="button" className="block w-full text-left rounded border p-3" onClick={()=>{setSelected(p);if(valid(p))mapRef.current?.setView([Number(p.lat),Number(p.lng)],16);}}>{String(p.headName||p.householdCode||'Lokasi')} · {labels[String(p.slaStatus)]||'Tidak diketahui'} · {String(p.ageHours??0)} jam {!valid(p)&&' · Koordinat belum valid'}</button>)}</div></details>
 {activeSelection&&<div className="border rounded-lg p-3 text-sm"><strong>{String(activeSelection.headName||activeSelection.householdCode||'Lokasi')}</strong><p>{String(activeSelection.address||'')}</p><p>{labels[String(activeSelection.slaStatus)]||'Tidak diketahui'} · {String(activeSelection.ageHours??0)} jam</p><button className="underline mt-2" onClick={()=>setSelected(null)}>Tutup detail</button></div>}
 </section>;
}
