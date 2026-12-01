export const LOGO_SEASONS = [
  'normal',
  'winter',
  'halloween',
  'easter',
  'birthday',
  'valentine',
] as const;

export type LogoSeason = (typeof LOGO_SEASONS)[number];

/** Annual calendar based on the visitor's local date, never the build/server timezone. */
export function getLogoSeason(date: Date): LogoSeason {
  const month = date.getMonth();
  const day = date.getDate();
  if (month === 1 && day === 14) return 'valentine';
  if (month === 5 && day === 28) return 'birthday';
  if (month === 3) return 'easter';
  if (month === 9) return 'halloween';
  if (month === 11) return 'winter';
  return 'normal';
}

/** Development preview only; callers deliberately skip this in production. */
export function getLogoSeasonPreview(search: string): LogoSeason | null {
  const params = new URLSearchParams(search);
  const preview = params.get('season');
  if (LOGO_SEASONS.some((season) => season === preview))
    return preview as LogoSeason;
  const winter = params.get('winter');
  if (winter === '1') return 'winter';
  if (winter === '0') return 'normal';
  return null;
}
