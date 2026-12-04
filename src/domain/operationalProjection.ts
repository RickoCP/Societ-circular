import {jakartaDate} from './serviceRoutine.ts';
export function projectMaterialCatalog<T extends {id:string;code:string;name:string;category:string;unit:string;grade:string;purchasePricePerKg:number;effectiveDate:string}>(rows:T[],role:string){
 if(!['CITIZEN','BUSINESS_PARTNER'].includes(role))return rows;
 return rows.map(({id,code,name,category,unit,grade,purchasePricePerKg,effectiveDate})=>({id,code,name,category,unit,grade,purchasePricePerKg,effectiveDate}));
}
export function completedPickupCounts(rows:{assignedCollectorId?:string;collectedAt?:string;status:string}[],now=Date.now()){
 const counts=new Map<string,number>(),day=jakartaDate(now);
 for(const row of rows){
  if(!row.assignedCollectorId||!row.collectedAt||!['COLLECTED','DELIVERED_TO_TPS','WEIGHED','PROCESSED'].includes(row.status))continue;
  const time=Date.parse(row.collectedAt);
  if(!Number.isFinite(time)||time>now||jakartaDate(time)!==day)continue;
  counts.set(row.assignedCollectorId,(counts.get(row.assignedCollectorId)||0)+1);
 }
 return counts;
}
