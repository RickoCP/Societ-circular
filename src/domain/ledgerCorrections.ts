export const manualCashCategories=['COMPOST_SALE','MAGGOT_SALE','SALARY','FUEL_MAINTENANCE','ELECTRICITY_UTILITY','OPERATIONAL_OTHER'] as const;
type CashRow={id:string;type:'INCOME'|'EXPENSE';category:string;amountRp:number;reversalOf?:string};
export function cashReversal(original:CashRow,rows:CashRow[],reason:string){
 if(!manualCashCategories.some(c=>c===original.category)||original.reversalOf||rows.some(r=>r.reversalOf===original.id)||!reason.trim()||!Number.isSafeInteger(original.amountRp)||original.amountRp<=0)throw new Error('Mutasi tidak dapat dikoreksi');
 return {type:original.type==='INCOME'?'EXPENSE' as const:'INCOME' as const,amountRp:original.amountRp,reversalOf:original.id,reversalReason:reason.trim()};
}
export function rewardStockAfter(stock:number,delta:number){
 const next=stock+delta;
 if(!Number.isSafeInteger(stock)||stock<0||!Number.isSafeInteger(delta)||!Number.isSafeInteger(next)||next<0)throw new Error('Stok reward tidak valid');
 return next;
}
export function rewardRefund(stock:number,balance:number,points:number,status:string){
 if(!['PENDING','READY_FOR_PICKUP'].includes(status)||!Number.isSafeInteger(points)||points<=0||!Number.isSafeInteger(balance)||balance<0||!Number.isSafeInteger(balance+points))throw new Error('Penukaran tidak dapat dibatalkan');
 return {stock:rewardStockAfter(stock,1),balance:balance+points};
}
export function validateOpeningDifference(bankDifference:number,pointDifference:number,claimedBank:number,claimedPoints:number){
 if(![bankDifference,pointDifference,claimedBank,claimedPoints].every(v=>Number.isSafeInteger(v)&&v>=0)||claimedBank!==bankDifference||claimedPoints!==pointDifference||!(claimedBank||claimedPoints))throw new Error('Saldo awal tidak sesuai selisih ledger; diperlukan investigasi');
}

export function validateRewardOpening(stock:number,deltas:number[],claimed:number){
 const difference=stock-deltas.reduce((sum,delta)=>sum+delta,0);
 if(![stock,claimed,difference].every(v=>Number.isSafeInteger(v)&&v>=0)||!deltas.every(Number.isSafeInteger)||difference!==claimed)throw new Error('Stok awal tidak sesuai selisih ledger; diperlukan investigasi');
 return difference;
}
