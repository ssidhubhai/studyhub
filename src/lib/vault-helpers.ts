import type { RevisionVaultItem, VaultStatus, VaultSubject } from './db';

export type VaultSubjectFilter = 'All' | VaultSubject;

export interface VaultFilterOptions {
  subject: VaultSubjectFilter;
  status: VaultStatus;
  query?: string;
}

export interface VaultCounts {
  activeTotal: number;
  masteredTotal: number;
  bySubject: Record<VaultSubjectFilter, number>;
}

const CHEM_REGEX =
  /\b(chem|chemistry|organic|inorganic|physical\s*chem|alkane|alkene|alkyne|alkyl|aryl|aldehyde|ketone|amine|amide|acid|ester|ether|alcohol|phenol|aromatic|benzene|goc|isomer|stereochem|biomolecule|polymer|electrochem|equilibrium|kinetics|coordination|periodic|bonding|metallurgy|mole|stoich|redox|halide|carbonyl|reagent|reaction|hybridiz|orbital|enthalpy|gibbs|solution|colligative|p-block|d-block|s-block|f-block)\b/i;

const MATHS_REGEX =
  /\b(math|maths|mathematics|calculus|algebra|trigonometry|trig|coordinate|vector|3d|geometry|probability|matrices|matrix|determinant|differential\s*eq|integration|integral|derivative|limit|continuity|differentiability|complex\s*num|binomial|sequence|series|permutation|combination|conic|parabola|ellipse|hyperbola|circle|straight\s*line|quadratic|function|statistics|relation)\b/i;

const PHYSICS_REGEX =
  /\b(physics|electrostat|magnet|optics|mechanics|kinematics|thermodyn|waves|modern|nlm|newton|friction|gravitation|rotat|circuit|shm|fluid|elastic|viscosity|surface\s*tension|capacitor|inductor|resistor|ac\s*circuit|emi|semiconductor|bohr|photoelectric|nuclear|de\s*broglie|work|energy|power|momentum|collision|pendulum|projectile|doppler|interference|diffraction|mirror|lens|prism|snell)\b/i;

export function resolveVaultSubject(
  testSubject: string | undefined | null,
  questionSection?: string | null,
  fallbackText?: string | null,
): VaultSubject {
  const sec = String(questionSection || '').trim();
  if (sec) {
    if (CHEM_REGEX.test(sec) && !/\bphysics\b/i.test(sec)) return 'Chemistry';
    if (MATHS_REGEX.test(sec) && !/\bphysics\b/i.test(sec) && !/\bchem/i.test(sec)) return 'Maths';
    if (PHYSICS_REGEX.test(sec) && !/\bchem/i.test(sec) && !/\bmath/i.test(sec)) return 'Physics';
  }

  const sub = String(testSubject || '').trim().toLowerCase();
  if (sub === 'physics') return 'Physics';
  if (
    sub === 'chemistry' ||
    sub === 'organic' ||
    sub === 'physical & inorganic' ||
    sub === 'inorganic' ||
    sub === 'physical chemistry'
  ) {
    return 'Chemistry';
  }
  if (sub === 'maths' || sub === 'mathematics' || sub === 'math') return 'Maths';

  // Fallback inspection (useful for Full Mock / Other when section label is generic like "Section A")
  const extra = `${sec} ${String(fallbackText || '')}`.trim();
  if (extra) {
    if (CHEM_REGEX.test(extra)) return 'Chemistry';
    if (MATHS_REGEX.test(extra)) return 'Maths';
    if (PHYSICS_REGEX.test(extra)) return 'Physics';
  }

  return 'Physics';
}

export function stripHtmlToText(html: string | undefined | null): string {
  if (!html) return '';
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapePlainTextToHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\r?\n/g, '<br />');
}

export function buildVaultSourceLabel(
  testTitle: string | undefined | null,
  questionNum?: number | string | null,
): string {
  const title = String(testTitle || '').trim();
  const numStr = questionNum !== undefined && questionNum !== null && String(questionNum).trim() !== ''
    ? `Q${String(questionNum).trim()}`
    : '';
  if (title && numStr) return `${title} · ${numStr}`;
  return title || numStr || '';
}

function normalizeForTitleCompare(value: string | undefined | null): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isRedundantVaultTitle(
  title: string | undefined | null,
  htmlContent: string | undefined | null,
): boolean {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) return true;
  const lower = cleanTitle.toLowerCase();
  if (
    lower === 'photo upload' ||
    lower === 'screenshot paste' ||
    lower === 'image upload' ||
    lower === 'untitled'
  ) {
    return true;
  }
  const plainBody = stripHtmlToText(htmlContent);
  if (!plainBody) return false;

  const normTitle = normalizeForTitleCompare(cleanTitle);
  const normBody = normalizeForTitleCompare(plainBody);
  if (!normTitle || !normBody) return false;

  if (normTitle === normBody) return true;
  // Detect auto-generated titles truncated from the opening line of htmlContent
  const firstLinePlain = stripHtmlToText(String(htmlContent || '').split(/<br\s*\/?>|\n|<\/p>|<\/div>/i)[0]);
  const normFirstLine = normalizeForTitleCompare(firstLinePlain);
  if (normFirstLine && (normFirstLine === normTitle || normFirstLine.startsWith(normTitle))) {
    return normTitle.length >= Math.min(8, normFirstLine.length);
  }
  if (normBody.startsWith(normTitle) && normTitle.length >= 12) {
    return true;
  }
  return false;
}

