import type { CSSProperties } from 'react';
import { useLogoSeason } from '../../hooks/useLogoSeason';
import styles from './seasonal.module.css';

const WINTER_FLAKES = [
  { left: '8%', size: 2.5, dur: '13s', delay: '-2s', drift: '14px', op: 0.24 },
  { left: '16%', size: 2, dur: '16s', delay: '-7s', drift: '-12px', op: 0.18 },
  { left: '25%', size: 3, dur: '12s', delay: '-4s', drift: '18px', op: 0.25 },
  { left: '34%', size: 2, dur: '15s', delay: '-9s', drift: '-10px', op: 0.2 },
  { left: '43%', size: 2.5, dur: '14s', delay: '-1s', drift: '16px', op: 0.22 },
  { left: '54%', size: 2, dur: '17s', delay: '-6s', drift: '-14px', op: 0.19 },
  {
    left: '63%',
    size: 3,
    dur: '12.5s',
    delay: '-10s',
    drift: '12px',
    op: 0.26,
  },
  { left: '72%', size: 2, dur: '15.5s', delay: '-3s', drift: '-16px', op: 0.2 },
  {
    left: '82%',
    size: 2.5,
    dur: '13.5s',
    delay: '-8s',
    drift: '14px',
    op: 0.24,
  },
  {
    left: '91%',
    size: 2,
    dur: '16.5s',
    delay: '-5s',
    drift: '-12px',
    op: 0.18,
  },
] as const;

const HALLOWEEN_SPECKS = [
  {
    left: '6%',
    bottom: '18%',
    size: 4,
    color: '#38bdf8',
    dur: '8.5s',
    delay: '-1s',
    drift: '10px',
  },
  {
    left: '11%',
    bottom: '28%',
    size: 3,
    color: '#c084fc',
    dur: '10s',
    delay: '-4s',
    drift: '-8px',
  },
  {
    left: '89%',
    bottom: '22%',
    size: 4,
    color: '#38bdf8',
    dur: '9s',
    delay: '-2.5s',
    drift: '-12px',
  },
  {
    left: '94%',
    bottom: '34%',
    size: 3,
    color: '#fb923c',
    dur: '11s',
    delay: '-6s',
    drift: '9px',
  },
  {
    left: '84%',
    bottom: '14%',
    size: 3.5,
    color: '#c084fc',
    dur: '9.5s',
    delay: '-7.5s',
    drift: '8px',
  },
] as const;

const VALENTINE_SPARKLES = [
  { left: '18%', top: '24%', color: '#fda4af', dur: '4.2s', delay: '0s' },
  { left: '31%', top: '16%', color: '#fecdd3', dur: '5.1s', delay: '-1.8s' },
  { left: '52%', top: '13%', color: '#fde68a', dur: '4.8s', delay: '-2.9s' },
  { left: '69%', top: '19%', color: '#fb7185', dur: '4.4s', delay: '-0.9s' },
  { left: '81%', top: '27%', color: '#fecdd3', dur: '5.4s', delay: '-3.4s' },
] as const;

const EASTER_FIREFLIES = [
  {
    left: '22%',
    top: '42%',
    size: 4,
    color: '#a7f3d0',
    dur: '7.2s',
    delay: '-1s',
    drift: '14px',
  },
  {
    left: '33%',
    top: '58%',
    size: 3,
    color: '#ddd6fe',
    dur: '8.4s',
    delay: '-3.5s',
    drift: '-12px',
  },
  {
    left: '46%',
    top: '34%',
    size: 3.5,
    color: '#fde68a',
    dur: '6.8s',
    delay: '-2s',
    drift: '10px',
  },
  {
    left: '58%',
    top: '63%',
    size: 4,
    color: '#a7f3d0',
    dur: '7.9s',
    delay: '-4.2s',
    drift: '-14px',
  },
  {
    left: '68%',
    top: '38%',
    size: 3,
    color: '#fbcfe8',
    dur: '8.1s',
    delay: '-0.6s',
    drift: '12px',
  },
  {
    left: '78%',
    top: '55%',
    size: 3.5,
    color: '#ddd6fe',
    dur: '7.5s',
    delay: '-5.1s',
    drift: '-10px',
  },
] as const;

