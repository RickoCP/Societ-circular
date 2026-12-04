// IndexedDB outbox contains only explicitly opted-in pickup submissions, never credentials.
export interface PendingPickup {
 key:string; owner:string; createdAt:number;
 body:{householdId:string;wasteType:string;bagCount:number;estVolumeLiters:number;notes:string};
 error?:string;
}
function openDatabase():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('societ-circular-operational-outbox',1);
  request.onupgradeneeded=()=>{const store=request.result.createObjectStore('pickup',{keyPath:'key'});store.createIndex('owner','owner');};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(new Error('Penyimpanan offline sedang terkunci'));
 });
}
async function transaction<T>(mode:IDBTransactionMode, action:(store:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
 const db=await openDatabase();
 try{return await new Promise<T>((resolve,reject)=>{
  const tx=db.transaction('pickup',mode);
  const req=action(tx.objectStore('pickup'));
  tx.oncomplete=()=>resolve(req.result);
  tx.onerror=()=>reject(tx.error||req.error);
  tx.onabort=()=>reject(tx.error||new Error('Penyimpanan offline dibatalkan'));
 });}finally{db.close();}
}
export async function listPending(owner:string):Promise<PendingPickup[]>{
 const rows=await transaction('readonly',store=>store.index('owner').getAll(owner));
 return (rows as PendingPickup[]).sort((a,b)=>a.createdAt-b.createdAt);
}
export async function putPending(record:PendingPickup){
 await transaction('readwrite',store=>store.put(record));
}
export async function removePending(owner:string,key:string){
 const rows=await listPending(owner);
 if(rows.some(r=>r.key===key))await transaction('readwrite',store=>store.delete(key));
}
