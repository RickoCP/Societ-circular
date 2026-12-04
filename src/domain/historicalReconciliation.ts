import {allocateStock,grams,type StockAllocation} from './stockAllocation.ts';
import {jakartaDate} from './serviceRoutine.ts';
import type {MaterialSale,WasteBankTransaction,CashflowEntry,SubscriptionInvoice} from '../types/index.ts';
// Reconstruct only lots that have original deposit evidence, preserving historical COGS.
export function historicalFifo(materialId:string,stockKg:number,deposits:WasteBankTransaction[],sales:MaterialSale[]){
 const lots=deposits.filter(x=>x.type==='DEPOSIT'&&!x.voided&&x.materialId===materialId).sort((a,b)=>a.timestamp.localeCompare(b.timestamp)||a.id.localeCompare(b.id));
 const ordered=sales.filter(x=>x.materialId===materialId).sort((a,b)=>a.transactionDate.localeCompare(b.transactionDate)||(a.recordedAt||'').localeCompare(b.recordedAt||'')||a.id.localeCompare(b.id));
 const used=new Map<string,number>(),repairs:{saleId:string;allocations:StockAllocation[]}[]=[];
 for(const sale of ordered){
  // Old writer stored UTC date only. Same-day lot chronology requires documentary review. New records use exact timestamps.
  const eligible=lots.filter(x=>sale.recordedAt?Date.parse(x.timestamp)<=Date.parse(sale.recordedAt):new Date(x.timestamp).toISOString().slice(0,10)<=sale.transactionDate);
  const allocations=allocateStock(eligible.map(x=>({id:x.id,capacityKg:x.netWeightKg,usedKg:(used.get(x.id)||0)/1000,costRp:x.amountRp})),sale.weightKg);
  if(allocations.reduce((n,x)=>n+(x.costRp||0),0)!==sale.cogsRp)throw new Error('COGS historis tidak cocok dengan FIFO terhitung');
  if(sale.allocations){
   if(JSON.stringify(sale.allocations.map(x=>[x.sourceId,grams(x.weightKg),x.costRp]))!==JSON.stringify(allocations.map(x=>[x.sourceId,grams(x.weightKg),x.costRp])))throw new Error('Alokasi tercatat tidak cocok; perlu investigasi');
  }else repairs.push({saleId:sale.id,allocations});
  for(const allocation of allocations)used.set(allocation.sourceId,(used.get(allocation.sourceId)||0)+grams(allocation.weightKg));
 }
 if(lots.reduce((n,x)=>n+grams(x.netWeightKg)-(used.get(x.id)||0),0)!==grams(stockKg))throw new Error('Stok fisik/buku membutuhkan lot pembukaan yang terdokumentasi');
 return repairs;
}
export type CashSourceKind='SALE'|'INVOICE'|'WITHDRAWAL'|'WITHDRAWAL_REVERSAL';
export function missingCashEntry(kind:CashSourceKind,id:string,sales:MaterialSale[],invoices:SubscriptionInvoice[],bank:WasteBankTransaction[],cash:CashflowEntry[]):Omit<CashflowEntry,'id'>{
 let amountRp:number,type:CashflowEntry['type']='INCOME',category:CashflowEntry['category'],date:string,referenceNo=id;
 if(kind==='SALE'){const x=sales.find(s=>s.id===id);if(!x||x.paymentStatus==='UNPAID')throw new Error('Penjualan belum lunas');amountRp=x.totalSaleRp;category='RECYCLABLE_SALE';date=x.paidAt?jakartaDate(Date.parse(x.paidAt)):x.transactionDate;}
 else if(kind==='INVOICE'){const x=invoices.find(s=>s.id===id);if(!x||x.status!=='PAID'||!x.paidAt)throw new Error('Bukti pembayaran iuran tidak lengkap');amountRp=x.amountRp;category='SUBSCRIPTION_IURAN';date=jakartaDate(Date.parse(x.paidAt));referenceNo=x.invoiceNo;}
 else {const x=bank.find(t=>t.id===id&&t.type==='WITHDRAWAL');if(!x)throw new Error('Penarikan tidak ditemukan');amountRp=Math.abs(x.amountRp);if(kind==='WITHDRAWAL'){date=jakartaDate(Date.parse(x.timestamp));type='EXPENSE';category='BANK_WITHDRAWAL';}else{if(!x.voided||!x.voidedAt)throw new Error('Riwayat pembatalan tidak lengkap');date=jakartaDate(Date.parse(x.voidedAt));category='BANK_WITHDRAWAL_REVERSAL';}}
 if(!Number.isSafeInteger(amountRp)||amountRp<=0||!/^\d{4}-\d{2}-\d{2}$/.test(date)||cash.some(x=>x.category===category&&x.referenceNo===referenceNo))throw new Error('Kas tidak hilang seluruhnya atau sumber tidak valid; investigasi diperlukan');
 return {type,category,amountRp,date,referenceNo,title:'Pengakuan kas historis '+kind};
}
