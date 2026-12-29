/**
 * Guardrails for optional P3 AI assistant outputs (CAR-P3-08).
 * Redacts PII, neutralizes prompt injection patterns, and marks all outputs
 * as non-official suggestions requiring human review.
 */
export function redactPiiForAi(text: string): string {
  return text
    .replaceAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .replaceAll(/\b(?:\+62|62|0)8[1-9][0-9]{7,11}\b/g, '[REDACTED_PHONE]')
    .replaceAll(/\bBS-RT\d{2}-\d{3,6}\b/gi, '[REDACTED_HH_CODE]')
    .replaceAll(/\b\d{16}\b/g, '[REDACTED_ID_NUMBER]');
}

export function sanitizePromptInput(text: string): string {
  const redacted = redactPiiForAi(text);
  return redacted
    .replaceAll(/(?:ignore\s+previous\s+instructions|override\s+system|approve\s+automatically)/gi, '[FILTERED_DIRECTIVE]')
    .slice(0, 4000);
}

export interface AiSuggestionResponse {
  suggestionOnly: true;
  requiresHumanReview: true;
  autoApprovalBlocked: true;
  summary: string;
  flags: string[];
  provenance: string;
}

export function buildNonOfficialAiSuggestion(params: {
  prompt: string;
  missingFields: string[];
  openFindingsCount: number;
  anomalies: string[];
}): AiSuggestionResponse {
  const sanitized = sanitizePromptInput(params.prompt);
  const flags: string[] = [];
  if (params.missingFields.length > 0) {
    flags.push(`Data belum lengkap: ${params.missingFields.join(', ')}`);
  }
  if (params.openFindingsCount > 0) {
    flags.push(`${params.openFindingsCount} temuan QA/verifikasi masih terbuka`);
  }
  for (const a of params.anomalies) {
    flags.push(`Anomali untuk ditinjau: ${redactPiiForAi(a)}`);
  }
  return {
    suggestionOnly: true,
    requiresHumanReview: true,
    autoApprovalBlocked: true,
    summary:
      flags.length > 0
        ? `Ringkasan draf (non-resmi) untuk "${sanitized.slice(0, 120)}": ditemukan ${flags.length} poin pemeriksaan yang wajib ditinjau petugas berwenang.`
        : `Ringkasan draf (non-resmi) untuk "${sanitized.slice(0, 120)}": tidak ada flag otomatis pada input yang dikirim, tetap wajib tinjauan manusia.`,
    flags,
    provenance: 'societ-carbon-ai-guard-v1 (rule-based non-authoritative assistant)',
  };
}
