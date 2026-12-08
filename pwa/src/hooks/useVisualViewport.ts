import { useEffect, useState } from 'react';

export interface VisualViewportMetrics {
  keyboardInsetPx: number;
  viewportHeight: number;
}

/**
 * Tracks browser visualViewport height & offset changes so bottom-sheet modals
 * lift above the Safari iOS virtual keyboard (web equivalent of adjustResize).
 */
export function useVisualViewport(): VisualViewportMetrics {
  const [metrics, setMetrics] = useState<VisualViewportMetrics>(() => ({
    keyboardInsetPx: 0,
    viewportHeight: typeof window !== 'undefined' ? window.innerHeight : 0,
  }));

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;

    const update = () => {
      if (!vv) {
        setMetrics({ keyboardInsetPx: 0, viewportHeight: window.innerHeight });
        return;
      }
      const rawInset = Math.round(window.innerHeight - vv.height - vv.offsetTop);
      const keyboardInsetPx = rawInset > 40 ? rawInset : 0;
      setMetrics({
        keyboardInsetPx,
        viewportHeight: Math.round(vv.height),
      });
    };

    update();
    if (vv) {
      vv.addEventListener('resize', update);
      vv.addEventListener('scroll', update);
    }
    window.addEventListener('resize', update);

    return () => {
      if (vv) {
        vv.removeEventListener('resize', update);
        vv.removeEventListener('scroll', update);
      }
      window.removeEventListener('resize', update);
    };
  }, []);

  return metrics;
}
