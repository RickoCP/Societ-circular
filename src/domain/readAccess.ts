const finance=['TREASURER','TPS_MANAGER','VILLAGE_ADMIN','SUPER_ADMIN'];
const operations=['TPS_MANAGER','VILLAGE_ADMIN','FIELD_COORDINATOR','SUPER_ADMIN'];
const bank=['TPS_MANAGER','TREASURER','WASTE_BANK_OPERATOR','SUPER_ADMIN'];
const tps=['TPS_MANAGER','TPS_OPERATOR','SUPER_ADMIN'];
const citizen=['CITIZEN','BUSINESS_PARTNER'];
export interface Reader {role:string;householdId?:string;collectorId?:string}
export function canRead(u:Reader,path:string):boolean{
 const role=u.role;
 if(citizen.includes(role)){
  if(!u.householdId)return false;
  const permitted=['/households','/pickups','/materials','/waste-bank/transactions','/finance/subscriptions','/complaints','/rewards/catalog','/rewards/redemptions','/rewards/points'];
  return permitted.includes(path)||path==='/households/'+u.householdId||/^\/pickups\/[^/]+\/evidence$/.test(path);
 }
 if(role==='COLLECTOR')return !!u.collectorId&&(['/pickups','/routes','/fleet/positions'].includes(path)||/^\/pickups\/[^/]+\/evidence$/.test(path));
 let allow:string[]=[];
 if(['/finance/reconciliation','/finance/opening-reviews','/finance/historical-reviews'].includes(path))allow=['TPS_MANAGER','TREASURER','SUPER_ADMIN'];
 else if(path.startsWith('/finance'))allow=finance;
 else if(path.startsWith('/audit-logs'))allow=finance;
 else if(path.startsWith('/waste-bank')||path.startsWith('/offtakers'))allow=bank;
 else if(path.startsWith('/rewards')||path.startsWith('/price-changes'))allow=bank;
 else if(path.startsWith('/maintenance')||path.startsWith('/safety-checks'))allow=operations;
 else if(path.startsWith('/fleet'))allow=['TPS_MANAGER','FIELD_COORDINATOR','SUPER_ADMIN'];
 else if(path.startsWith('/routes'))allow=[...operations,...tps];
 else if(path.startsWith('/inventory'))allow=[...bank,...tps];
 else if(path.startsWith('/materials'))allow=[...bank,...tps];
 else if(path.startsWith('/tps'))allow=tps;
 else if(path.startsWith('/households'))allow=[...operations,...bank];
 else if(path.startsWith('/pickups'))allow=[...operations,...tps];
 else if(path.startsWith('/complaints'))allow=operations;
 else if(path.startsWith('/vehicles')||path.startsWith('/collectors'))allow=[...operations,...tps];
 else if(path.startsWith('/analytics'))allow=[...operations,...bank,...tps];
 return allow.includes(role);
}
