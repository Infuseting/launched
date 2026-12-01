import type { LogoSeason } from './logo-season';

export type ActiveEasterEggSeason =
  'winter' | 'halloween' | 'valentine' | 'easter';

export type BurstKind = 'winter' | 'valentine' | 'easter';

export interface BurstParticle {
  id: number;
  dx: number;
  dy: number;
  delayMs: number;
  scale: number;
  rotate: number;
  color: string;
}

export const BURST_DURATION_MS = 1040;
export const BURST_COOLDOWN_MS = 450;
export const MAX_ACTIVE_BURSTS = 3;

const BURST_PALETTES: Record<BurstKind, readonly string[]> = {
  winter: ['#e0f2fe', '#bae6fd', '#ffffff', '#7dd3fc'],
  valentine: ['#fb7185', '#f43f5e', '#fda4af', '#fecdd3'],
  easter: ['#a7f3d0', '#ddd6fe', '#fde68a', '#fbcfe8'],
};

const BURST_TRAJECTORIES: readonly {
  dx: number;
  dy: number;
  delayMs: number;
  scale: number;
  rotate: number;
}[] = [
  { dx: -18, dy: -26, delayMs: 0, scale: 0.92, rotate: -14 },
  { dx: 4, dy: -34, delayMs: 45, scale: 1.05, rotate: 8 },
  { dx: 20, dy: -24, delayMs: 90, scale: 0.88, rotate: 16 },
  { dx: -6, dy: -20, delayMs: 120, scale: 0.8, rotate: -8 },
];

export function isEasterEggSeason(
  season: LogoSeason,
): season is ActiveEasterEggSeason {
  return (
    season === 'winter' ||
    season === 'halloween' ||
    season === 'valentine' ||
    season === 'easter'
  );
}

/**
 * Computes deterministic, bounded burst particle trajectories so hover/click
 * micro-effects stay crisp without runtime allocations or random flicker.
 */
export function createBurstParticles(
  kind: BurstKind,
  seedOffset = 0,
  count = 4,
): BurstParticle[] {
  const clampedCount = Math.max(1, Math.min(4, count));
  const palette = BURST_PALETTES[kind];

  return Array.from({ length: clampedCount }, (_, index) => {
    const preset =
      BURST_TRAJECTORIES[(index + seedOffset) % BURST_TRAJECTORIES.length];
    const jitter = seedOffset % 2 === 0 ? 1 : -1;
    return {
      id: index,
      dx: preset.dx + jitter * (index === 1 ? 3 : 0),
      dy: preset.dy,
      delayMs: preset.delayMs,
      scale: preset.scale,
      rotate: preset.rotate * jitter,
      color: palette[(index + seedOffset) % palette.length],
    };
  });
}
