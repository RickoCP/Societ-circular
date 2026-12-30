import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type pg from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIGRATION_FILES = [
  '001_foundation.sql',
  '002_mrv.sql',
  '003_registry_ledger.sql',
  '004_market_finance.sql',
  '005_source_integrity.sql',
  '006_monitoring_snapshots.sql',
  '007_verified_quantities.sql',
  '008_financial_controls.sql',
  '009_service_passports.sql',
  '010_corporate_services.sql',
  '011_readiness.sql',
  '012_portfolio.sql',
  '013_sponsored_rewards.sql',
  '014_partner_packets.sql',
] as const;

export async function migrateCarbonStore(client: pg.PoolClient): Promise<{ applied: string[]; skipped: string[] }> {
  const migrationsDir = path.join(__dirname, 'migrations');
  await client.query(`
    CREATE TABLE IF NOT EXISTS carbon_schema_migrations (
      version text PRIMARY KEY,
      checksum text NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const applied: string[] = [];
  const skipped: string[] = [];

  for (const file of MIGRATION_FILES) {
    const fullPath = path.join(migrationsDir, file);
    const sql = fs.readFileSync(fullPath, 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');

    const existing = await client.query<{ checksum: string }>(
      'SELECT checksum FROM carbon_schema_migrations WHERE version = $1',
      [file]
    );

    if (existing.rowCount && existing.rowCount > 0) {
      if (existing.rows[0].checksum !== checksum) {
        throw new Error(`Carbon migration checksum mismatch for ${file}`);
      }
      skipped.push(file);
      continue;
    }

    await client.query(sql);
    await client.query(
      'INSERT INTO carbon_schema_migrations (version, checksum) VALUES ($1, $2)',
      [file, checksum]
    );
    applied.push(file);
  }

  return { applied, skipped };
}
