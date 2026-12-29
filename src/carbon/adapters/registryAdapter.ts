import { getRegistryMode } from '../config.ts';
import { randomUUID } from 'node:crypto';

export interface RegistryAdapter {
  health(): Promise<{ mode: 'manual' | 'authorized'; status: string; note: string }>;
  importEvidence(documentRef: string): Promise<{
    stagingId: string;
    status: 'AWAITING_OFFICIAL_CONFIRMATION';
    warnings: string[];
  }>;
  fetchStatus?(externalRef: string): Promise<unknown>;
}

/**
 * Manual-first SRUK registry adapter.
 * Never fabricates official API URLs, credentials, project references, or serials.
 */
export function createRegistryAdapter(): RegistryAdapter {
  return {
    async health() {
      const mode = getRegistryMode();
      if (mode === 'authorized') {
        return {
          mode: 'authorized',
          status: 'PROVIDER_NOT_CONFIGURED',
          note: 'Akses API resmi SRUK belum dikonfigurasi pada server; gunakan alur manual-first.',
        };
      }
      return {
        mode: 'manual',
        status: 'READY_MANUAL_FIRST',
        note: 'Mode manual-first aktif: unggah dokumen/referensi resmi untuk ditinjau pemeriksa berwenang.',
      };
    },
    async importEvidence(documentRef: string) {
      if (!documentRef || typeof documentRef !== 'string' || documentRef.trim().length > 200) {
        throw new Error('Referensi dokumen registry tidak valid');
      }
      const warnings: string[] = [];
      if (getRegistryMode() === 'authorized') {
        warnings.push('API registry resmi belum dikonfigurasi; data masuk staging manual.');
      }
      return {
        stagingId: `reg_stage_${randomUUID()}`,
        status: 'AWAITING_OFFICIAL_CONFIRMATION',
        warnings,
      };
    },
    async fetchStatus(_externalRef: string) {
      const err = new Error('Integrasi API SRUK resmi belum diaktifkan atau belum memiliki kredensial resmi');
      (err as Error & { statusCode?: number }).statusCode = 503;
      throw err;
    },
  };
}
