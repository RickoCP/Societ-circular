export type AlertRow=Record<string,unknown>;
export type OperationalAlert={id:string;module:string;title:string;description:string;severity:'urgent'|'attention'|'info'};
const closed=new Set(['COLLECTED','DELIVERED_TO_TPS','WEIGHED','PROCESSED','CANCELLED']);
const day=(value:number)=>new Date(value).toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'});
export function buildAlerts(data:Record<string,AlertRow[]>,now=Date.now()):OperationalAlert[]{
 const alerts:OperationalAlert[]=[];
 const add=(module:string,row:AlertRow,title:string,description:string,severity:OperationalAlert['severity'])=>alerts.push({id:module+':'+String(row.id),module,title,description,severity});
 const today=day(now);
 for(const p of data.Penjemputan||[]){
  if(closed.has(String(p.status)))continue;
  const name=String(p.headName||p.householdCode||'Pickup');
  if(p.status==='FAILED_PICKUP')add('Penjemputan',p,'Pickup gagal',name+' · perlu penjadwalan ulang','urgent');
  else if(p.wasteType==='B3_SPECIAL')add('Penjemputan',p,'Perlu penanganan khusus',name+' · jangan angkut melalui rute reguler','attention');
  else if(p.slaStatus==='BREACH'||Number.isFinite(Date.parse(String(p.slaDeadline)))&&Date.parse(String(p.slaDeadline))<=now)add('Penjemputan',p,'SLA terlewati',name+' · '+String(p.wasteType),'urgent');
  else if(String(p.scheduledDate||'')===today)add('Penjemputan',p,'Jadwal hari ini',name,'info');
 }
 for(const i of data.Iuran||[])if(i.status==='UNPAID')add('Iuran',i,'Iuran belum lunas',String(i.period)+' · Rp '+Number(i.amountRp||0).toLocaleString('id-ID'),'attention');
 for(const m of data.Maintenance||[])if(m.status==='PLANNED'&&String(m.scheduledDate||'')<=today)add('Maintenance',m,'Maintenance jatuh tempo',String(m.vehiclePlate||'Armada'),'attention');
 for(const c of data.Pengaduan||[])if(!['RESOLVED','CLOSED'].includes(String(c.status))&&['EMERGENCY','HIGH'].includes(String(c.priority)))add('Pengaduan',c,'Pengaduan prioritas',String(c.ticketNo||'Tiket')+' · '+String(c.priority),'urgent');
 for(const r of data.Penukaran||[])if(r.status==='READY_FOR_PICKUP')add('Penukaran',r,'Reward siap diambil',String(r.rewardName||'Reward'),'info');
 for(const p of data['Riwayat harga']||[])if(p.status==='PENDING')add('Riwayat harga',p,'Pengajuan harga menunggu keputusan',String(p.materialName||'Material'),'attention');
 for(const p of data['Saldo awal']||[])if(p.status==='PENDING')add('Saldo awal',p,'Saldo awal menunggu keputusan',String(p.householdName||'Warga'),'attention');
 for(const p of data['Stok awal reward']||[])if(p.status==='PENDING')add('Stok awal reward',p,'Stok awal reward menunggu keputusan',String(p.rewardName||'Reward'),'attention');
 for(const p of data['Rekonsiliasi historis']||[])if(p.status==='PENDING')add('Rekonsiliasi historis',p,'Rekonsiliasi historis menunggu pemeriksaan',String(p.kind),'attention');
 const recon=data['Ringkasan rekonsiliasi']?.[0];
 if(recon?.status==='REVIEW_REQUIRED')add('Rekonsiliasi',recon,'Rekonsiliasi perlu diperiksa',String(recon.findingsCount||0)+' temuan tercatat','attention');
 const rank={urgent:0,attention:1,info:2};
 return alerts.sort((a,b)=>rank[a.severity]-rank[b.severity]||a.id.localeCompare(b.id));
}
