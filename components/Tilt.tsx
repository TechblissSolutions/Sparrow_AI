'use client';
import { useRef } from 'react';

/** A soft light that follows the mouse across a card. */
export default function Tilt({ children, className = '', max: _max, ...rest }: React.HTMLAttributes<HTMLDivElement> & { max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div {...rest} ref={ref} className={`tilt ${className}`} onPointerMove={(e) => {
      if (e.pointerType !== 'mouse') return;
      const r = e.currentTarget.getBoundingClientRect();
      ref.current?.style.setProperty('--mx', `${e.clientX - r.left}px`);
      ref.current?.style.setProperty('--my', `${e.clientY - r.top}px`);
    }}>{children}</div>
  );
}
