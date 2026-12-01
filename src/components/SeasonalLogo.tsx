import { useLogoSeason } from '../hooks/useLogoSeason';

/** Seasonal SVG decorations preserve the original rocket's silhouette and colors. */
export default function SeasonalLogo({
  className = '',
}: {
  className?: string;
}) {
  const season = useLogoSeason();
  return (
    <span className={`relative inline-block shrink-0 ${className}`}>
      <img src="/icon.png" alt="" className="h-full w-full object-contain" />
      {season !== 'normal' && (
        <img
          src={`/seasonal/${season}.svg`}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      )}
    </span>
  );
}
