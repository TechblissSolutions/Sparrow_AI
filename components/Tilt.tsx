'use client';
import { useRef } from 'react';

/** Pointer-driven 3D tilt. Off for touch and for people who prefer reduced motion. */
export default function Tilt({ children, className = '', max = 7, ...rest }: React.HTMLAttributes<HTMLDivElement> & { max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const set = (x: number, y: number) => {
    ref.current?.style.setProperty('--rx', `${(-y * max).toFixed(2)}deg`);
    ref.current?.style.setProperty('--ry', `${(x * max).toFixed(2)}deg`);
  };
  return (
    <div {...rest} ref={ref} className={`tilt ${className}`} onPointerLeave={() => set(0, 0)} onPointerMove={(e) => {
      if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const r = e.currentTarget.getBoundingClientRect();
      set((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
    }}>{children}</div>
  );
}
