export type PdfExportMode = 'wrong_and_skipped' | 'overtime_and_wrong' | 'all';

export interface PdfOptionItem {
  id: string;
  label?: string;
  html: string;
}

export interface PdfEvaluatedQuestion {
  id: string;
  num?: number;
  number?: number;
  section?: string;
  status?: string;
  overtime?: boolean;
  timeSpentSec?: number;
  marks?: number;
  pyqTag?: string;
  type?: string;
  userAnswer?: string;
  correctAnswer?: string;
  questionHtml?: string;
  solutionHtml?: string;
  options?: PdfOptionItem[];
  [key: string]: unknown;
}

export function filterQuestionsForPdfExport<T extends PdfEvaluatedQuestion>(
  questions: T[] | undefined | null,
  mode: PdfExportMode,
): T[] {
  if (!Array.isArray(questions) || questions.length === 0) {
    return [];
  }
  if (mode === 'all') {
    return questions.slice();
  }
  if (mode === 'overtime_and_wrong') {
    return questions.filter((q) => {
      if (!q) return false;
      const st = String(q.status || '').toLowerCase();
      return Boolean(q.overtime) || st === 'wrong';
    });
  }
  return questions.filter((q) => {
    if (!q) return false;
    const st = String(q.status || '').toLowerCase();
    return st === 'wrong' || st === 'unattempted';
  });
}

export function getPdfExportCounts(
  questions: PdfEvaluatedQuestion[] | undefined | null,
): {
  wrongAndSkipped: number;
  overtimeAndWrong: number;
  all: number;
} {
  if (!Array.isArray(questions) || questions.length === 0) {
    return { wrongAndSkipped: 0, overtimeAndWrong: 0, all: 0 };
  }
  let wrongAndSkipped = 0;
  let overtimeAndWrong = 0;
  for (const q of questions) {
    if (!q) continue;
    const st = String(q.status || '').toLowerCase();
    if (st === 'wrong' || st === 'unattempted') {
      wrongAndSkipped++;
    }
    if (Boolean(q.overtime) || st === 'wrong') {
      overtimeAndWrong++;
    }
  }
  return {
    wrongAndSkipped,
    overtimeAndWrong,
    all: questions.length,
  };
}

