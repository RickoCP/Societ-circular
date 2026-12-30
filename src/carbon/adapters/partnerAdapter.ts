import { isPartnerConnectorEnabled } from '../config.ts';

export type PartnerCode = 'DESADANA' | 'ADAMODAL' | 'OTHER_MANUAL';

export interface PartnerDispatchResult {
  mode: 'manual' | 'authorized';
  status: 'PENDING' | 'SENT' | 'PROVIDER_NOT_CONFIGURED';
  errorCode: string | null;
  errorMessage: string | null;
  notice: string;
}

export interface PartnerAdapter {
  dispatchPacket(params: {
    partnerCode: PartnerCode;
    messageRef: string;
    payloadHash: string;
    summary: Record<string, unknown>;
  }): Promise<PartnerDispatchResult>;
}

/**
 * Default safe adapter:
 * - In `manual` mode, stages the packet for manual handoff (never claims automated delivery).
 * - In `authorized` mode without configured external endpoint/credentials, strictly returns
 *   PROVIDER_NOT_CONFIGURED without sending network calls or fabricating external acceptance.
 */
export function createPartnerAdapter(partnerCode: PartnerCode): PartnerAdapter {
  return {
    async dispatchPacket(params) {
      const authorized = isPartnerConnectorEnabled(partnerCode);
      if (!authorized || partnerCode === 'OTHER_MANUAL') {
        return {
          mode: 'manual',
          status: 'PENDING',
          errorCode: null,
          errorMessage: null,
          notice: `Paket ${params.messageRef} disiapkan dalam mode manual untuk diserahkan ke ${partnerCode}. Tidak dikirim otomatis ke sistem eksternal.`,
        };
      }
      const envPrefix = `CARBON_PARTNER_${partnerCode}`;
      const endpoint = process.env[`${envPrefix}_ENDPOINT`];
      const token = process.env[`${envPrefix}_TOKEN`];
      if (!endpoint || !token) {
        return {
          mode: 'authorized',
          status: 'PROVIDER_NOT_CONFIGURED',
          errorCode: 'PROVIDER_NOT_CONFIGURED',
          errorMessage: `Konektor otomatis ${partnerCode} belum dikonfigurasi (${envPrefix}_ENDPOINT / ${envPrefix}_TOKEN kosong).`,
          notice: `Pengiriman otomatis ke ${partnerCode} ditahan karena kredensial/endpoint belum tersedia.`,
        };
      }
      // Future authorized live transport intentionally deferred until partner SLA & API specs are confirmed.
      return {
        mode: 'authorized',
        status: 'PROVIDER_NOT_CONFIGURED',
        errorCode: 'PROVIDER_NOT_CONFIGURED',
        errorMessage: `Transport API resmi ${partnerCode} belum diaktifkan pada build ini.`,
        notice: `Gunakan mode manual sampai integrasi resmi ${partnerCode} terverifikasi.`,
      };
    },
  };
}
