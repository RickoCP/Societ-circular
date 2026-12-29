import 'dotenv/config';
import { databasePool } from '../src/db/pool.ts';
import { isCarbonEnabled } from '../src/carbon/config.ts';
import { runCarbonIntegrationJobsCycle, runCarbonOutboxCycle } from '../src/carbon/workers/carbonWorker.ts';

async function main() {
  if (!isCarbonEnabled()) {
    console.log('[carbon-worker] SOCIET_CARBON_ENABLED is false; exiting without changes.');
    return;
  }
  const pool = databasePool();
  try {
    const outbox = await runCarbonOutboxCycle(pool);
    const jobs = await runCarbonIntegrationJobsCycle(pool);
    console.log('[carbon-worker] cycle complete:', JSON.stringify({ outbox, jobs }));
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[carbon-worker] failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
