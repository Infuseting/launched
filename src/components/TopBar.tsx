import React from 'react';
import { useAuth } from '../hooks/useAuth';
import { Settings, ShieldCheck } from 'lucide-react';
import MinecraftAvatar from './MinecraftAvatar';

interface TopBarProps {
  onSettingsClick: () => void;
  onAccountClick: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  onSettingsClick,
  onAccountClick,
}) => {
  const { authCache: user, discordUser } = useAuth();

  return (
    <header className="absolute top-0 left-0 right-0 p-8 pt-5 flex justify-between items-center z-40 pointer-events-none">
      <button
        type="button"
        onClick={onAccountClick}
        className="group pointer-events-auto flex items-center gap-3.5 px-3.5 py-2.5 rounded-2xl bg-neutral-900/75 hover:bg-neutral-800/85 border border-white/10 hover:border-white/20 backdrop-blur-xl transition-colors duration-150 cursor-pointer shadow-lg text-left"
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

      <button
        type="button"
        onClick={onSettingsClick}
        className="group pointer-events-auto w-11 h-11 rounded-2xl bg-neutral-900/75 hover:bg-neutral-800/85 border border-white/10 hover:border-white/20 backdrop-blur-xl flex items-center justify-center text-white/75 hover:text-white transition-colors duration-150 cursor-pointer shadow-lg"
        title="Paramètres"
        aria-label="Paramètres"
      >
        <Settings className="w-5 h-5 transition-transform duration-300 group-hover:rotate-45" />
      </button>
    </header>
  );
};

export default TopBar;
