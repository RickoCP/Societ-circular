import {orderRoadStops,type RoadStop} from '../domain/fleetRouting.ts';
import {validLocation,type Location} from '../domain/routePlanning.ts';
// Explicitly configured, trusted OSRM-compatible service; never use public routers automatically.
export async function planRoad(origin:Location,stops:RoadStop[],base=process.env.SOCIET_OSRM_URL,fetcher=fetch){
 if(!base)throw new Error('Provider routing jalan belum dikonfigurasi');
 const root=new URL(base);if(!['http:','https:'].includes(root.protocol)||root.username||root.password||root.search||root.hash)throw new Error('Konfigurasi router tidak valid');
 if(!validLocation(origin)||!stops.length||stops.length>50||stops.some(x=>!validLocation(x)))throw new Error('Koordinat awal/stop tidak valid atau lebih dari 50 stop');
 const coords=(p:Location)=>p.lng+','+p.lat;
 const query=async(path:string)=>{const r=await fetcher(root.href.replace(/\/$/,'')+path,{signal:AbortSignal.timeout(8000),redirect:'error'});if(!r.ok)throw new Error('Provider jalan tidak tersedia');const body=await r.json();if(body.code!=='Ok')throw new Error('Provider tidak dapat menemukan jalan');return body;};
 const points=[origin,...stops].map(coords).join(';');
 const matrix=await query('/table/v1/driving/'+points+'?annotations=duration');
 const order=orderRoadStops(stops,matrix.durations);
 const ordered=order.ids.map(id=>stops.find(s=>s.id===id)!);
 const route=await query('/route/v1/driving/'+[origin,...ordered].map(coords).join(';')+'?overview=false&steps=false');
 const segment=route.routes?.[0];if(!segment||!Number.isFinite(segment.distance)||!Number.isFinite(segment.duration)||segment.distance<0||segment.duration<0)throw new Error('Rute jalan tidak valid');
 return {ids:order.ids,distanceKm:Math.round(segment.distance/10)/100,durationSeconds:Math.round(segment.duration)};
}
