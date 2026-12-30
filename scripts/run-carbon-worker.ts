import { databasePool } from '../src/db/pool.ts';
import { isCarbonEnabled } from '../src/carbon/config.ts';
import { runCarbonOutboxCycle, runCarbonIntegrationJobsCycle } from '../src/carbon/workers/carbonWorker.ts';

let stopping = false;

function handleShutdown() {
  stopping = true;
}

async function runOnce(pool: ReturnType<typeof databasePool>) {
  const outbox = await runCarbonOutboxCycle(pool);
  const integrationJobs = await runCarbonIntegrationJobsCycle(pool);
  console.log(JSON.stringify({ ok: true, outbox, integrationJobs, at: new Date().toISOString() }));
}

async function main() {
  if (!isCarbonEnabled()) {
    console.log('SOCIET Carbon worker skipped: SOCIET_CARBON_ENABLED is false.');
    return;
  }
  const pool = databasePool();
  const loopMode = process.argv.includes('--loop');
  const intervalMs = Math.max(1000, Math.min(60_000, Number.parseInt(process.env.CARBON_WORKER_INTERVAL_MS || '5000', 10) || 5000));

  process.on('SIGINT', handleShutdown);
  process.on('SIGTERM', handleShutdown);

  if (!loopMode) {
    try {
      await runOnce(pool);
    } finally {
      await pool.end();
    }
    return;
  }

  try {
    while (!stopping) {
      await runOnce(pool);
      if (stopping) break;
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Carbon worker error:', err);
  process.exit(1);
});
