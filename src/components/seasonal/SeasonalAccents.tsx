import { useId, useState, type CSSProperties } from 'react';
import {
  useSeasonalBurst,
  type SeasonalBurstEntry,
} from '../../hooks/useSeasonalBurst';
import { useLogoSeason } from '../../hooks/useLogoSeason';
import type { BurstKind } from '../../lib/seasonal-effects';
import styles from './seasonal.module.css';

export function SnowflakeSvg({
  color = 'currentColor',
  className = 'w-3 h-3',
}: {
  color?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M8 1.5v13M2.4 4.75l11.2 6.5M13.6 4.75l-11.2 6.5M6.3 2.8L8 4.4l1.7-1.6M6.3 13.2L8 11.6l1.7 1.6"
        stroke={color}
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PixelHeartSvg({
  color = '#fb7185',
  className = 'w-3 h-3',
}: {
  color?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 9 8"
      fill="none"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M1 1h2v1h1v1h1V2h1V1h2v1h1v2H8v1H7v1H6v1H5v1H4V7H3V6H2V5H1V4H0V2h1V1z"
        fill={color}
      />
      <rect x="2" y="2" width="1" height="1" fill="#ffe4e6" />
    </svg>
  );
}

function PastelSparkleSvg({ color }: { color: string }) {
  return (
    <svg
      viewBox="0 0 12 12"
      fill="none"
      className="w-2.5 h-2.5"
      aria-hidden="true"
    >
      <path
        d="M6 0.8L7.2 4.8L11.2 6L7.2 7.2L6 11.2L4.8 7.2L0.8 6L4.8 4.8Z"
        fill={color}
      />
    </svg>
  );
}

function renderBurstGraphic(kind: BurstKind, color: string) {
  if (kind === 'winter')
    return <SnowflakeSvg color={color} className="w-3 h-3" />;
  if (kind === 'valentine')
    return <PixelHeartSvg color={color} className="w-3 h-3" />;
  return <PastelSparkleSvg color={color} />;
}

export function SeasonalBurstLayer({
  bursts,
}: {
  bursts: SeasonalBurstEntry[];
}) {
  if (bursts.length === 0) return null;

  return (
    <span className={styles.burstLayer} aria-hidden="true">
      {bursts.map((entry) =>
        entry.particles.map((p) => {
          const particleStyle = {
            '--dx': `${p.dx}px`,
            '--dy': `${p.dy}px`,
            '--rot': `${p.rotate}deg`,
            '--sc': String(p.scale),
            '--delay': `${p.delayMs}ms`,
          } as CSSProperties;

          return (
            <span
              key={`${entry.id}-${p.id}`}
              className={styles.burstParticle}
              style={particleStyle}
            >
              {renderBurstGraphic(entry.kind, p.color)}
            </span>
          );
        }),
      )}
    </span>
  );
}

export function FrostCornerSvg({
  className = 'pointer-events-none absolute top-0 right-0 z-10 w-16 h-4',
}: {
  className?: string;
}) {
  const gradId = useId();
  return (
    <svg
      viewBox="0 0 64 16"
      preserveAspectRatio="none"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0" />
          <stop offset="42%" stopColor="#e0f2fe" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.62" />
        </linearGradient>
      </defs>
      <path
        d="M0 0h64v10.5c-3.5-2.5-6.5 1-10.5-1.2-3.8-2-6.8 1.5-11-.8-4.2-2.2-8.5 1.2-13-1.2-4.8-2.4-10.2-.4-15.5-2.6C8.5 2.4 3.8 1 0 0z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
}

export function SpiderwebCornerSvg({
  className = 'pointer-events-none absolute -top-0.5 -right-0.5 z-10 w-8 h-8',
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M48 0L8 10M48 0L18 26M48 0L34 40M48 0H4M48 0V44"
        stroke="rgba(228, 228, 231, 0.28)"
        strokeWidth="0.9"
      />
      <path
        d="M17 0c1 7 4 12 9 17 5 4 11 7 22 7M29 0c1 5 3 8 7 11 3 3 7 5 12 5"
        stroke="rgba(228, 228, 231, 0.22)"
        strokeWidth="0.85"
      />
    </svg>
  );
}

const EGG_THEMES = {
  lavender: { shell: '#ddd6fe', band: '#a78bfa', dot: '#f5f3ff' },
  mint: { shell: '#a7f3d0', band: '#34d399', dot: '#ecfdf5' },
} as const;

export function SeasonalEasterEgg({
  variant = 'lavender',
  className = '',
}: {
  variant?: keyof typeof EGG_THEMES;
  className?: string;
}) {
  const season = useLogoSeason();
  const { bursts, trigger } = useSeasonalBurst(season);
  const [hopKey, setHopKey] = useState(0);

  if (season !== 'easter') return null;

  const colors = EGG_THEMES[variant];

  const activate = () => {
    setHopKey((k) => k + 1);
    trigger('easter', `launcher-egg-${variant}`, 3);
  };

  return (
    <span className={`inline-flex items-center justify-center ${className}`}>
      <SeasonalBurstLayer bursts={bursts} />
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onMouseEnter={activate}
        onClick={activate}
        className={`relative cursor-pointer border-0 bg-transparent p-0.5 focus:outline-none ${styles.eggTrigger}`}
      >
        <svg
          key={hopKey}
          viewBox="0 0 18 22"
          fill="none"
          className={`w-3.5 h-4.5 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] ${
            hopKey > 0 ? styles.eggPop : ''
          }`}
        >
          <path
            d="M9 1.5C5.5 1.5 2.5 8 2.5 13.5 2.5 17.8 5.3 20.5 9 20.5s6.5-2.7 6.5-7C15.5 8 12.5 1.5 9 1.5z"
            fill={colors.shell}
            stroke="rgba(15, 23, 42, 0.45)"
            strokeWidth="1"
          />
          <path
            d="M3.2 12.2l2.4-1.8 2.2 1.8 2.4-1.8 2.2 1.8 2.4-1.8"
            stroke={colors.band}
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="7" cy="7" r="1.1" fill={colors.dot} />
        </svg>
      </button>
    </span>
  );
}
