import {useMemo,useState} from 'react';
import {rowsToCsv} from '../domain/csv';
import {buildAlerts} from '../domain/operationalAlerts';
type Row=Record<string,unknown>;
type Data=Record<string,Row[]>;
const format=(value:unknown,key='')=>typeof value==='number'&&/Rp$|bankBalance|purchasePricePerKg|sellingPricePerKg/i.test(key)?'Rp '+value.toLocaleString('id-ID'):typeof value==='number'?value.toLocaleString('id-ID'):typeof value==='boolean'?(value?'Ya':'Tidak'):String(value??'—');
const labels:Record<string,string>={headName:'Nama',householdName:'Nama warga',householdCode:'Kode warga',name:'Nama',address:'Alamat',wasteType:'Jenis sampah',status:'Status',slaStatus:'SLA',ageHours:'Umur laporan (jam)',reportedAt:'Waktu laporan',scheduledDate:'Jadwal',amountRp:'Nominal',bankBalance:'Saldo bank sampah',greenPoints:'Green Point',stockKg:'Stok (kg)',netKg:'Netto (kg)',estimatedLoadKg:'Perkiraan muatan (kg)',remainingCapacityKg:'Kapasitas tersedia saat penugasan (kg)',capacityAssessment:'Status perkiraan kapasitas',capacityExceeded:'Melebihi kapasitas tersedia',sourceType:'Sumber penimbangan',pendingAllocationKg:'Belum dialokasikan (kg)',processDifferenceKg:'Selisih proses belum terverifikasi (kg)',allocatedKg:'Alokasi batch (kg)',workInProcessKg:'Dalam pengolahan (kg)',directResidueKg:'Residu langsung dikirim (kg)',transferredBatchResidueKg:'Residu batch dikirim (kg)',currentStockKg:'Stok (kg)',weightKg:'Berat (kg)',paymentStatus:'Pembayaran',period:'Periode',totalSaleRp:'Penjualan',cogsRp:'Harga pokok',marginRp:'Margin',pointsChange:'Perubahan poin',balanceAfter:'Saldo poin'};
const hidden=new Set(['id','householdId','lat','lng','phone','email','password','passwordHash','tenantId','collectorId','assignedCollectorId','assignedVehicleId','assignedRouteId','vehicleId','tpsId']);
const scalar=(key:string,value:unknown)=>!hidden.has(key)&&value!==null&&value!==undefined&&typeof value!=='object';
const title=(r:Row)=>String(r.headName||r.householdName||r.name||r.title||r.companyName||r.ticketNo||r.invoiceNo||r.code||r.materialName||r.plateNumber||r.status||'Catatan');
export function WorkspaceSummary({data,metrics,role,onActions,onRecords}:{data:Data;metrics:Row|null;role:string;onActions:()=>void;onRecords:()=>void}){
 const pickups=data.Penjemputan||[],h=data.Warga?.[0],citizen=['CITIZEN','BUSINESS_PARTNER'].includes(role);
 const pending=pickups.filter(p=>!['COLLECTED','DELIVERED_TO_TPS','WEIGHED','PROCESSED','CANCELLED'].includes(String(p.status)));
 const cards:{label:string;value:string|number}[]=[{label:'Pickup aktif',value:pending.length},{label:'Melewati SLA',value:pending.filter(p=>p.slaStatus==='BREACH').length}];
 if(citizen&&h){cards.push({label:'Tabungan sampah',value:format(h.bankBalance,'bankBalance')},{label:'Green Point',value:Number(h.greenPoints||0)});}
 else{
  if(data.Warga)cards.push({label:'Pelanggan aktif',value:data.Warga.filter(x=>x.active!==false).length});
  if(data.Rute)cards.push({label:'Rute aktif',value:data.Rute.filter(x=>x.status!=='COMPLETED').length});
  if(data.Iuran)cards.push({label:'Tagihan belum lunas',value:data.Iuran.filter(x=>x.status==='UNPAID').length});
  if(data.Penjualan)cards.push({label:'Piutang pengepul',value:format(data.Penjualan.filter(x=>x.paymentStatus==='UNPAID').reduce((s,x)=>s+Number(x.totalSaleRp||0),0),'amountRp')});
  if(metrics)cards.push({label:'Berat masuk tercatat (kg)',value:format(metrics.totalReceivedKg)});
 }
 const alerts=buildAlerts(data);
 return <section className="space-y-3"><div className="grid grid-cols-2 md:grid-cols-3 gap-3">{cards.map(c=><div className="bg-white rounded-xl border border-slate-200 p-3 min-w-0" key={c.label}><p className="text-xs text-slate-600">{c.label}</p><p className="text-xl font-bold text-emerald-800 break-words">{c.value}</p></div>)}</div><div className="grid grid-cols-2 gap-3"><button onClick={onActions} className="bg-emerald-700 text-white rounded-xl p-3 font-semibold">Buka tindakan</button><button onClick={onRecords} className="bg-white border rounded-xl p-3 font-semibold">Lihat data</button></div><details className="bg-white border rounded-xl p-4" open={alerts.some(a=>a.severity==='urgent')||undefined}><summary className="font-semibold cursor-pointer">Pusat perhatian ({alerts.length})</summary><p className="text-xs text-slate-600 mt-2">Dihitung dari data server terakhir; bukan notifikasi push.</p>{alerts.length===0?<p className="text-sm mt-2">Tidak ada perhatian dari data yang dimuat.</p>:<div className="max-h-72 overflow-y-auto space-y-2 mt-3">{alerts.map(a=><article key={a.id} className="border rounded-lg p-3 text-sm"><p className={a.severity==='urgent'?'text-red-800 font-semibold':'font-semibold'}>{a.title}</p><p className="break-words">{a.description}</p><p className="text-xs text-slate-600">{a.module}</p></article>)}</div>}</details></section>;
}
export function WorkspaceRecords({data,role}:{data:Data;role:string}){
 const keys=Object.keys(data),[section,setSection]=useState(''),[query,setQuery]=useState(''),[status,setStatus]=useState('ALL'),[page,setPage]=useState(1);
 const active=keys.includes(section)?section:keys[0]||'',rows=data[active]||[];
 const statuses=[...new Set(rows.map(r=>String(r.status||r.paymentStatus||'')).filter(Boolean))];
 const filtered=useMemo(()=>rows.filter(r=>(status==='ALL'||String(r.status||r.paymentStatus)===status)&&Object.entries(r).some(([k,v])=>scalar(k,v)&&String(v).toLowerCase().includes(query.toLowerCase()))),[rows,query,status]);
 const pages=Math.max(1,Math.ceil(filtered.length/20)),current=Math.min(page,pages),visible=filtered.slice((current-1)*20,current*20);
 function download(){
  const columns=[...new Set(filtered.flatMap(r=>Object.entries(r).filter(([k,v])=>scalar(k,v)).map(([k])=>k)))];
  const url=URL.createObjectURL(new Blob([rowsToCsv(filtered,columns)],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='societ-'+active.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <section className="bg-white rounded-xl p-4 space-y-3"><h2 className="font-bold text-lg">Data operasional</h2>
 {!keys.length?<p role="status">Belum ada data server yang dapat ditampilkan.</p>:<>
 <label className="block text-sm">Modul<select className="block border rounded-lg p-3 w-full" value={active} onChange={e=>{setSection(e.target.value);setPage(1);setQuery('');setStatus('ALL');}}>{keys.map(k=><option key={k}>{k}</option>)}</select></label>
 <label className="block text-sm">Cari data<input className="block w-full border rounded-lg p-3" type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/></label>
 {statuses.length>0&&<label className="block text-sm">Filter status<select className="block border rounded-lg p-3 w-full" value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="ALL">Semua status</option>{statuses.map(v=><option key={v}>{v}</option>)}</select></label>}
 <div className="flex flex-wrap justify-between items-center gap-2"><p className="text-sm text-slate-600" role="status">{filtered.length} dari {rows.length} catatan</p>{['SUPER_ADMIN','TPS_MANAGER','TREASURER','VILLAGE_ADMIN'].includes(role)&&active!=='Akun'&&filtered.length>0&&<button onClick={download} className="border rounded-lg px-3 py-2 text-sm font-semibold">Unduh CSV</button>}</div>
 {visible.length===0?<p className="p-4 text-slate-600">Tidak ada hasil yang cocok.</p>:<div className="grid grid-cols-1 md:grid-cols-2 gap-3">{visible.map((r,i)=><article key={String(r.id??i)} className="border rounded-xl p-3 min-w-0"><h3 className="font-semibold break-words">{title(r)}</h3><dl className="mt-2 space-y-1">{Object.entries(r).filter(([k,v])=>scalar(k,v)).map(([k,v])=><div key={k} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2 text-sm"><dt className="text-slate-600 break-words">{labels[k]||k}</dt><dd className="break-words">{format(v,k)}</dd></div>)}</dl>{Array.isArray(r.stops)&&<details className="mt-2"><summary>Detail pemberhentian ({r.stops.length})</summary>{r.stops.map((x:Row,j:number)=><p className="text-sm break-words" key={String(x.id??j)}>{String(x.sequence||j+1)}. {String(x.headName||'')} · {String(x.status||'')}</p>)}</details>}</article>)}</div>}
 <nav aria-label="Halaman data" className="flex justify-between gap-3 items-center"><button className="border p-3 rounded-lg disabled:opacity-40" disabled={current<=1} onClick={()=>setPage(current-1)}>Sebelumnya</button><span className="text-sm">{current} / {pages}</span><button className="border p-3 rounded-lg disabled:opacity-40" disabled={current>=pages} onClick={()=>setPage(current+1)}>Berikutnya</button></nav></>}
 </section>;
}