export function SeasonalAmbient({
  eyesBlinking = false,
}: {
  eyesBlinking?: boolean;
}) {
  const season = useLogoSeason();

  if (season === 'normal' || season === 'birthday') return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[3] overflow-hidden"
    >
      {season === 'winter' && (
        <>
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 75% 45% at 50% 0%, rgba(186, 230, 253, 0.08) 0%, transparent 70%)',
            }}
          />
          {WINTER_FLAKES.map((flake, idx) => (
            <span
              key={idx}
              className={styles.ambientFlake}
              style={
                {
                  left: flake.left,
                  top: 0,
                  width: `${flake.size}px`,
                  height: `${flake.size}px`,
                  '--dur': flake.dur,
                  '--delay': flake.delay,
                  '--drift': flake.drift,
                  '--op': String(flake.op),
                } as CSSProperties
              }
            />
          ))}
        </>
      )}

      {season === 'halloween' && (
        <>
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 80% 55% at 50% 10%, rgba(88, 28, 135, 0.18) 0%, transparent 65%), radial-gradient(circle at center, transparent 35%, rgba(46, 16, 101, 0.25) 100%)',
            }}
          />
          {HALLOWEEN_SPECKS.map((speck, idx) => (
            <span
              key={idx}
              className={styles.soulSpeck}
              style={
                {
                  left: speck.left,
                  bottom: speck.bottom,
                  width: `${speck.size}px`,
                  height: `${speck.size}px`,
                  background: speck.color,
                  boxShadow: `0 0 8px ${speck.color}`,
                  '--dur': speck.dur,
                  '--delay': speck.delay,
                  '--drift': speck.drift,
                } as CSSProperties
              }
            />
          ))}
          <svg
            viewBox="0 0 28 10"
            fill="none"
            className="absolute left-1/2 top-[38%] h-3 w-8 translate-x-16 opacity-60"
          >
            <g
              className={eyesBlinking ? styles.eyesBlinkNow : styles.eyesBlink}
            >
              <path
                d="M2 5c2.5-2.5 6.5-2.5 9 0-2.5 2-6.5 2-9 0z"
                fill="#c084fc"
              />
              <path
                d="M17 5c2.5-2.5 6.5-2.5 9 0-2.5 2-6.5 2-9 0z"
                fill="#c084fc"
              />
              <circle cx="6.5" cy="5" r="1.1" fill="#faf5ff" />
              <circle cx="21.5" cy="5" r="1.1" fill="#faf5ff" />
            </g>
          </svg>
        </>
      )}

      {season === 'valentine' && (
        <>
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 75% 45% at 50% 0%, rgba(251, 113, 133, 0.08) 0%, transparent 68%)',
            }}
          />
          {VALENTINE_SPARKLES.map((spark, idx) => (
            <svg
              key={idx}
              viewBox="0 0 12 12"
              fill="none"
              className={`size-2.5 ${styles.valentineSparkle}`}
              style={
                {
                  left: spark.left,
                  top: spark.top,
                  '--dur': spark.dur,
                  '--delay': spark.delay,
                } as CSSProperties
              }
            >
              <path
                d="M6 0.5L7.1 4.9L11.5 6L7.1 7.1L6 11.5L4.9 7.1L0.5 6L4.9 4.9Z"
                fill={spark.color}
              />
            </svg>
          ))}
        </>
      )}

      {season === 'easter' && (
        <>
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 72% 48% at 50% 20%, rgba(16, 185, 129, 0.07) 0%, rgba(167, 139, 250, 0.05) 45%, transparent 72%)',
            }}
          />
          {EASTER_FIREFLIES.map((fly, idx) => (
            <span
              key={idx}
              className={styles.easterFirefly}
              style={
                {
                  left: fly.left,
                  top: fly.top,
                  width: `${fly.size}px`,
                  height: `${fly.size}px`,
                  background: fly.color,
                  boxShadow: `0 0 8px ${fly.color}`,
                  '--dur': fly.dur,
                  '--delay': fly.delay,
                  '--drift': fly.drift,
                } as CSSProperties
              }
            />
          ))}
        </>
      )}
    </div>
  );
}

export default SeasonalAmbient;
