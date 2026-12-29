import { sanitizeCsvCell, canonicalJson, sha256Hex } from '../domain/decimal.ts';

export interface ExportCalcLine {
  category: string;
  parameter_code: string;
  expression: string;
  emission_value: string;
  unit: string;
  source_ref: string | null;
}

export function buildReportCsv(reportId: string, runHash: string, lines: ExportCalcLine[]): string {
  const header = ['report_id', 'input_hash', 'category', 'parameter_code', 'expression', 'emission_value', 'unit', 'source_ref'];
  const rows = lines.map((l) =>
    [reportId, runHash, l.category, l.parameter_code, l.expression, l.emission_value, l.unit, l.source_ref ?? '']
      .map(sanitizeCsvCell)
      .join(',')
  );
  return [header.join(','), ...rows].join('\n') + '\n';
}

export function buildReportManifest(params: {
  report: Record<string, unknown>;
  run: Record<string, unknown>;
  lines: ExportCalcLine[];
  findings: Record<string, unknown>[];
  evidenceManifest: Array<{ id: string; sha256: string | null; mimeType: string; capturedAt: string | null; status: string }>;
}): Record<string, unknown> {
  const payload = {
    notice: 'DOKUMEN REVIEW INTERNAL — BUKAN SERTIFIKAT RESMI PEMERINTAH ATAU REGISTRY SRUK',
    report: params.report,
    calculationRun: params.run,
    calculationLines: params.lines,
    findings: params.findings,
    evidenceManifest: params.evidenceManifest,
  };
  return {
    ...payload,
    manifestChecksum: sha256Hex(canonicalJson(payload)),
  };
}
