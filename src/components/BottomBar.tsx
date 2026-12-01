import React, { useState } from 'react';
import { useLauncherSelector } from '../state';
import { useSessions } from '../hooks/useSessions';
import { useSyncProgress } from '../hooks/useSyncProgress';
import { useLogoSeason } from '../hooks/useLogoSeason';
import { useSeasonalBurst } from '../hooks/useSeasonalBurst';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FrostCornerSvg,
  SeasonalBurstLayer,
  SeasonalEasterEgg,
  SnowflakeSvg,
} from './seasonal/SeasonalAccents';
import seasonalStyles from './seasonal/seasonal.module.css';
import {
  Play,
  ChevronUp,
  Users,
  Server,
  Shield,
  Layers,
  Download,
  FileText,
} from 'lucide-react';

interface BottomBarProps {
  onPlayClick: () => void;
  onServerSelectClick: () => void;
  isSyncing: boolean;
}

export const BottomBar: React.FC<BottomBarProps> = ({
  onPlayClick,
  onServerSelectClick,
  isSyncing: isSynchronizing,
}) => {
  const { activeSession: session, sessionsLoading } = useSessions();
  const { syncProgress } = useSyncProgress();
  const isPreparingLaunch = useLauncherSelector((s) => s.isPreparingLaunch);
  const sessionLinkError = useLauncherSelector((s) => s.sessionLinkError);
  const isSyncing = isSynchronizing || isPreparingLaunch;
  const canPlay =
    !isSyncing && !!session && !sessionsLoading && !sessionLinkError;
  const serverStatus = useLauncherSelector((s) => s.serverStatus);
  const mojangStatus = useLauncherSelector((s) => s.mojangStatus);
  const season = useLogoSeason();
  const { bursts, trigger } = useSeasonalBurst(season);
  const [showStatusPopover, setShowStatusPopover] = useState(false);
  const [showSyncTooltip, setShowSyncTooltip] = useState(false);
  const [playHovered, setPlayHovered] = useState(false);

  const playersOnline = serverStatus?.players?.online ?? 0;
  const playersMax = serverStatus?.players?.max ?? 0;
  const isOnline = serverStatus?.online ?? false;

  const currentFile = syncProgress.current_file || '';
  const filesDone = syncProgress.files_done || 0;
  const totalFiles = syncProgress.total_files || 0;
  const percentage = Math.round(syncProgress.percentage || 0);

  const fileNameOnly = currentFile
    ? currentFile.split(/[/\\]/).pop() || currentFile
    : 'Synchronisation...';

  return (
    <footer className="fixed bottom-0 left-0 right-0 p-8 pb-10 flex flex-col items-center gap-4 z-40">
      {/* Session Pill & Status Tooltip Popover */}
      <div className="relative">
        <AnimatePresence>
          {showStatusPopover && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.14 }}
              className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-64 p-4 rounded-2xl bg-neutral-900/95 border border-white/10 backdrop-blur-xl shadow-2xl text-white space-y-3 z-50 pointer-events-none"
            >
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white/50 mb-1.5">
                  <Server className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Serveur de jeu</span>
                </div>
                <div className="flex justify-between items-center text-xs bg-white/5 px-2.5 py-1.5 rounded-xl border border-white/5">
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-400' : 'bg-red-400'}`}
                    />
                    <span className="font-semibold">
                      {isOnline ? 'En ligne' : 'Hors ligne'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 font-mono text-white/60 text-[11px]">
                    <Users className="w-3 h-3 opacity-60" aria-hidden="true" />
                    <span>
                      {isOnline ? `${playersOnline}/${playersMax}` : '--'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-white/5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white/50 mb-1">
                  <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Services Mojang</span>
                </div>
                {[
                  {
                    id: 'auth',
                    label: 'Authentification',
                    ok: mojangStatus?.auth ?? true,
                  },
                  {
                    id: 'session',
                    label: 'Sessions multijoueur',
                    ok: mojangStatus?.session ?? true,
                  },
                  {
                    id: 'api',
                    label: 'API et skins',
                    ok: mojangStatus?.api ?? true,
                  },
                ].map((svc) => (
                  <div
                    key={svc.id}
                    className="flex justify-between items-center text-[11px] text-white/75 px-1"
                  >
                    <span>{svc.label}</span>
                    <div
                      className={`w-1.5 h-1.5 rounded-full ${svc.ok ? 'bg-emerald-400' : 'bg-red-400'}`}
                    />
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onMouseEnter={() => setShowStatusPopover(true)}
          onMouseLeave={() => setShowStatusPopover(false)}
          onFocus={() => setShowStatusPopover(true)}
          onBlur={() => setShowStatusPopover(false)}
          onClick={onServerSelectClick}
          className="group relative overflow-hidden flex items-center gap-3 px-5 py-2 rounded-2xl bg-neutral-900/70 hover:bg-neutral-800/85 border border-white/10 hover:border-white/20 backdrop-blur-xl transition-colors duration-150 cursor-pointer shadow-lg"
        >
          {season === 'winter' && <FrostCornerSvg />}
          <div className="flex items-center gap-2">
            <div
              className={`w-2.5 h-2.5 rounded-full ${isOnline ? 'bg-emerald-400' : 'bg-red-400'}`}
            />
            <span className="text-white font-bold text-sm tracking-tight group-hover:text-emerald-300 transition-colors">
              {session?.name || 'Launched'}
            </span>
          </div>

          <div className="h-3.5 w-px bg-white/10" aria-hidden="true" />

          <div className="flex items-center gap-1.5 text-white/50 group-hover:text-white/80 text-[11px] font-medium transition-colors">
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Changer</span>
            <ChevronUp
              aria-hidden="true"
              className="w-3 h-3 transition-transform group-hover:-translate-y-0.5"
            />
          </div>
        </button>
        {season === 'winter' && (
          <SnowflakeSvg
            color="#bae6fd"
            className="pointer-events-none absolute -top-1.5 left-3 z-10 w-3 h-3 opacity-80 drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]"
          />
        )}
        {season === 'easter' && (
          <SeasonalEasterEgg
            variant="lavender"
            className="absolute -top-2.5 -right-2 z-20"
          />
        )}
      </div>

      {/* Hero Play & Sync Button Container */}
      <div
        className="relative w-full max-w-[360px]"
        onMouseEnter={() => {
          if (isSyncing) setShowSyncTooltip(true);
          setPlayHovered(true);
          if (season === 'winter') trigger('winter', 'bottom-play-hover', 3);
          if (season === 'valentine')
            trigger('valentine', 'bottom-play-hover', 4);
        }}
        onMouseLeave={() => {
          setShowSyncTooltip(false);
          setPlayHovered(false);
        }}
      >
        <SeasonalBurstLayer bursts={bursts} />
        <AnimatePresence>
          {isSyncing && showSyncTooltip && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.14 }}
              className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-[360px] p-4 rounded-2xl bg-neutral-900/95 border border-white/15 backdrop-blur-xl shadow-2xl text-white space-y-2.5 z-50"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Téléchargement</span>
                </div>
                {totalFiles > 0 && (
                  <span className="text-[11px] font-mono font-semibold text-white/60 bg-white/5 px-2 py-0.5 rounded-md border border-white/5">
                    {filesDone} / {totalFiles} fichiers
                  </span>
                )}
              </div>

              <div className="p-2.5 rounded-xl bg-black/50 border border-white/5 space-y-1">
                <div className="flex items-center gap-1 text-[11px] text-white/45 font-medium">
                  <FileText className="w-3 h-3" aria-hidden="true" />
                  <span>Fichier en cours :</span>
                </div>
                <p className="font-mono text-xs text-white/90 break-all leading-relaxed max-h-24 overflow-y-auto custom-scrollbar pr-1">
                  {currentFile || 'Préparation des fichiers...'}
                </p>
              </div>

              <div className="flex justify-between items-center text-xs pt-0.5">
                <span className="text-white/50 text-[11px]">Progression</span>
                <span className="font-mono font-bold text-emerald-400 tabular-nums">
                  {percentage}%
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => {
            if (season === 'valentine') {
              trigger('valentine', 'bottom-play-click', 4);
            }
            onPlayClick();
          }}
          disabled={!canPlay}
          className={`
            relative overflow-hidden
            w-full h-[60px] rounded-2xl
            flex items-center justify-center
            transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed
            ${
              isSyncing
                ? 'bg-neutral-900/95 border border-white/10 shadow-xl cursor-default'
                : 'bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-black border border-emerald-400/50 shadow-xl disabled:opacity-50'
            }
            ${season === 'winter' && playHovered ? seasonalStyles.frostShimmer : ''}
            ${
              season === 'halloween' && (playHovered || isSyncing)
                ? seasonalStyles.eerieGlow
                : ''
            }
          `}
        >
          {isSyncing ? (
            <div className="flex flex-col justify-center w-full px-6 gap-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-white">
                <span className="text-white/80 truncate max-w-[220px] text-[11px] font-medium">
                  {fileNameOnly}
                </span>
                <span className="font-mono text-emerald-400 tabular-nums">
                  {percentage}%
                </span>
              </div>
              <div className="w-full h-2 bg-neutral-800 rounded-full overflow-hidden border border-white/5">
                <motion.div
                  className="h-full bg-emerald-400 rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(2, percentage)}%` }}
                  transition={{ type: 'spring', bounce: 0, duration: 0.3 }}
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Play
                className="w-6 h-6 fill-current text-neutral-950"
                aria-hidden="true"
              />
              <span className="text-xl tracking-widest uppercase font-black">
                JOUER
              </span>
            </div>
          )}
        </button>
      </div>
    </footer>
  );
};

export default BottomBar;
