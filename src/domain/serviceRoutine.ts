export function jakartaDate(now=Date.now()):string{
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(now));
 return ['year','month','day'].map(t=>parts.find(p=>p.type===t)!.value).join('-');
}
export function eligibleForRoutine(p:{status:string;wasteType:string;slaDeadline:string},weeklyDay:number,now=Date.now()):boolean{
 if(!['REPORTED','FAILED_PICKUP'].includes(p.status)||p.wasteType==='B3_SPECIAL')return false;
 if(!Number.isInteger(weeklyDay)||weeklyDay<1||weeklyDay>7)throw new Error('Hari mingguan harus 1–7');
 if(p.wasteType==='ORGANIC')return true;
 if(p.wasteType!=='RECYCLABLE'&&p.wasteType!=='RESIDUE')return false;
 const due=Date.parse(p.slaDeadline);
 if(Number.isFinite(due)&&due<=now)return true;
 if(p.wasteType==='RESIDUE')return false;
 const weekday=new Date(jakartaDate(now)+'T00:00:00Z').getUTCDay()||7;
 return weekday===weeklyDay;
}
