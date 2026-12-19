export function formatClock(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

export interface SanitizeHtmlOptions {
  eagerImages?: boolean;
}

export function sanitizeHtmlFragment(
  html: string | undefined | null,
  options?: SanitizeHtmlOptions,
): string {
  const raw = String(html || '');
  if (!raw) return '';
  if (typeof document === 'undefined') return raw;
  const eager = Boolean(options && options.eagerImages);
  try {
    const tpl = document.createElement('template');
    tpl.innerHTML = raw;
    tpl.content
      .querySelectorAll('script, iframe, object, embed, link, meta')
      .forEach((n) => n.remove());
    tpl.content.querySelectorAll('*').forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        const name = attr.name.toLowerCase();
        const val = String(attr.value || '').trim().toLowerCase();
        if (
          name.startsWith('on') ||
          ((name === 'href' || name === 'src') && val.startsWith('javascript:'))
        ) {
          el.removeAttribute(attr.name);
        }
      });
    });
    tpl.content.querySelectorAll('img').forEach((img) => {
      if (eager) {
        img.setAttribute('loading', 'eager');
        img.setAttribute('decoding', 'sync');
      } else {
        if (!img.getAttribute('loading')) img.setAttribute('loading', 'lazy');
        if (!img.getAttribute('decoding')) img.setAttribute('decoding', 'async');
      }
    });
    return tpl.innerHTML;
  } catch {
    return raw.replace(/<script[\s\S]*?<\/script>/gi, '');
  }
}

export function stripRedundantOptionPrefix(raw: string | undefined | null): string {
  const text = String(raw || '').trim();
  if (!text) return '';
  const core = (window as unknown as { StudyHubCore?: { stripOptionPrefix?: (s: string) => string } }).StudyHubCore;
  if (core && typeof core.stripOptionPrefix === 'function') {
    return core.stripOptionPrefix(text);
  }
  return text;
}

export function normalizeLatexSpacingSuperscripts(input: string | undefined | null): string {
  const raw = String(input ?? '');
  if (!raw) return '';
  return raw.replace(/(\\[,;:!]|\\quad|\\qquad)\s*\^/g, '$1{}^');
}

export function normalizeTextNodesForKaTeX(root: HTMLElement | null): void {
  if (!root || typeof document === 'undefined' || typeof document.createTreeWalker !== 'function') {
    return;
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (parent.closest('.katex, script, style, textarea, code, pre')) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let current = walker.nextNode();
  while (current) {
    const val = current.nodeValue;
    if (val && /\\[,;:!]|\\quad|\\qquad/.test(val)) {
      const fixed = normalizeLatexSpacingSuperscripts(val);
      if (fixed !== val) {
        current.nodeValue = fixed;
      }
    }
    current = walker.nextNode();
  }
}

export function renderKaTeXInElement(el: HTMLElement | null): boolean {
  if (!el) return false;
  normalizeTextNodesForKaTeX(el);
  const fn = (window as unknown as {
    renderMathInElement?: (elem: HTMLElement, opts: Record<string, unknown>) => void;
  }).renderMathInElement;
  if (typeof fn !== 'function') {
    return false;
  }
  try {
    fn(el, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false },
        { left: '\\(', right: '\\)', display: false },
        { left: '\\[', right: '\\]', display: true },
      ],
      throwOnError: false,
      strict: false,
    });
    return true;
  } catch {
    return false;
  }
}
