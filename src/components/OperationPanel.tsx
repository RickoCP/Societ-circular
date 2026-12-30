import {useState,type FormEvent} from 'react';
type Row=Record<string,unknown>;
type Field={key:string;label:string;type?:'number'|'password'|'date'|'email'|'list'|'bool'|'multiselect';options?:string[];source?:string;optional?:boolean;min?:number;step?:string;filter?:(row:Row)=>boolean;initial?:string};
type Action={label:string;path:string;roles:string[];method?:'POST'|'PATCH'|'DELETE';fields:Field[];offline?:boolean};
const root=['SUPER_ADMIN','TPS_MANAGER'],ops=[...root,'FIELD_COORDINATOR'],bank=[...root,'WASTE_BANK_OPERATOR'],money=[...root,'TREASURER'],tps=[...root,'TPS_OPERATOR'],people=[...root,'FIELD_COORDINATOR','VILLAGE_ADMIN'],collector=[...ops,'COLLECTOR'];
const citizen=['CITIZEN','BUSINESS_PARTNER'];
const text=(key:string,label:string,optional=false):Field=>({key,label,optional});
const n=(key:string,label:string,min=0,step='any'):Field=>({key,label,type:'number',min,step});
const choice=(key:string,label:string,options:string[]):Field=>({key,label,options});
const select=(key:string,label:string,source:string,filter?:(row:Row)=>boolean):Field=>({key,label,source,filter});
const id= (source:string,filter?:(row:Row)=>boolean)=>select('_id','Pilih data',source,filter);
const status=(...values:string[])=>(r:Row)=>values.includes(String(r.status));
const active=(r:Row)=>r.active!==false;
const waste=['ORGANIC','RECYCLABLE','RESIDUE','B3_SPECIAL'];
const plans=['RESIDENTIAL','BUSINESS_SMALL','BUSINESS_MEDIUM','BUSINESS_LARGE'];
const materials=['PLASTIC','PAPER','METAL','GLASS','ORGANIC_PROCESSED','OTHER'];
const batch=['COMPOST_AEROBIC','MAGGOT_BSF','SHREDDING','RESIDUE_BALING'];
const actions:Action[]=[
 {label:'Daftarkan warga / mitra',path:'/households',roles:people,fields:[text('headName','Nama'),text('phone','Telepon',true),text('address','Alamat'),text('rt','RT'),text('rw','RW'),text('village','Desa/kelurahan'),text('zone','Zona layanan'),choice('type','Jenis',['HOUSEHOLD','BUSINESS']),choice('subscriptionPlan','Paket',plans),n('membersCount','Jumlah anggota',1,'1'),{key:'lat',label:'Latitude terkonfirmasi',type:'number',step:'any'},{key:'lng',label:'Longitude terkonfirmasi',type:'number',step:'any'}]},
 {label:'Perbarui profil warga',path:'/households/:id',method:'PATCH',roles:people,fields:[id('Warga'),text('headName','Nama',true),text('address','Alamat',true),text('phone','Telepon',true),text('village','Desa',true),text('zone','Zona',true)]},
 {label:'Ubah paket iuran',path:'/households/:id',method:'PATCH',roles:[...people,'TREASURER'],fields:[id('Warga'),choice('subscriptionPlan','Paket',plans)]},
 {label:'Ubah status pelanggan',path:'/households/:id',method:'PATCH',roles:people,fields:[id('Warga'),{key:'active',label:'Aktif',type:'bool'}]},
 {label:'Tambah armada',path:'/vehicles',roles:ops,fields:[text('plateNumber','Nomor polisi'),text('name','Nama armada'),choice('type','Jenis',['Motor Roda Tiga','Pick-up','Dump Truck']),n('capacityKg','Kapasitas kg',1),{key:'lat',label:'Latitude titik awal (opsional)',type:'number',step:'any',optional:true},{key:'lng',label:'Longitude titik awal (opsional)',type:'number',step:'any',optional:true}]},
 {label:'Jadwalkan maintenance',path:'/maintenance',roles:ops,fields:[select('vehicleId','Armada','Armada'),{key:'scheduledDate',label:'Tanggal',type:'date'},text('description','Jenis perawatan')]},
 {label:'Status maintenance',path:'/maintenance/:id/transition',roles:ops,fields:[id('Maintenance',status('PLANNED','IN_PROGRESS')),choice('status','Status',['IN_PROGRESS','COMPLETED']),text('notes','Catatan pemeriksaan')]},
 {label:'Checklist APD petugas',path:'/safety-checks',roles:ops,fields:[select('collectorId','Petugas','Petugas',active),...['gloves','mask','boots','vest','tools'].map((key,i):Field=>({key,label:['Sarung tangan','Masker','Sepatu','Rompi','Peralatan'][i],type:'bool'})),{key:'notes',label:'Catatan',initial:'-'}]},
 {label:'Perbarui data armada',path:'/vehicles/:id',method:'PATCH',roles:ops,fields:[id('Armada'),text('name','Nama armada',true),text('plateNumber','Nomor polisi',true),{...n('capacityKg','Kapasitas kg',1),optional:true},{...n('odometerKm','Odometer km',0,'1'),optional:true},{...n('fuelPercent','BBM %',0,'1'),optional:true},{key:'lat',label:'Latitude titik awal',type:'number',step:'any',optional:true},{key:'lng',label:'Longitude titik awal',type:'number',step:'any',optional:true}]},
 {label:'Perbarui petugas / armada',path:'/collectors/:id',method:'PATCH',roles:ops,fields:[id('Petugas'),text('name','Nama petugas',true),text('phone','Telepon',true),{...select('vehicleId','Armada','Armada'),optional:true}]},
 {label:'Tambah petugas',path:'/collectors',roles:ops,fields:[text('name','Nama'),text('phone','Telepon'),{...select('vehicleId','Armada','Armada'),optional:true}]},
 {label:'Status armada',path:'/vehicles/:id',method:'PATCH',roles:ops,fields:[id('Armada'),choice('status','Status',['AVAILABLE','ASSIGNED','ON_ROUTE','FULL','MAINTENANCE','BROKEN'])]},
 {label:'Absensi petugas',path:'/collectors/:id',method:'PATCH',roles:ops,fields:[id('Petugas'),choice('attendanceStatus','Kehadiran',['PRESENT','ON_DUTY','LEAVE','OFF'])]},
 {label:'Optimasi rute melalui jalan (GPS/koordinat awal diperlukan)',path:'/routes/:id/road-plan',roles:ops,fields:[id('Rute',status('PLANNED'))]},
 {label:'Buat rute pengangkutan',path:'/routes',roles:ops,fields:[text('name','Nama rute'),text('zone','Zona'),{key:'date',label:'Tanggal',type:'date'},select('collectorId','Petugas','Petugas',active),select('vehicleId','Armada','Armada',r=>!['FULL','MAINTENANCE','BROKEN'].includes(String(r.status))),{key:'pickupIds',label:'Pilih pickup satu jenis sampah (urutan daftar)',type:'multiselect',source:'Penjemputan',filter:r=>status('REPORTED','SCHEDULED','RESCHEDULED','FAILED_PICKUP','ASSIGNED')(r)&&r.wasteType!=='B3_SPECIAL'},choice('ordering','Urutan rute',['MANUAL','OPTIMIZED']),{...n('estimatedLoadKg','Perkiraan total muatan kg (opsional, bukan hasil timbang)',0.001),optional:true}]},
 {label:'Jalankan rutinitas layanan hari ini',path:'/operations/routine',roles:root,fields:[n('weeklyDay','Hari pengambilan anorganik: Senin=1 … Minggu=7',1,'1')]},
 {label:'Jadwalkan / jadwalkan ulang pickup',path:'/pickups/:id/schedule',roles:ops,fields:[id('Penjemputan',r=>status('REPORTED','SCHEDULED','RESCHEDULED','FAILED_PICKUP')(r)&&r.wasteType!=='B3_SPECIAL'),{key:'date',label:'Tanggal jadwal',type:'date'}]},
 {label:'Tugaskan pickup',path:'/pickups/:id/assign',roles:ops,fields:[id('Penjemputan',r=>status('REPORTED','SCHEDULED','RESCHEDULED','FAILED_PICKUP','ASSIGNED')(r)&&r.wasteType!=='B3_SPECIAL'),select('collectorId','Petugas','Petugas',active),select('vehicleId','Kendaraan','Armada',r=>!['FULL','MAINTENANCE','BROKEN'].includes(String(r.status)))]},
 {label:'Mulai perjalanan',path:'/pickups/:id/transition',roles:collector,offline:true,fields:[id('Penjemputan',status('ASSIGNED')),choice('status','Status',['ON_ROUTE'])]},
 {label:'Tiba di rumah',path:'/pickups/:id/transition',roles:collector,offline:true,fields:[id('Penjemputan',status('ON_ROUTE')),choice('status','Status',['ARRIVED'])]},
 {label:'Verifikasi pengambilan',path:'/pickups/:id/verify',roles:collector,offline:true,fields:[id('Penjemputan',status('ARRIVED')),choice('rating','Kualitas pemilahan',['EXCELLENT','GOOD','CONTAMINATED','UNSORTED']),{key:'contaminations',label:'Kontaminasi (opsional; pisahkan koma: PLASTIC, DIAPERS, GLASS, METAL, HAZARDOUS, OTHER)',type:'list',optional:true},text('notes','Catatan',true)]},
 {label:'Pickup gagal',path:'/pickups/:id/fail',roles:collector,offline:true,fields:[id('Penjemputan',status('ASSIGNED','ON_ROUTE','ARRIVED')),choice('reason','Alasan',['NOT_FOUND','NOT_PUT_OUT','UNSORTED','ACCESS_BLOCKED','VEHICLE_FULL','VEHICLE_BROKEN','ROAD_IMPASSABLE','HAZARDOUS_CONDITION','OTHER']),text('notes','Catatan')]},
 {label:'Serah terima ke TPS',path:'/pickups/:id/transition',roles:collector,offline:true,fields:[id('Penjemputan',status('COLLECTED')),choice('status','Status',['DELIVERED_TO_TPS'])]},
 {label:'Tambah material bank sampah',path:'/materials',roles:bank,fields:[text('code','Kode'),text('name','Material'),choice('category','Kategori',materials),text('unit','Satuan'),text('grade','Grade'),n('purchasePricePerKg','Harga beli Rp/kg',0,'1'),n('sellingPricePerKg','Harga jual Rp/kg',0,'1')]},
 {label:'Perbarui metadata material',path:'/materials/:id',method:'PATCH',roles:bank,fields:[id('Material'),text('name','Nama material',true),text('grade','Grade',true)]},
 {label:'Ajukan perubahan harga',path:'/price-changes',roles:bank,fields:[select('materialId','Material','Material'),n('purchasePricePerKg','Harga beli Rp/kg',0,'1'),n('sellingPricePerKg','Harga jual Rp/kg',0,'1'),text('reason','Alasan perubahan')]},
 {label:'Persetujuan harga',path:'/price-changes/:id/decide',roles:root,fields:[id('Riwayat harga',status('PENDING')),choice('decision','Keputusan',['APPROVED','REJECTED']),text('reason','Catatan keputusan (peninjau berbeda)')]},
 {label:'Setoran bank sampah',path:'/waste-bank/transactions',roles:[...bank,'TREASURER'],fields:[select('householdId','Nasabah','Warga',active),select('materialId','Material','Material'),n('grossWeightKg','Bruto kg',0.01),n('deductionKg','Potongan kg'),text('notes','Catatan',true)]},
 {label:'Penarikan tabungan',path:'/waste-bank/withdraw',roles:money,fields:[select('householdId','Nasabah','Warga',active),n('amountRp','Nominal Rp',1,'1')]},
 {label:'Koreksi transaksi bank sampah (void)',path:'/waste-bank/transactions/:id/void',roles:root,fields:[id('Bank sampah',r=>!r.voided)]},
 {label:'Tambah pengepul',path:'/offtakers',roles:[...bank,'TREASURER'],fields:[text('name','Nama kontak'),text('companyName','Perusahaan'),text('phone','Telepon'),{key:'materialsAccepted',label:'Kode, nama, atau kategori material diterima (pisahkan koma)',type:'list'},text('paymentTerm','Termin pembayaran'),choice('contractStatus','Status kontrak',['ACTIVE','TRIAL','EXPIRED'])]},
 {label:'Perbarui kontrak pengepul',path:'/offtakers/:id',method:'PATCH',roles:[...bank,'TREASURER'],fields:[id('Pengepul'),choice('contractStatus','Status kontrak',['ACTIVE','TRIAL','EXPIRED']),text('paymentTerm','Termin pembayaran',true),{key:'materialsAccepted',label:'Kode/nama/kategori material (pisahkan koma)',type:'list',optional:true}]},
 {label:'Penjualan material',path:'/offtakers/sales',roles:[...bank,'TREASURER'],fields:[select('offtakerId','Pengepul','Pengepul',r=>r.contractStatus==='ACTIVE'),select('materialId','Material','Material'),n('weightKg','Berat kg',0.01),n('salePricePerKg','Harga Rp/kg',1,'1'),choice('paymentMode','Pembayaran',['CASH','CREDIT']),text('paymentReference','Referensi (jika ada)',true)]},
 {label:'Pelunasan piutang pengepul',path:'/offtakers/sales/:id/settle',roles:money,fields:[id('Penjualan',r=>r.paymentStatus==='UNPAID'),text('reference','Referensi pembayaran')]},
 {label:'Penimbangan TPS',path:'/tps/weighing',roles:tps,fields:[{...select('routeId','Rute selesai (opsional)','Rute',status('COMPLETED')),optional:true},text('vehiclePlate','Nomor polisi'),text('collectorName','Petugas'),text('routeZone','Zona'),choice('wasteType','Jenis sampah',waste),n('grossKg','Bruto kg',0.01),n('tareKg','Tara kg'),text('externalTicketRef','No. tiket eksternal (opsional)',true)]},
 {label:'Mulai batch pengolahan',path:'/tps/batches',roles:tps,fields:[select('sourceWeighingId','Sumber penimbangan','Penimbangan'),choice('method','Metode',batch),n('inputKg','Berat masuk kg',0.01),text('notes','Catatan')]},
 {label:'Panen batch',path:'/tps/batches/:id/harvest',roles:tps,fields:[id('Batch',r=>r.status!=='HARVESTED'),n('outputKg','Hasil kg'),n('residueKg','Residu kg')]},
 {label:'Pengiriman residu',path:'/tps/residue-transfer',roles:tps,fields:[n('weightKg','Berat kg',0.01),text('vehiclePlate','Nomor polisi'),text('destinationTpa','Tujuan TPA'),text('notes','Catatan',true)]},
 {label:'Catat mutasi kas',path:'/finance/cashflow',roles:money,fields:[choice('type','Jenis',['INCOME','EXPENSE']),choice('category','Kategori',['COMPOST_SALE','MAGGOT_SALE','SALARY','FUEL_MAINTENANCE','ELECTRICITY_UTILITY','OPERATIONAL_OTHER']),text('title','Uraian'),n('amountRp','Nominal Rp',1,'1'),{key:'date',label:'Tanggal',type:'date'}]},
 {label:'Terbitkan tagihan bulanan',path:'/finance/subscriptions/generate',roles:money,fields:[text('period','Periode YYYY-MM')]},
 {label:'Bayar iuran',path:'/finance/subscriptions',roles:money,fields:[select('householdId','Warga','Warga',active),text('period','Periode YYYY-MM')]},
 {label:'Tangani pengaduan',path:'/complaints/:id',method:'PATCH',roles:people,fields:[id('Pengaduan',r=>r.status!=='CLOSED'),choice('status','Status',['ASSIGNED','IN_PROGRESS','RESOLVED','CLOSED']),text('assignedStaff','Petugas',true),text('resolutionNotes','Catatan',true)]},
 {label:'Tambah reward',path:'/rewards/catalog',roles:bank,fields:[text('name','Nama reward'),choice('category','Kategori',['SEED','FERTILIZER','GARDEN_KIT','GROCERY']),n('pointsRequired','Poin dibutuhkan',1,'1'),n('stock','Stok',0,'1'),text('description','Deskripsi'),{key:'imageUrl',label:'URL gambar',optional:true,initial:''}]},
 {label:'Ajukan stok awal historis reward',path:'/rewards/opening-reviews',roles:bank,fields:[select('rewardId','Reward','Kandidat stok awal reward',status('REVIEW_REQUIRED')),n('openingStock','Stok awal historis (selisih ledger, bukan stok saat ini)',0,'1'),text('reference','Referensi dokumen historis'),text('reason','Alasan pengakuan stok awal')]},
 {label:'Putuskan stok awal historis reward',path:'/rewards/opening-reviews/:id/decide',roles:root,fields:[id('Stok awal reward',status('PENDING')),choice('decision','Keputusan',['APPROVED','REJECTED']),text('reason','Catatan verifikasi (pemeriksa berbeda)')]},
 {label:'Tambah stok reward',path:'/rewards/catalog/:id/restock',roles:bank,fields:[id('Reward'),n('quantity','Jumlah unit',1,'1'),text('reason','Alasan penambahan stok')]},
 {label:'Batalkan penukaran dan kembalikan poin',path:'/rewards/redemptions/:id/cancel',roles:root,fields:[id('Penukaran',status('PENDING','READY_FOR_PICKUP')),text('reason','Alasan pembatalan')]},
 {label:'Ajukan saldo awal historis warga',path:'/finance/opening-reviews',roles:money,fields:[select('householdId','Warga','Warga'),n('bankRp','Selisih saldo awal Rp (bukan saldo total)',0,'1'),n('points','Selisih Green Point',0,'1'),text('reference','Referensi dokumen historis'),text('reason','Alasan pengakuan saldo awal')]},
 {label:'Putuskan saldo awal historis',path:'/finance/opening-reviews/:id/decide',roles:root,fields:[id('Saldo awal',status('PENDING')),choice('decision','Keputusan',['APPROVED','REJECTED']),text('reason','Catatan verifikasi dokumen (pemeriksa berbeda)')]},
 {label:'Ajukan rekonsiliasi FIFO historis',path:'/finance/historical-reviews',roles:money,fields:[choice('kind','Jenis',['FIFO']),select('targetId','Material','Material'),text('reference','Referensi dokumen lot dan urutan tanggal'),text('reason','Alasan dan verifikasi COGS')]},
 {label:'Ajukan kas historis belum dicatat',path:'/finance/historical-reviews',roles:money,fields:[choice('kind','Sumber',['SALE','INVOICE','WITHDRAWAL','WITHDRAWAL_REVERSAL']),text('targetId','ID transaksi sumber (dari temuan rekonsiliasi)'),text('reference','Referensi bukti kas'),text('reason','Alasan pengakuan')]},
 {label:'Putuskan rekonsiliasi historis',path:'/finance/historical-reviews/:id/decide',roles:root,fields:[id('Rekonsiliasi historis',status('PENDING')),choice('decision','Keputusan',['APPROVED','REJECTED']),text('reason','Catatan verifikasi independen')]},
 {label:'Koreksi kas manual (transaksi pembalik)',path:'/finance/cashflow/:id/reverse',roles:root,fields:[id('Kas',r=>!r.reversalOf&&['COMPOST_SALE','MAGGOT_SALE','SALARY','FUEL_MAINTENANCE','ELECTRICITY_UTILITY','OPERATIONAL_OTHER'].includes(String(r.category))),text('reason','Alasan koreksi')]},
 {label:'Tukar Green Point',path:'/rewards/redemptions',roles:[...bank,...citizen],fields:[select('householdId','Nasabah','Warga',active),select('rewardId','Reward','Reward',r=>Number(r.stock)>0)]},
 {label:'Status penukaran reward',path:'/rewards/redemptions/:id/transition',roles:bank,fields:[id('Penukaran',status('PENDING','READY_FOR_PICKUP')),choice('status','Status',['READY_FOR_PICKUP','COLLECTED'])]},
 {label:'Perbarui laporan pickup',path:'/pickups/:id',method:'PATCH',roles:[...ops,...citizen],fields:[id('Penjemputan',status('REPORTED','SCHEDULED')),n('bagCount','Jumlah kantong',1,'1'),n('estVolumeLiters','Perkiraan volume liter',1),text('notes','Catatan',true)]},
 {label:'Batalkan laporan warga',path:'/pickups/:id',method:'DELETE',roles:[...ops,...citizen],fields:[id('Penjemputan',status('REPORTED','SCHEDULED'))]}
];
const accountRoles=['FIELD_COORDINATOR','COLLECTOR','TPS_OPERATOR','WASTE_BANK_OPERATOR','TREASURER','CITIZEN','BUSINESS_PARTNER'];
const input='w-full border rounded-lg bg-white p-3';
function rowLabel(r:Row){return String(r.headName||r.householdName||r.rewardName||r.name||r.companyName||r.ticketNo||r.code||r.plateNumber||r.materialName||r.id)+' · '+String(r.status||r.role||r.wasteType||'');}
function MultiTicketBatchForm({weighings,busy,online,submit}:{weighings:Row[];busy:boolean;online:boolean;submit:(path:string,body:Record<string,unknown>,method:string,offline:boolean)=>Promise<boolean>}){
 const [method,setMethod]=useState('COMPOST_AEROBIC');
 const [notes,setNotes]=useState('');
 const [rows,setRows]=useState<Array<{weighingId:string;inputKg:string}>>([{weighingId:'',inputKg:''},{weighingId:'',inputKg:''}]);
 const [msg,setMsg]=useState('');
 async function onSubmit(e:FormEvent){
  e.preventDefault();setMsg('');
  const valid=rows.filter(r=>r.weighingId&&Number(r.inputKg)>0).map(r=>({weighingId:r.weighingId,inputKg:Number(r.inputKg)}));
  if(valid.length===0){setMsg('Tambahkan minimal satu tiket penimbangan dengan berat positif.');return;}
  if(new Set(valid.map(r=>r.weighingId)).size!==valid.length){setMsg('Tiket penimbangan tidak boleh duplikat.');return;}
  const ok=await submit('/tps/batches',{method,notes:notes||'-',sourceInputs:valid},'POST',false);
  if(ok){setNotes('');setRows([{weighingId:'',inputKg:''},{weighingId:'',inputKg:''}]);}
 }
 return <form onSubmit={onSubmit} className="border rounded-xl p-4 space-y-3"><h3 className="font-semibold">Mulai batch multi-tiket</h3>
  <p className="text-xs text-slate-600">Gabungkan beberapa tiket penimbangan ke satu batch pengolahan dengan alokasi berat per tiket.</p>
  <label className="block text-sm">Metode<select className={input} value={method} onChange={e=>setMethod(e.target.value)}>{batch.map(m=><option key={m} value={m}>{m}</option>)}</select></label>
  <div className="space-y-2">{rows.map((r,idx)=><div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
   <select className={input+' sm:col-span-2'} value={r.weighingId} onChange={e=>setRows(prev=>prev.map((x,i)=>i===idx?{...x,weighingId:e.target.value}:x))}><option value="">Pilih tiket timbang</option>{weighings.map(w=><option key={String(w.id)} value={String(w.id)}>{String(w.vehiclePlate)} · {String(w.wasteType)} · Netto {String(w.netKg)} kg</option>)}</select>
   <input className={input} type="number" min={0.01} step="any" placeholder="Berat kg" value={r.inputKg} onChange={e=>setRows(prev=>prev.map((x,i)=>i===idx?{...x,inputKg:e.target.value}:x))}/>
  </div>)}</div>
  <div className="flex flex-wrap gap-2"><button type="button" className="border rounded-lg px-3 py-2 text-xs min-h-[44px]" onClick={()=>setRows(prev=>[...prev,{weighingId:'',inputKg:''}])}>+ Tambah tiket</button>{rows.length>1&&<button type="button" className="border rounded-lg px-3 py-2 text-xs min-h-[44px]" onClick={()=>setRows(prev=>prev.slice(0,-1))}>Hapus baris terakhir</button>}</div>
  <label className="block text-sm">Catatan<input className={input} value={notes} onChange={e=>setNotes(e.target.value)} required/></label>
  {msg&&<p role="alert" className="text-xs text-red-700">{msg}</p>}
  <button disabled={busy||!online} className="w-full sm:w-auto rounded-lg bg-emerald-700 text-white p-3 font-semibold disabled:opacity-50">Simpan batch multi-tiket</button>
 </form>;
}
function ActionForm({action,data,busy,online,consent,submit}:{action:Action;data:Record<string,Row[]>;busy:boolean;online:boolean;consent:boolean;submit:(path:string,body:Record<string,unknown>,method:string,offline:boolean)=>Promise<boolean>}){
 const [message,setMessage]=useState('');
 const [role,setRole]=useState('FIELD_COORDINATOR');
 const fields=action.path==='/accounts'?action.fields.filter(f=>f.key!=='householdId'&&f.key!=='collectorId'||f.key==='householdId'&&citizen.includes(role)||f.key==='collectorId'&&role==='COLLECTOR'):action.fields;
 async function send(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setMessage('');
  const form=e.currentTarget,raw=new FormData(form),body:Record<string,unknown>={};
  let path=action.path;
  for(const field of fields){
   if(field.type==='multiselect'){const values=raw.getAll(field.key).map(String);if(!values.length){setMessage('Pilih minimal satu data untuk '+field.label);return;}body[field.key]=values;continue;}
   const value=String(raw.get(field.key)??'');
   if(field.key==='_id'){path=path.replace(':id',encodeURIComponent(value));continue;}
   if(field.optional&&!value){if(field.key==='imageUrl')body[field.key]='';continue;}
   body[field.key]=field.type==='number'?Number(value):field.type==='bool'?value==='true':field.type==='list'?value.split(',').map(v=>v.trim()).filter(Boolean):value;
  }
  if(path.includes(':id')){setMessage('Pilih data terlebih dahulu');return;}
  const ok=await submit(path,body,action.method||'POST',!!action.offline);
  if(ok){form.reset();setRole('FIELD_COORDINATOR');}
  else if(action.path==='/accounts'||action.path.startsWith('/accounts/')){const password=form.elements.namedItem('password') as HTMLInputElement|null;if(password)password.value='';}
 }
 return <form onSubmit={send} className="border rounded-xl p-4 space-y-3"><h3 className="font-semibold">{action.label}</h3>
 {fields.map(f=><label className="block text-sm" key={f.key}>{f.label}
 {f.type==='multiselect'?<div className="max-h-64 overflow-y-auto border rounded-lg p-2 space-y-1">{(data[f.source||'']||[]).filter(f.filter||(()=>true)).map(r=><label key={String(r.id)} className="flex gap-3 items-start p-2 rounded-lg bg-slate-50"><input type="checkbox" name={f.key} value={String(r.id)} className="mt-1 w-5 h-5 shrink-0"/><span className="break-words">{rowLabel(r)}</span></label>)}</div>:f.options||f.source||f.type==='bool'?<select className={input} name={f.key} required={!f.optional} defaultValue={f.key==='role'?'FIELD_COORDINATOR':f.options?.length===1?f.options[0]:''} onChange={f.key==='role'?e=>setRole(e.target.value):undefined}>
 {f.options?.length!==1&&<option value="">{f.optional?'Tidak dipilih':'Pilih'}</option>}
 {f.source?(data[f.source]||[]).filter(f.filter||(()=>true)).map(r=><option key={String(r.id)} value={String(r.id)}>{rowLabel(r)}</option>):(f.options||['true','false']).map(v=><option key={v} value={v}>{v}</option>)}</select>:
 <input className={input} name={f.key} type={f.type==='list'?'text':f.type||'text'} required={!f.optional} min={f.min} step={f.step} minLength={f.type==='password'?12:undefined} autoComplete={f.type==='password'?'new-password':undefined} defaultValue={f.initial}/>}
 </label>)}
 {message&&<p role="alert">{message}</p>}
 <button disabled={busy||(!online&&!(action.offline&&consent))} className="w-full sm:w-auto rounded-lg bg-emerald-700 text-white p-3 font-semibold disabled:opacity-50">{!online?'Simpan antrean':'Simpan ke server'}</button>
 </form>;
}
export function OperationPanel({role,data,busy,online,consent,submit}:{role:string;data:Record<string,Row[]>;busy:boolean;online:boolean;consent:boolean;submit:(path:string,body:Record<string,unknown>,method:string,offline:boolean)=>Promise<boolean>}){
 const available=actions.filter(a=>a.roles.includes(role));
 if(root.includes(role)){
  const roles=role==='SUPER_ADMIN'?['VILLAGE_ADMIN','TPS_MANAGER',...accountRoles]:accountRoles;
  available.push({label:'Buat akun operasional',path:'/accounts',roles:root,fields:[text('name','Nama'),{key:'email',label:'Email',type:'email'},choice('role','Role',roles),{key:'password',label:'Kata sandi awal',type:'password'},select('householdId','Warga / mitra','Warga',active),select('collectorId','Petugas','Petugas',active)]});
  available.push({label:'Aktifkan / nonaktifkan akun',path:'/accounts/:id',method:'PATCH',roles:root,fields:[id('Akun'),{key:'active',label:'Aktif',type:'bool'}]});
  available.push({label:'Reset kata sandi akun',path:'/accounts/:id',method:'PATCH',roles:root,fields:[id('Akun'),{key:'password',label:'Kata sandi baru',type:'password'}]});
 }
 const [selected,setSelected]=useState(''),[group,setGroup]=useState('Semua'),[query,setQuery]=useState(''),[multiBatch,setMultiBatch]=useState(false);
 const module=(a:Action)=>a.path.startsWith('/accounts')?'Akun':/^\/(households|complaints)/.test(a.path)?'Warga & pengaduan':/^\/(pickups|routes|vehicles|collectors|maintenance|safety-checks|operations)/.test(a.path)?'Pengangkutan':/^\/(materials|price-changes|waste-bank|offtakers)/.test(a.path)?'Bank sampah':a.path.startsWith('/finance')?'Keuangan':a.path.startsWith('/tps')?'TPS & gudang':'Reward';
 const groups=['Semua',...new Set(available.map(module))];const filtered=available.filter(a=>(group==='Semua'||module(a)===group)&&a.label.toLowerCase().includes(query.toLowerCase()));
 const action=available.find(a=>a.label===selected);
 if(!available.length)return null;
 return <section className="bg-white rounded-xl p-4 space-y-3"><h2 className="font-bold text-lg">Tindakan operasional</h2>
 <div className="flex gap-2 flex-wrap" aria-label="Kategori pekerjaan">{groups.map(g=><button key={g} className={'rounded-full px-3 py-2 text-sm border '+(group===g?'bg-emerald-700 text-white':'bg-white')} onClick={()=>{setGroup(g);setSelected('');}} aria-pressed={group===g}>{g}</button>)}</div><label className="block text-sm">Cari tindakan<input type="search" className={input} value={query} onChange={e=>{setQuery(e.target.value);setSelected('');}}/></label><label className="block text-sm">Pilih pekerjaan<select className={input} value={selected} onChange={e=>{setSelected(e.target.value);setMultiBatch(false);}} disabled={busy}><option value="">Pilih tindakan</option>{filtered.map(a=><option key={a.label}>{a.label}</option>)}</select></label>
 {action?.path==='/tps/batches'&&<label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={multiBatch} onChange={e=>setMultiBatch(e.target.checked)}/>Gunakan mode multi-tiket (sourceInputs)</label>}
 {action&&(action.path==='/tps/batches'&&multiBatch?<MultiTicketBatchForm weighings={data['Penimbangan']||[]} busy={busy} online={online} submit={submit}/>:<ActionForm key={action.label} action={action} data={data} busy={busy} online={online} consent={consent} submit={submit}/>)}
 </section>;
}
