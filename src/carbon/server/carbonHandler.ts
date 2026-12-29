import type { Response } from 'express';
import type { CarbonRequest } from '../db/carbonTransaction.ts';

export function carbonHandler(fn: (req: CarbonRequest, res: Response) => Promise<void>) {
  return (req: CarbonRequest, res: Response) => {
    void fn(req, res).catch(async (err: unknown) => {
      const pgCode = (err as { code?: string })?.code;
      const customCode = (err as { statusCode?: number })?.statusCode;
      let status = customCode ?? 400;
      if (!customCode) {
        if (pgCode === '23505') status = 409;
        else if (pgCode === '23514' || pgCode === '23503') status = 409;
        else if (pgCode === '55000') status = 409;
      }
      const message = err instanceof Error ? err.message : 'Permintaan Carbon tidak valid';
      if (req.carbonCommitJson) {
        await req.carbonCommitJson(status, { error: message, ...(pgCode ? { dbCode: pgCode } : {}) });
      } else if (!res.headersSent) {
        res.status(status).json({ error: message });
      }
    });
  };
}
