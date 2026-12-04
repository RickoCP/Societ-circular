// Pure local projection. Never updates authoritative data or awards points.
export type PickupRow=Record<string,unknown>;
export type QueueItem={key:string;path?:string;body:Record<string,unknown>;error?:string;createdAt:number};
export function pickupId(path?:string):string|undefined{return /^\/pickups\/([A-Za-z0-9_-]+)\/(verify|fail|transition)$/.exec(path||'')?.[1];}
export function projectPickups(rows:PickupRow[],queue:QueueItem[]):PickupRow[]{
 const projected=rows.map(r=>({...r}));
 const blocked=new Set<string>();
 for(const q of queue){
  const id=pickupId(q.path);if(!id)continue;
  const row=projected.find(r=>r.id===id);
  if(q.error){blocked.add(id);if(row)row.localConflict=true;continue;}
  if(!row||blocked.has(id))continue;
  const status=String(row.status);
  const next=q.path?.endsWith('/verify')?'COLLECTED':q.path?.endsWith('/fail')?'FAILED_PICKUP':String(q.body.status);
  const allowed:Record<string,string[]>={ASSIGNED:['ON_ROUTE','FAILED_PICKUP'],ON_ROUTE:['ARRIVED','FAILED_PICKUP'],ARRIVED:['COLLECTED','FAILED_PICKUP'],COLLECTED:['DELIVERED_TO_TPS']};
  if(!allowed[status]?.includes(next)){blocked.add(id);row.localConflict=true;continue;}
  row.status=next;row.localPending=true;
 }
 return projected;
}
