import { useLayoutEffect, useState, type ReactNode } from 'react';
import { prefersReducedMotion } from './useInView';

/** Adds `mp-on` before first paint so unrevealed elements can start hidden. */
export function MotionRoot({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(false);

  useLayoutEffect(() => {
    if (!prefersReducedMotion() && typeof IntersectionObserver !== 'undefined') {
      setOn(true);
    }
  }, []);

  return (
    <div
      className={`mp-root min-h-screen bg-ground font-sans text-ink antialiased overflow-x-clip ${on ? 'mp-on' : ''}`}
    >
      {children}
    </div>
  );
}