export function filterRevisionVaultItems(
  items: RevisionVaultItem[] | undefined | null,
  options: VaultFilterOptions,
): RevisionVaultItem[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const status: VaultStatus = options.status === 'mastered' ? 'mastered' : 'active';
  const subject: VaultSubjectFilter = options.subject || 'All';
  const q = String(options.query || '').trim().toLowerCase();

  return items
    .filter((item) => {
      if (!item) return false;
      if (item.status !== status) return false;
      if (subject !== 'All' && item.subject !== subject) return false;
      if (q) {
        const hay = [
          item.title || '',
          stripHtmlToText(item.htmlContent),
          item.sourceLabel || '',
          item.subject || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
}

export function computeRevisionVaultCounts(
  items: RevisionVaultItem[] | undefined | null,
  currentStatus: VaultStatus,
): VaultCounts {
  const bySubject: Record<VaultSubjectFilter, number> = {
    All: 0,
    Physics: 0,
    Chemistry: 0,
    Maths: 0,
  };
  let activeTotal = 0;
  let masteredTotal = 0;

  if (Array.isArray(items)) {
    for (const item of items) {
      if (!item) continue;
      if (item.status === 'mastered') masteredTotal++;
      else activeTotal++;

      if (item.status === currentStatus) {
        bySubject.All++;
        if (item.subject === 'Physics' || item.subject === 'Chemistry' || item.subject === 'Maths') {
          bySubject[item.subject]++;
        }
      }
    }
  }

  return { activeTotal, masteredTotal, bySubject };
}

export function getSubjectMonogram(subject: VaultSubject): string {
  if (subject === 'Chemistry') return 'C';
  if (subject === 'Maths') return 'M';
  return 'P';
}

export function extractSelectionHtmlInside(container: HTMLElement | null): string {
  if (!container || typeof window === 'undefined' || typeof window.getSelection !== 'function') {
    return '';
  }
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return '';
  const range = sel.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return '';

  const text = sel.toString().trim();
  if (!text) return '';

  try {
    const fragment = range.cloneContents();
    const wrapper = document.createElement('div');
    wrapper.appendChild(fragment);
    const rawHtml = wrapper.innerHTML.trim();
    if (!rawHtml) return escapePlainTextToHtml(text);

    // If selection is pure KaTeX SVG/HTML fragment that got split cleanly or partially,
    // keep the raw selection HTML intact; otherwise strip scripts/handlers downstream.
    return rawHtml;
  } catch {
    return escapePlainTextToHtml(text);
  }
}

export const MAX_VAULT_IMAGE_BYTES = 350 * 1024;
export const MAX_VAULT_IMAGE_DATA_URL_CHARS = 490_000;

export function estimateDataUrlBytes(dataUrl: string | undefined | null): number {
  if (!dataUrl || typeof dataUrl !== 'string') return 0;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const payloadLen = dataUrl.length - commaIdx - 1;
  const padding = dataUrl.endsWith('==') ? 2 : dataUrl.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((payloadLen * 3) / 4) - padding);
}

function encodeCanvasUnderLimit(
  img: HTMLImageElement,
  naturalW: number,
  naturalH: number,
  widthLimit: number,
  quality: number,
): string {
  const scale = naturalW > widthLimit ? widthLimit / naturalW : 1;
  const targetW = Math.max(1, Math.round(naturalW * scale));
  const targetH = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  ctx.drawImage(img, 0, 0, targetW, targetH);

  let dataUrl = canvas.toDataURL('image/webp', quality);
  if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
    const fallbackCanvas = document.createElement('canvas');
    fallbackCanvas.width = targetW;
    fallbackCanvas.height = targetH;
    const fCtx = fallbackCanvas.getContext('2d');
    if (fCtx) {
      fCtx.fillStyle = '#ffffff';
      fCtx.fillRect(0, 0, targetW, targetH);
      fCtx.drawImage(img, 0, 0, targetW, targetH);
      dataUrl = fallbackCanvas.toDataURL('image/jpeg', quality);
    } else {
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
  }
  return dataUrl;
}

export async function compressImageToWebP(
  fileOrBlob: Blob,
  maxWidth = 1200,
  quality = 0.78,
  maxBytes = MAX_VAULT_IMAGE_BYTES,
): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error('Image compression requires a browser environment.');
  }

  const objectUrl = URL.createObjectURL(fileOrBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image.'));
      el.src = objectUrl;
    });

    const naturalW = img.naturalWidth || img.width || 1;
    const naturalH = img.naturalHeight || img.height || 1;

    const qualitySteps = Array.from(
      new Set([quality, 0.68, 0.56, 0.44, 0.34].filter((q) => q > 0 && q <= quality)),
    ).sort((a, b) => b - a);
    const widthSteps = Array.from(
      new Set([maxWidth, 960, 760, 580, 440].filter((w) => w > 0 && w <= maxWidth)),
    ).sort((a, b) => b - a);

    let bestDataUrl = '';
    for (const w of widthSteps) {
      for (const q of qualitySteps) {
        const candidate = encodeCanvasUnderLimit(img, naturalW, naturalH, w, q);
        bestDataUrl = candidate;
        if (estimateDataUrlBytes(candidate) <= maxBytes && candidate.length <= MAX_VAULT_IMAGE_DATA_URL_CHARS) {
          return candidate;
        }
      }
    }

    return bestDataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function createVaultId(prefix = 'rv'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
