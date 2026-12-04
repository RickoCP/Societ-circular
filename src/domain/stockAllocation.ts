export interface StockSource { id:string; capacityKg:number; usedKg:number; costRp?:number }
export interface StockAllocation { sourceId:string; weightKg:number; costRp?:number }
export function grams(kg:number):number {
 const g=Math.round(kg*1000);
 if(!Number.isFinite(kg)||kg<0||!Number.isSafeInteger(g)||Math.abs(kg*1000-g)>1e-5)throw new Error('Berat harus dalam kelipatan 0,001 kg');
 return g;
}
function roundedRatio(cost:number,part:number,total:number):number {
 if(!Number.isSafeInteger(cost)||cost<0||total<=0)throw new Error('Nilai sumber tidak valid');
 return Number((2n*BigInt(cost)*BigInt(part)+BigInt(total))/(2n*BigInt(total)));
}
// Source order is FIFO by caller. Never mutate source records, fail atomically on shortages.
export function allocateStock(sources:StockSource[],weightKg:number):StockAllocation[]{
 let remaining=grams(weightKg);
 if(remaining===0)throw new Error('Berat wajib positif');
 if(new Set(sources.map(s=>s.id)).size!==sources.length)throw new Error('Sumber stok duplikat');
 const result:StockAllocation[]=[];
 for(const source of sources){
  const total=grams(source.capacityKg),used=grams(source.usedKg);
  if(used>total)throw new Error('Alokasi sumber melebihi stok');
  const take=Math.min(remaining,total-used);
  if(!take)continue;
  const allocation:StockAllocation={sourceId:source.id,weightKg:take/1000};
  if(source.costRp!==undefined)allocation.costRp=roundedRatio(source.costRp,used+take,total)-roundedRatio(source.costRp,used,total);
  result.push(allocation);remaining-=take;
  if(!remaining)break;
 }
 if(remaining)throw new Error('Stok sumber tidak cukup');
 return result;
}
