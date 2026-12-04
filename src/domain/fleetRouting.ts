import {validLocation,type Location} from './routePlanning.ts';
export type RoadStop=Location&{id:string;priorityScore:number};
export function orderRoadStops(stops:RoadStop[],matrix:(number|null)[][]){
 if(!stops.length||matrix.length!==stops.length+1||matrix.some(r=>r.length!==matrix.length))throw new Error('Matriks jalan tidak valid');
 const pending=stops.map((s,i)=>({s,index:i+1}));let current=0,total=0;const ordered:RoadStop[]=[];
 while(pending.length){
  pending.sort((a,b)=>Math.floor(b.s.priorityScore/30)-Math.floor(a.s.priorityScore/30)||(matrix[current][a.index]??Infinity)-(matrix[current][b.index]??Infinity)||a.s.id.localeCompare(b.s.id));
  const next=pending.shift()!,leg=matrix[current][next.index];if(leg===null||!Number.isFinite(leg)||leg<0)throw new Error('Pemberhentian tidak terjangkau melalui jalan');
  total+=leg;ordered.push(next.s);current=next.index;
 }
 return {ids:ordered.map(x=>x.id),seconds:Math.round(total)};
}
export function validateFleetPosition(p:Location&{accuracyMeters:number;capturedAt:string},now=Date.now()){
 const time=Date.parse(p.capturedAt);
 if(!validLocation(p)||!Number.isFinite(p.accuracyMeters)||p.accuracyMeters<0||p.accuracyMeters>200||!Number.isFinite(time)||time<now-120000||time>now+15000)throw new Error('GPS tidak aktual atau akurasi lebih dari 200 m');
}
