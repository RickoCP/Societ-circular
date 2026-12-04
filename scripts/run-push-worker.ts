import 'dotenv/config';
import {initPersistence} from '../src/server/persistence.ts';
import {runPushWorker} from '../src/server/push.ts';
import {databasePool} from '../src/db/pool.ts';
try{await initPersistence();console.log(await runPushWorker());}catch(e){console.error('Push worker failed:',e instanceof Error?e.message:'unknown');process.exitCode=1;}finally{if(process.env.DATABASE_URL)await databasePool().end();}
