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
