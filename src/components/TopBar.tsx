import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useLogoSeason } from '../hooks/useLogoSeason';
import { useSeasonalBurst } from '../hooks/useSeasonalBurst';
import { Settings, ShieldCheck } from 'lucide-react';
import MinecraftAvatar from './MinecraftAvatar';
import {
  PixelHeartSvg,
  SeasonalBurstLayer,
  SeasonalEasterEgg,
  SpiderwebCornerSvg,
} from './seasonal/SeasonalAccents';
import seasonalStyles from './seasonal/seasonal.module.css';

interface TopBarProps {
  onSettingsClick: () => void;
  onAccountClick: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  onSettingsClick,
  onAccountClick,
}) => {
  const { authCache: user, discordUser } = useAuth();
  const season = useLogoSeason();
  const { bursts, trigger } = useSeasonalBurst(season);
  const [frostFlash, setFrostFlash] = useState(false);
  const frostTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (frostTimerRef.current !== null) {
        window.clearTimeout(frostTimerRef.current);
      }
    };
  }, []);

  const handleAccountClick = () => {
    if (season === 'winter') {
      setFrostFlash(true);
      if (frostTimerRef.current !== null) {
        window.clearTimeout(frostTimerRef.current);
      }
      frostTimerRef.current = window.setTimeout(() => {
        setFrostFlash(false);
        frostTimerRef.current = null;
      }, 650);
      trigger('winter', 'topbar-account', 3);
    } else if (season === 'valentine') {
      trigger('valentine', 'topbar-account-click', 4);
    }
    onAccountClick();
  };

  return (
    <header className="absolute top-0 left-0 right-0 p-8 pt-5 flex justify-between items-center z-40 pointer-events-none">
      <div
        className="relative pointer-events-auto"
        onMouseEnter={() => trigger('valentine', 'topbar-account-hover', 3)}
      >
        <button
          type="button"
          onClick={handleAccountClick}
          className={`group flex items-center gap-3.5 px-3.5 py-2.5 rounded-2xl bg-neutral-900/75 hover:bg-neutral-800/85 border border-white/10 hover:border-white/20 backdrop-blur-xl transition-colors duration-150 cursor-pointer shadow-lg text-left ${
            frostFlash ? seasonalStyles.frostShimmer : ''
          }`}
        >
          <div className="relative w-10 h-10 rounded-xl overflow-hidden bg-neutral-800 border border-white/10 flex items-center justify-center">
            <MinecraftAvatar uuid={user?.uuid} alt={user?.name ?? ''} />
          </div>

          <div className="flex flex-col pr-2">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold text-white tracking-tight group-hover:text-emerald-300 transition-colors">
                {user ? user.name : (discordUser?.username ?? 'Non connecté')}
              </span>
              {user && (
                <ShieldCheck
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-emerald-400"
                />
              )}
            </div>
            <span className="text-[11px] font-medium text-white/45">
              {user ? 'Compte Minecraft' : 'Compte Discord'}
            </span>
          </div>
        </button>
        {season === 'valentine' && (
          <PixelHeartSvg className="pointer-events-none absolute -top-1.5 -right-1.5 z-10 w-3.5 h-3.5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]" />
        )}
        <SeasonalBurstLayer bursts={bursts} />
      </div>

      <div className="relative pointer-events-auto">
        <button
          type="button"
          onClick={onSettingsClick}
          className="group relative w-11 h-11 rounded-2xl bg-neutral-900/75 hover:bg-neutral-800/85 border border-white/10 hover:border-white/20 backdrop-blur-xl flex items-center justify-center text-white/75 hover:text-white transition-colors duration-150 cursor-pointer shadow-lg overflow-hidden"
          title="Paramètres"
          aria-label="Paramètres"
        >
          {season === 'halloween' && <SpiderwebCornerSvg />}
          <Settings className="w-5 h-5 transition-transform duration-300 group-hover:rotate-45" />
        </button>
        {season === 'easter' && (
          <SeasonalEasterEgg
            variant="mint"
            className="absolute -bottom-2 -left-2 z-10"
          />
        )}
      </div>
    </header>
  );
};

export default TopBar;