function escapeHtmlText(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildPortableReportHtml(title: string, printRootHtml: string): string {
  const safeTitle = escapeHtmlText(title || 'Study Hub Performance Report');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${safeTitle} — Study Hub Report</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" crossorigin="anonymous" />
<style>
  @page { margin: 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 20px; background: #f1f5f9; color: #0f172a; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .portable-bar { max-width: 900px; margin: 0 auto 14px; padding: 10px 14px; background: #0f294a; color: #fff; border-radius: 8px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  .portable-btn { border: 0; background: #2563eb; color: #fff; font-weight: 700; padding: 8px 14px; border-radius: 6px; cursor: pointer; font-size: 13px; }
  .studyhub-print-root { max-width: 900px; margin: 0 auto; background: #fff; padding: 18px; border-radius: 8px; border: 1px solid #cbd5e1; }
  .print-report-header { border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px 16px; margin-bottom: 14px; break-inside: avoid; }
  .print-header-top { display: flex; justify-content: space-between; gap: 14px; margin-bottom: 12px; flex-wrap: wrap; }
  .print-brand-kicker { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #254edb; }
  .print-title { margin: 2px 0; font-size: 20px; font-weight: 700; }
  .print-subtitle { font-size: 12px; color: #475569; }
  .print-score-box { text-align: right; border: 1px solid #cbd5e1; background: #f8fafc; border-radius: 6px; padding: 8px 12px; }
  .print-score-label { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748b; }
  .print-score-value { font-size: 18px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .print-score-acc { font-size: 11px; font-weight: 600; color: #254edb; }
  .print-kpi-grid { display: grid; grid-template-columns: repeat(6, 1fr); border: 1px solid #cbd5e1; border-radius: 6px; margin-bottom: 12px; }
  .print-kpi { padding: 6px 8px; display: flex; flex-direction: column; gap: 2px; }
  .print-kpi + .print-kpi { border-left: 1px solid #cbd5e1; }
  .print-kpi-lbl { font-size: 10px; color: #64748b; font-weight: 600; }
  .print-kpi-val { font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .print-kpi-val.is-good { color: #047857; }
  .print-kpi-val.is-bad { color: #dc2626; }
  .print-kpi-val.is-warn { color: #b45309; }
  .print-section-heading { margin: 0 0 6px; font-size: 14px; font-weight: 700; }
  .print-table { width: 100%; border-collapse: collapse; font-size: 12px; font-variant-numeric: tabular-nums; }
  .print-table th, .print-table td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; }
  .print-table th { background: #f1f5f9; font-weight: 700; }
  .print-table th.num, .print-table td.num { text-align: right; }
  .print-questions-list { display: flex; flex-direction: column; gap: 10px; }
  .print-q-card { border: 1px solid #cbd5e1; border-left: 4px solid #64748b; border-radius: 6px; padding: 10px 12px; }
  .print-q-card.is-correct { border-left-color: #16a34a; }
  .print-q-card.is-wrong { border-left-color: #dc2626; }
  .print-q-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-bottom: 6px; margin-bottom: 8px; border-bottom: 1px solid #e2e8f0; font-size: 12px; break-after: avoid; }
  .print-q-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .print-status, .print-tag { padding: 1px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; border: 1px solid #cbd5e1; }
  .print-status.is-wrong { background: #fef2f2; color: #b91c1c; border-color: #fecaca; }
  .print-status.is-correct { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
  .print-status.is-unattempted { background: #f1f5f9; color: #475569; }
  .print-status.is-overtime { background: #fffbeb; color: #b45309; border-color: #fde68a; }
  .print-q-body img, .print-sol-box img, .print-q-body svg:not(.katex svg), .print-sol-box svg:not(.katex svg) { max-width: 100%; max-height: 220px; height: auto; }
  .katex svg, .print-q-body .katex svg, .print-sol-box .katex svg { display: block; position: absolute; width: 100%; max-width: none; height: inherit; max-height: none; margin: 0; padding: 0; border: 0; background: transparent; box-sizing: content-box; }
  .print-opts-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin: 8px 0; }
  .print-opt { display: flex; align-items: flex-start; gap: 7px; padding: 5px 8px; border: 1px solid #cbd5e1; border-radius: 5px; font-size: 12px; break-inside: avoid; }
  .print-opt.is-correct-opt { border-color: #16a34a; background: #ecfdf5; font-weight: 600; }
  .print-opt.is-wrong-opt { border-color: #dc2626; background: #fef2f2; }
  .print-opt-key { width: 18px; height: 18px; border-radius: 999px; border: 1px solid #64748b; display: inline-flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; flex-shrink: 0; }
  .print-ans-row { display: flex; gap: 18px; flex-wrap: wrap; padding: 5px 8px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 5px; font-size: 12px; margin: 8px 0; break-inside: avoid; }
  .print-sol-box { border: 1px solid #bfdbfe; background: #eff6ff; border-radius: 5px; padding: 7px 10px; font-size: 12px; }
  .print-sol-title { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #1d4ed8; margin-bottom: 4px; break-after: avoid; }
  @media (max-width: 640px) { .print-kpi-grid { grid-template-columns: repeat(3, 1fr); } .print-opts-grid { grid-template-columns: 1fr; } }
  @media print { body { background: #fff; padding: 0; } .portable-bar { display: none !important; } .studyhub-print-root { border: 0; padding: 0; max-width: none; } }
</style>
</head>
<body>
  <div class="portable-bar">
    <span><strong>${safeTitle}</strong> — Portable Vector Report</span>
    <button class="portable-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
  ${printRootHtml}
</body>
</html>`;
}

