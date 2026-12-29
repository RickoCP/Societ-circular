import { getExchangeMode } from '../config.ts';
import { randomUUID } from 'node:crypto';

export interface ExchangeAdapter {
  health(): Promise<{ mode: 'manual' | 'authorized'; status: string; note: string }>;
  importStatement(documentRef: string): Promise<{
    stagingId: string;
    status: 'AWAITING_OFFICIAL_CONFIRMATION';
    conflicts: string[];
  }>;
  fetchTrade?(externalTradeId: string): Promise<unknown>;
}

/**
 * Manual-first IDXCarbon adapter.
 * Never fabricates live order execution, prices, or trade confirmations.
 */
export function createExchangeAdapter(): ExchangeAdapter {
  return {
    async health() {
      const mode = getExchangeMode();
      if (mode === 'authorized') {
        return {
          mode: 'authorized',
          status: 'PROVIDER_NOT_CONFIGURED',
          note: 'Akses API resmi IDXCarbon belum dikonfigurasi pada server; gunakan impor pernyataan manual.',
        };
      }
      return {
        mode: 'manual',
        status: 'READY_MANUAL_FIRST',
        note: 'Mode manual-first aktif: impor trade blotter / bukti settlement resmi untuk rekonsiliasi.',
      };
    },
    async importStatement(documentRef: string) {
      if (!documentRef || typeof documentRef !== 'string' || documentRef.trim().length > 200) {
        throw new Error('Referensi pernyataan bursa tidak valid');
      }
      const conflicts: string[] = [];
      if (getExchangeMode() === 'authorized') {
        conflicts.push('PROVIDER_UNAVAILABLE: pernyataan ditahan di staging untuk rekonsiliasi manual.');
      }
      return {
        stagingId: `ex_stage_${randomUUID()}`,
        status: 'AWAITING_OFFICIAL_CONFIRMATION',
        conflicts,
      };
    },
    async fetchTrade(_externalTradeId: string) {
      const err = new Error('Integrasi API bursa resmi belum dikonfigurasi; status transaksi tidak dapat disimulasikan');
      (err as Error & { statusCode?: number }).statusCode = 503;
      throw err;
    },
  };
}
