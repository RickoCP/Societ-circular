import type { Request, Response, NextFunction } from 'express';
import { bootstrapAccounts, consumeAttempt, findAccount, saveSession, findSession, deleteSession, pruneAuth } from './accountStore.ts';
import { randomBytes, scryptSync, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import type { UserRole } from '../types/index.ts';
import type { Tps3rDatabaseRepository } from '../db/repository.ts';
import { CURRENT_USER_SESSIONS } from '../mock/seedData.ts';

export const isDemoMode = () => process.env.SOCIET_DEMO_MODE === 'true';
const roles = new Set(Object.keys(CURRENT_USER_SESSIONS));
export interface Principal { id: string; name: string; role: UserRole; tenantId: string; householdId?: string; collectorId?: string }
interface Account extends Principal { email: string; passwordHash: string }
export interface AuthenticatedRequest extends Request { user?: Principal; repository?: Tps3rDatabaseRepository; sessionHash?: string }
const sessions = new Map<string, {user: Principal; expires: number}>();
const attempts = new Map<string,{count:number; until:number}>();
const hash = (token:string) => createHash('sha256').update(token).digest('hex');
const validId = (v:unknown) => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(v);
export function accounts(): Account[] {
  const raw: unknown = JSON.parse(process.env.SOCIET_ACCOUNTS_JSON || '[]');
  if (!Array.isArray(raw)) throw new Error('Invalid account configuration');
  const seen = new Set<string>();
  return raw.map(a => {
    if (!a || !validId(a.id) || !validId(a.tenantId) || typeof a.name !== 'string' || typeof a.email !== 'string' ||
      !roles.has(a.role) || typeof a.passwordHash !== 'string' || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(a.passwordHash) ||
      (['CITIZEN','BUSINESS_PARTNER'].includes(a.role) && !validId(a.householdId)) ||
      (a.role === 'COLLECTOR' && !validId(a.collectorId))) throw new Error('Invalid account configuration');
    const email = a.email.trim().toLowerCase();
    if (seen.has(email)) throw new Error('Duplicate account email');
    seen.add(email);
    return {...a,email};
  });
}
export function validateAuthConfig() {
  if (!isDemoMode() && !accounts().length) throw new Error('SOCIET_ACCOUNTS_JSON required in operational mode');
}
export function verifyPassword(password: string, encoded: string): boolean {
  const [salt, digest] = encoded.split(':');
  if (!/^[a-f0-9]{32}$/.test(salt || '') || !/^[a-f0-9]{128}$/.test(digest || '')) return false;
  return timingSafeEqual(scryptSync(password, Buffer.from(salt,'hex'), 64), Buffer.from(digest,'hex'));
}
const scryptAsync=promisify(scrypt);
async function verifyPasswordAsync(password:string,encoded:string){
 const [salt,digest]=encoded.split(':');
 if(!/^[a-f0-9]{32}$/.test(salt||'')||!/^[a-f0-9]{128}$/.test(digest||''))return false;
 const derived=await scryptAsync(password,Buffer.from(salt,'hex'),64) as Buffer;
 return timingSafeEqual(derived,Buffer.from(digest,'hex'));
}
export async function initOperationalAccounts(){if(!isDemoMode()){await bootstrapAccounts(accounts());await pruneAuth();}}
export async function login(req: Request, res: Response) {
 try {
  const {email,password} = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || email.length > 254 || password.length > 256 || !password) {
    res.status(400).json({error:'Email dan kata sandi wajib diisi'}); return;
  }
  const now = Date.now();
  for (const [key,value] of attempts) if (value.until <= now) attempts.delete(key);
  for (const [key,value] of sessions) if (value.expires <= now) sessions.delete(key);
  const key = (req.ip || 'unknown')+'|'+email.trim().toLowerCase();
  if(!isDemoMode() && (!await consumeAttempt(hash('ip:'+ (req.ip||'unknown')),100)||!await consumeAttempt(hash('account:'+email.trim().toLowerCase()),10))){res.status(429).json({error:'Terlalu banyak percobaan masuk'});return;}
  if(!attempts.has(key)&&attempts.size>=10000){res.status(503).json({error:'Layanan masuk sibuk'});return;}
  const attempt = attempts.get(key) || {count:0,until:now+600000};
  if (attempt.count >= 10) {res.status(429).json({error:'Terlalu banyak percobaan masuk'});return;}
  attempt.count++; attempts.set(key,attempt);
  let user: Principal | undefined;
  let verifiedHash:string|undefined;
  if (isDemoMode()) {
    const a = Object.values(CURRENT_USER_SESSIONS).find(a => a.email.toLowerCase() === email.trim().toLowerCase());
    if (a && password === 'password123') user = {id:a.id,name:a.name,role:a.role,tenantId:'tenant_001',householdId:a.householdId,collectorId:a.role==='COLLECTOR'?a.id:undefined};
  } else {
    const a = await findAccount(email.trim().toLowerCase());
    const ok = await verifyPasswordAsync(password, a?.passwordHash || '0'.repeat(32)+':'+'0'.repeat(128));
    if (a && ok) {verifiedHash=a.passwordHash;user = {id:a.id,name:a.name,role:a.role,tenantId:a.tenantId,householdId:a.householdId,collectorId:a.collectorId};}
  }
  if (!user) {res.status(401).json({error:'Email atau kata sandi tidak sesuai'});return;}
  if (sessions.size >= 10000) {res.status(503).json({error:'Kapasitas sesi penuh'});return;}
  attempts.delete(key);
  const token=randomBytes(32).toString('base64url');
  if(isDemoMode())sessions.set(hash(token),{user,expires:now+8*3600000});
  else if(!await saveSession(hash(token),user,now+8*3600000,verifiedHash!)){res.status(401).json({error:'Akun telah berubah; silakan masuk kembali'});return;}
  res.set('Cache-Control','no-store').json({token,user,expiresIn:28800});
 }catch{res.status(503).json({error:'Layanan autentikasi tidak tersedia'});}
}
export async function authenticateToken(req: AuthenticatedRequest,res:Response,next:NextFunction) {
 try{
  const value=req.get('authorization') || '';
  const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(value);
  const key=match?hash(match[1]):'';
  if(!isDemoMode()){
    const user=key?await findSession(key):undefined;
    if(!user){res.status(401).json({error:'Autentikasi diperlukan'});return;}
    req.user=user;req.sessionHash=key;next();return;
  }
  const session=sessions.get(key);
  if (!session || session.expires <= Date.now()) {
    if(key) sessions.delete(key);
    res.status(401).json({error:'Autentikasi diperlukan'});return;
  }
  req.user=session.user;req.sessionHash=key;next();
 }catch{res.status(503).json({error:'Layanan autentikasi tidak tersedia'});}
}
export async function logout(req:AuthenticatedRequest,res:Response) {
 try{if(req.sessionHash){if(isDemoMode())sessions.delete(req.sessionHash);else await deleteSession(req.sessionHash);}res.json({success:true});}
 catch{res.status(503).json({error:'Sesi belum dapat dicabut'});}
}
export function authorizeRoles(...allowed:UserRole[]) {
  return (req:AuthenticatedRequest,res:Response,next:NextFunction)=>{
    if (!req.user) {res.status(401).json({error:'Autentikasi diperlukan'});return;}
    // SUPER_ADMIN remains scoped to its assigned tenant; no cross-tenant override.
    if(req.user.role==='SUPER_ADMIN'||allowed.includes(req.user.role)) {next();return;}
    res.status(403).json({error:'Akses ditolak'});
  };
}
