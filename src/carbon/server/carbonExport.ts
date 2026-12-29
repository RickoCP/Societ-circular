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

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildReportReviewHtml(manifest: Record<string, unknown>): string {
  const report = (manifest.report ?? {}) as Record<string, unknown>;
  const run = (manifest.calculationRun ?? {}) as Record<string, unknown>;
  const lines = Array.isArray(manifest.calculationLines) ? (manifest.calculationLines as ExportCalcLine[]) : [];
  const evidence = Array.isArray(manifest.evidenceManifest)
    ? (manifest.evidenceManifest as Array<Record<string, unknown>>)
    : [];

  const lineRows = lines
    .map(
      (l) =>
        `<tr><td>${escapeHtml(l.category)}</td><td>${escapeHtml(l.parameter_code)}</td><td>${escapeHtml(l.expression)}</td><td style="text-align:right">${escapeHtml(l.emission_value)}</td><td>${escapeHtml(l.unit)}</td></tr>`
    )
    .join('\n');

  const evRows = evidence.length
    ? evidence
        .map(
          (e) =>
            `<tr><td>${escapeHtml(e.id)}</td><td>${escapeHtml(e.mimeType)}</td><td style="font-family:monospace;font-size:11px">${escapeHtml(e.sha256)}</td><td>${escapeHtml(e.status)}</td></tr>`
        )
        .join('\n')
    : '<tr><td colspan="4">Tidak ada bukti tertaut.</td></tr>';

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8"/>
<title>Review MRV ${escapeHtml(report.id)}</title>
<style>
  body { font-family: system-ui, sans-serif; color: #0f172a; margin: 24px; line-height: 1.45; }
  .watermark { border: 2px solid #b45309; background: #fef3c7; color: #78350f; padding: 10px 14px; font-weight: 700; margin-bottom: 18px; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0 20px; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; }
</style>
</head>
<body>
  <div class="watermark">DOKUMEN REVIEW INTERNAL — BUKAN SERTIFIKAT RESMI PEMERINTAH / SRUK</div>
  <h1>Paket Review MRV</h1>
  <p><strong>Report ID:</strong> ${escapeHtml(report.id)} | <strong>Versi:</strong> ${escapeHtml(report.version_no)} | <strong>Status:</strong> ${escapeHtml(report.status)}</p>
  <p><strong>Report Hash:</strong> <code>${escapeHtml(report.report_hash)}</code></p>
  <p><strong>Mode Perhitungan:</strong> ${escapeHtml(run.mode)} | <strong>BE:</strong> ${escapeHtml(run.baseline_emissions)} | <strong>PE:</strong> ${escapeHtml(run.project_emissions)} | <strong>LE:</strong> ${escapeHtml(run.leakage_emissions)} | <strong>Net:</strong> ${escapeHtml(run.net_reduction)} tCO2e</p>
  <h2>Baris Perhitungan</h2>
  <table><thead><tr><th>Kategori</th><th>Parameter</th><th>Ekspresi</th><th>Nilai</th><th>Satuan</th></tr></thead><tbody>${lineRows}</tbody></table>
  <h2>Manifest Bukti</h2>
  <table><thead><tr><th>Evidence ID</th><th>MIME</th><th>SHA-256</th><th>Status</th></tr></thead><tbody>${evRows}</tbody></table>
  <p><strong>Checksum Manifest:</strong> <code>${escapeHtml(manifest.manifestChecksum)}</code></p>
</body>
</html>`;
}
