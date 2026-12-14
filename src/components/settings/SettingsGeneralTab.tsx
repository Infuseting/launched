import React from 'react';
import type { LauncherState } from '../../state';
import type { AppHandlers } from '../../types';
import Slider from '../ui/Slider';
import Switch from '../ui/Switch';
import {
  Cpu,
  Terminal,
  RefreshCw,
  ArrowUpCircle,
  ExternalLink,
  BarChart3,
} from 'lucide-react';
import { open } from '@tauri-apps/plugin-shell';
import DiscordIcon from '../DiscordIcon';

interface SettingsGeneralTabProps {
  localMinRam: number;
  localMaxRam: number;
  localShowLogs: boolean;
  localTelemetryEnabled: boolean;
  maxSystemRam: number;
  state: LauncherState;
  handlers: Pick<AppHandlers, 'handleCheckUpdate' | 'handleInstallUpdate'>;
  onMinRamChange: (val: number) => void;
  onMaxRamChange: (val: number) => void;
  onShowLogsChange: (val: boolean) => void;
  onTelemetryEnabledChange: (val: boolean) => void;
}

export const SettingsGeneralTab: React.FC<SettingsGeneralTabProps> = ({
  localMinRam,
  localMaxRam,
  localShowLogs,
  localTelemetryEnabled,
  maxSystemRam,
  state,
  handlers,
  onMinRamChange,
  onMaxRamChange,
  onShowLogsChange,
  onTelemetryEnabledChange,
}) => {
  return (
    <div className="space-y-5">
      {/* RAM Allocation Panel */}
      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-3 pb-3 border-b border-white/10">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center text-emerald-400">
            <Cpu className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-white font-semibold text-sm tracking-tight">
              Mémoire RAM
            </h3>
            <p className="text-[11px] text-white/45">
              Mémoire détectée : {maxSystemRam} Go
            </p>
          </div>
        </div>

        <div className="grid gap-5">
          <Slider
            label="RAM minimale"
            min={1}
            max={maxSystemRam}
            step={1}
            value={localMinRam}
            unit="Go"
            onChange={onMinRamChange}
          />

          <Slider
            label="RAM maximale"
            min={1}
            max={maxSystemRam}
            step={1}
            value={localMaxRam}
            unit="Go"
            onChange={onMaxRamChange}
          />
        </div>
      </div>

      {/* Logs & Diagnostics Panel */}
      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-white/70">
              <Terminal className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-white font-semibold text-sm tracking-tight">
                Console de logs en jeu
              </h3>
              <p className="text-white/45 text-[11px]">
                Ouvre une fenêtre de logs pendant l&apos;exécution
              </p>
            </div>
          </div>
          <Switch
            aria-label="Afficher la console de logs en jeu"
            checked={localShowLogs}
            onChange={onShowLogsChange}
          />
        </div>
      </div>

      {/* Anonymous Telemetry Panel */}
      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-blue-500/15 border border-blue-400/25 flex items-center justify-center text-blue-400">
              <BarChart3 className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-white font-semibold text-sm tracking-tight">
                Statistiques anonymes
              </h3>
              <p className="text-white/45 text-[11px]">
                Compteurs agrégés sans identifiant ni IP pour améliorer le
                launcher
              </p>
            </div>
          </div>
          <Switch
            aria-label="Activer les statistiques anonymes"
            checked={localTelemetryEnabled}
            onChange={onTelemetryEnabledChange}
          />
        </div>
      </div>

      {/* Launcher Update Panel */}
      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-white/85">
              <ArrowUpCircle className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-white font-semibold text-sm tracking-tight">
                Mise à jour du launcher
              </h3>
              <p className="text-white/45 text-[11px] font-mono">
                v{state.appVersion}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handlers.handleCheckUpdate()}
            disabled={state.isCheckingUpdate || state.isInstallingUpdate}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
          >
            <RefreshCw
              aria-hidden="true"
              className={`w-3.5 h-3.5 ${state.isCheckingUpdate ? 'animate-spin' : ''}`}
            />
            <span>{state.isCheckingUpdate ? 'Recherche...' : 'Vérifier'}</span>
          </button>
        </div>

        {state.updateManifest && (
          <div className="p-4 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-2 h-2 rounded-full bg-emerald-400 flex-shrink-0" />
              <div className="min-w-0">
                <span className="text-xs font-semibold text-white block">
                  Version {state.updateManifest.version} disponible
                </span>
                <span className="text-[11px] text-white/45 block truncate">
                  Prête à installer
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handlers.handleInstallUpdate()}
              disabled={state.isInstallingUpdate}
              className="px-4 py-2 rounded-xl bg-white text-neutral-950 font-semibold text-xs hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-50 flex-shrink-0"
            >
              {state.isInstallingUpdate ? 'Installation...' : 'Installer'}
            </button>
          </div>
        )}
      </div>

      {/* Discord Panel */}
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center text-indigo-300 shrink-0">
            <DiscordIcon aria-hidden="true" className="h-4 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white tracking-tight">
              Discord Launched
            </h3>
            <p className="text-[11px] text-white/45">
              Support et annonces du launcher
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void open('https://discord.gg/MT2urwnNx')}
          className="flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 text-xs font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
        >
          Rejoindre
          <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

export default SettingsGeneralTab;
