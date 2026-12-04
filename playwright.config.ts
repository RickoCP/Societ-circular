import {defineConfig,devices} from '@playwright/test';
import {randomBytes,randomUUID,scryptSync} from 'node:crypto';
const url=process.env.SOCIET_E2E_DATABASE_URL;
if(!url||!new URL(url).pathname.endsWith('_test'))throw new Error('Use a dedicated SOCIET_E2E_DATABASE_URL database ending in _test');
const salt=randomBytes(16),password=process.env.SOCIET_E2E_PASSWORD||'synthetic-'+randomUUID(),email=process.env.SOCIET_E2E_EMAIL||'e2e-'+randomUUID()+'@example.invalid';
process.env.SOCIET_E2E_EMAIL=email;process.env.SOCIET_E2E_PASSWORD=password;
export default defineConfig({
 testDir:'./tests/browser',fullyParallel:false,workers:1,timeout:60000,retries:0,
 use:{baseURL:'http://127.0.0.1:4173',trace:'retain-on-failure',launchOptions:process.env.SOCIET_CHROMIUM_PATH?{executablePath:process.env.SOCIET_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']}:{}},
 projects:[{name:'mobile',use:{...devices['Pixel 7']}},{name:'desktop',use:{...devices['Desktop Chrome']}}],
 webServer:{command:'npm run start',url:'http://127.0.0.1:4173/api/health',reuseExistingServer:false,timeout:60000,
 env:{NODE_ENV:'production',PORT:'4173',SOCIET_DEMO_MODE:'false',DATABASE_URL:url,SOCIET_ACCOUNTS_JSON:JSON.stringify([{id:'e2e-manager',tenantId:'e2e-'+randomUUID(),email,name:'Synthetic E2E Manager',role:'TPS_MANAGER',passwordHash:salt.toString('hex')+':'+scryptSync(password,salt,64).toString('hex')}])}}
});
