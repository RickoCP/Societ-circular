import {Router} from 'express';
import {randomUUID,randomBytes,scrypt} from 'node:crypto';
import {promisify} from 'node:util';
import {authorizeRoles,isDemoMode,type AuthenticatedRequest} from './authMiddleware.ts';
import {listManagedAccounts,createManagedAccount,changeManagedAccount,manageableRoles} from './accountStore.ts';
import type {UserRole} from '../types/index.ts';
const derive=promisify(scrypt);
async function passwordHash(password:string){const salt=randomBytes(16);const digest=await derive(password,salt,64) as Buffer;return salt.toString('hex')+':'+digest.toString('hex');}
const validPassword=(v:unknown):v is string=>typeof v==='string'&&v.length>=12&&v.length<=128;
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(v);
const keys=(v:unknown,allowed:string[])=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>allowed.includes(k));
export const accountRouter=Router();
accountRouter.use(authorizeRoles('TPS_MANAGER'));
accountRouter.use((_req,res,next)=>{res.set('Cache-Control','no-store');if(isDemoMode()){res.status(403).json({error:'Pengelolaan akun hanya tersedia dalam mode operasional'});return;}next();});
accountRouter.get('/',async(req:AuthenticatedRequest,res)=>{
 try{res.json({accounts:await listManagedAccounts(req.user!),roles:manageableRoles(req.user!)});}
 catch{res.status(503).json({error:'Layanan akun tidak tersedia'});}
});
accountRouter.post('/',async(req:AuthenticatedRequest,res)=>{
 const b=req.body;
 if(!keys(b,['name','email','role','password','householdId','collectorId'])||typeof b.name!=='string'||!b.name.trim()||b.name.length>150||
 typeof b.email!=='string'||b.email.length>254||!/^\S+@\S+\.\S+$/.test(b.email)||!manageableRoles(req.user!).includes(b.role)||!validPassword(b.password)){
  res.status(400).json({error:'Nama, email, role atau kata sandi tidak valid (minimal 12 karakter)'});return;
 }
 const householdRole=['CITIZEN','BUSINESS_PARTNER'].includes(b.role);
 if(householdRole!==validId(b.householdId)||(b.role==='COLLECTOR')!==validId(b.collectorId)||
 (!householdRole&&b.householdId!==undefined)||(b.role!=='COLLECTOR'&&b.collectorId!==undefined)){
  res.status(400).json({error:'Hubungkan akun ke data warga atau petugas sesuai role'});return;
 }
 try{
  const id=randomUUID();
  await createManagedAccount(req.user!,{id,name:b.name.trim(),email:b.email.trim().toLowerCase(),role:b.role as UserRole,tenantId:req.user!.tenantId,passwordHash:await passwordHash(b.password),householdId:b.householdId,collectorId:b.collectorId});
  res.status(201).json({id,success:true});
 }catch{res.status(409).json({error:'Akun tidak dapat dibuat; periksa email dan relasi warga/petugas'});}
});
accountRouter.patch('/:id',async(req:AuthenticatedRequest,res)=>{
 const b=req.body;
 if(!validId(req.params.id)||!keys(b,['active','password'])||(!('active'in b)&&!('password'in b))||
 ('active'in b&&typeof b.active!=='boolean')||('password'in b&&!validPassword(b.password))){
  res.status(400).json({error:'Perubahan akun tidak valid'});return;
 }
 try{await changeManagedAccount(req.user!,req.params.id,{active:b.active,passwordHash:b.password?await passwordHash(b.password):undefined});res.json({success:true});}
 catch{res.status(409).json({error:'Akun tidak dapat diubah'});}
});
