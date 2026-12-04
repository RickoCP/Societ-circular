import pg from 'pg';
let pool: pg.Pool | undefined;
export function databasePool(): pg.Pool {
 if(!pool){
  if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL required');
  pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:8,connectionTimeoutMillis:5000,statement_timeout:15000,idle_in_transaction_session_timeout:20000});
 }
 return pool;
}
