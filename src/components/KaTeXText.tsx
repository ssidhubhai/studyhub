import React, { useEffect, useRef } from 'react';
import { renderKaTeXInElement } from '../lib/render-utils';

export type KaTeXTextTag = 'span' | 'div' | 'h1' | 'h2' | 'h3' | 'h4' | 'p';

export interface KaTeXTextProps {
  text: string;
  as?: KaTeXTextTag;
  className?: string;
  title?: string;
  style?: React.CSSProperties;
  onClick?: React.MouseEventHandler<HTMLElement>;
}

const HAS_MATH_DELIMITER = /(\$\$|\$|\\\(|\\\[)/;

export const KaTeXText: React.FC<KaTeXTextProps> = ({
  text,
  as = 'span',
  className,
  title,
  style,
  onClick,
}) => {
  const ref = useRef<HTMLElement | null>(null);
  const safeText = String(text ?? '');

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.textContent = safeText;
    if (!HAS_MATH_DELIMITER.test(safeText)) return;

    const tryRender = () => {
      if (!ref.current) return false;
      return renderKaTeXInElement(ref.current);
    };

    if (!tryRender()) {
      const onLoad = () => {
        tryRender();
      };
      window.addEventListener('load', onLoad, { once: true });
      const timer = window.setInterval(() => {
        if (tryRender()) {
          window.clearInterval(timer);
        }
      }, 150);
      return () => {
        window.removeEventListener('load', onLoad);
        window.clearInterval(timer);
      };
    }
  }, [safeText]);

  const Tag = as as React.ElementType;
  return (
    <Tag ref={ref} className={className} title={title} style={style} onClick={onClick}>
      {safeText}
    </Tag>
  );
};
