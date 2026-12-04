export type Location={lat:number;lng:number};
export type Candidate=Location&{id:string;reportedAt:string;slaDeadline:string};
export const validLocation=(p:Location)=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180&&!(p.lat===0&&p.lng===0);
export function distanceKm(a:Location,b:Location){
 if(!validLocation(a)||!validLocation(b))return null;
 const rad=Math.PI/180,dlat=(b.lat-a.lat)*rad,dlng=(b.lng-a.lng)*rad;
 const h=Math.sin(dlat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dlng/2)**2;
 return 6371*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
}
// Overdue and near-deadline stops first, then nearest-neighbour within each priority group.
// This is straight-line route ordering, not road navigation or a capacity guarantee.
export function planStops<T extends Candidate>(stops:T[],origin:Location,optimized:boolean,now=Date.now()){
 const remaining=[...stops],ordered:T[]=[],scores:Record<string,number>={};
 let cursor=validLocation(origin)?origin:null,total=0,missing=false;
 const urgency=(x:T)=>{const due=Date.parse(x.slaDeadline),start=Date.parse(x.reportedAt);return !Number.isFinite(due)||!Number.isFinite(start)||due<=start?0:Math.max(0,Math.min(3,Math.floor((now-start)/(due-start)*3)));};
 while(remaining.length){
  if(optimized)remaining.sort((a,b)=>urgency(b)-urgency(a)||((cursor?distanceKm(cursor,a):null)??Infinity)-((cursor?distanceKm(cursor,b):null)??Infinity)||a.reportedAt.localeCompare(b.reportedAt)||a.id.localeCompare(b.id));
  const next=remaining.shift()!;
  const leg=cursor?distanceKm(cursor,next):null;
  if(leg!==null)total+=leg;else if(cursor||ordered.length)missing=true;
  scores[next.id]=Math.min(100,urgency(next)*30+(leg===null?0:Math.max(0,10-leg)));
  ordered.push(next);cursor=validLocation(next)?next:null;
 }
 return {ordered,scores,estimatedStraightLineKm:missing?null:Math.round(total*100)/100,originKnown:validLocation(origin)};
}

// Optional coordinator estimate is explicitly not an actual scale reading.
export function assessRouteCapacity(capacityKg:number,currentLoadKg:number,estimatedLoadKg?:number){
 if(!Number.isFinite(capacityKg)||capacityKg<=0||!Number.isFinite(currentLoadKg)||currentLoadKg<0||currentLoadKg>=capacityKg)throw new Error('Kapasitas armada tidak tersedia');
 const remainingCapacityKg=capacityKg-currentLoadKg;
 if(estimatedLoadKg===undefined)return {remainingCapacityKg,capacityAssessment:'UNESTIMATED' as const};
 if(!Number.isFinite(estimatedLoadKg)||estimatedLoadKg<=0||estimatedLoadKg>remainingCapacityKg)throw new Error('Perkiraan muatan melebihi kapasitas armada');
 return {remainingCapacityKg,estimatedLoadKg,capacityAssessment:'ESTIMATED_WITHIN_LIMIT' as const};
}
