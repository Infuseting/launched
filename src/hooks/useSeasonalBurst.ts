import { useCallback, useEffect, useRef, useState } from 'react';
import type { LogoSeason } from '../lib/logo-season';
import {
  BURST_COOLDOWN_MS,
  BURST_DURATION_MS,
  createBurstParticles,
  MAX_ACTIVE_BURSTS,
  type BurstKind,
  type BurstParticle,
} from '../lib/seasonal-effects';

export interface SeasonalBurstEntry {
  id: number;
  kind: BurstKind;
  particles: BurstParticle[];
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Manages transient local particle bursts (snowflakes, pixel hearts, pastel
 * sparkles) gated to the active season with cooldown and unmount cleanup.
 */
export function useSeasonalBurst(activeSeason: LogoSeason) {
  const [bursts, setBursts] = useState<SeasonalBurstEntry[]>([]);
  const nextIdRef = useRef(0);
  const lastTriggerRef = useRef<Map<string, number>>(new Map());
  const timersRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const trigger = useCallback(
    (kind: BurstKind, sourceKey: string = kind, count = 4) => {
      if (activeSeason !== kind || prefersReducedMotion()) return;

      const now = Date.now();
      const last = lastTriggerRef.current.get(sourceKey) ?? 0;
      if (now - last < BURST_COOLDOWN_MS) return;
      lastTriggerRef.current.set(sourceKey, now);

      const id = ++nextIdRef.current;
      const particles = createBurstParticles(kind, id, count);

      setBursts((prev) => [
        ...prev.slice(-(MAX_ACTIVE_BURSTS - 1)),
        { id, kind, particles },
      ]);

      const timer = window.setTimeout(() => {
        timersRef.current.delete(timer);
        setBursts((prev) => prev.filter((entry) => entry.id !== id));
      }, BURST_DURATION_MS);
      timersRef.current.add(timer);
    },
    [activeSeason],
  );

  return { bursts, trigger };
}
