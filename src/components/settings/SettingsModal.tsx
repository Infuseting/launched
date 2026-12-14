import { useModalFocus } from '../../hooks/useModalFocus';
import React, { Suspense, lazy, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { state as sourceState, type LauncherState } from '../../state';
import type {
  AppHandlers,
  AppSettings,
  SessionSettings,
  SettingsTabId,
} from '../../types';
import FullScreenOverlay from '../FullScreenOverlay';
import AccountsTab from './AccountsTab';
import SettingsGeneralTab from './SettingsGeneralTab';
import SettingsAdvancedTab from './SettingsAdvancedTab';
import { Users, Palette, Sliders, Terminal, Layers } from 'lucide-react';

// The WebGL preview is only needed when the skin studio is opened.
const SkinTab = lazy(() => import('../skin/SkinTab'));

interface SettingsModalProps {
  isOpen: boolean;
  state: LauncherState;
  handlers: Pick<
    AppHandlers,
    | 'handleSettingsToggle'
    | 'handleTabChange'
    | 'handleAccountSwap'
    | 'handleAccountRemove'
    | 'handleLoginAdd'
    | 'saveSettings'
    | 'handleCheckUpdate'
    | 'handleInstallUpdate'
    | 'handleDiscordLogout'
    | 'handleDiscordLogin'
  >;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  state,
  handlers,
}) => {
  const dialogRef = useModalFocus(isOpen, 10);
  const { maxSystemRam, activeSettingsTab } = state;
  const activeSession = state.globalSessions[state.activeSessionIndex];
  const sessionName = activeSession?.name;

  const getSessionSettings = React.useCallback(
    (settings: AppSettings, name: string | undefined): SessionSettings => {
      if (name && settings.sessions[name]) {
        return settings.sessions[name];
      }
      return settings.defaultSettings;
    },
    [],
  );

  const currentEffective = getSessionSettings(
    state.currentSettings,
    sessionName,
  );

  const toGb = React.useCallback((val: number): number => {
    if (val <= 0) return 1;
    return val < 64 ? val : Math.max(1, Math.round(val / 1024));
  }, []);

  const [localMinRam, setLocalMinRam] = React.useState(
    toGb(currentEffective.minRam),
  );
  const [localMaxRam, setLocalMaxRam] = React.useState(
    toGb(currentEffective.maxRam),
  );
  const [localShowLogs, setLocalShowLogs] = React.useState(
    currentEffective.showLogs,
  );
  const [localJvmArgs, setLocalJvmArgs] = React.useState(
    currentEffective.jvmArgs,
  );
  const [localWrapperCommand, setLocalWrapperCommand] = React.useState(
    currentEffective.wrapperCommand,
  );
  const [localTelemetryEnabled, setLocalTelemetryEnabled] = React.useState(
    state.currentSettings.telemetryEnabled !== false,
  );

  const saveTimeoutRef = useRef<number | null>(null);
  const hasPendingSaveRef = useRef(false);

  const flushSave = React.useCallback(() => {
    if (saveTimeoutRef.current !== null) {
      window.clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }

    if (hasPendingSaveRef.current) {
      hasPendingSaveRef.current = false;
      void handlers.saveSettings();
    }
  }, [handlers]);

  const scheduleSave = React.useCallback(
    (immediate = false) => {
      hasPendingSaveRef.current = true;

      if (saveTimeoutRef.current !== null) {
        window.clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
      }

      if (immediate) {
        flushSave();
        return;
      }

      saveTimeoutRef.current = window.setTimeout(() => {
        flushSave();
      }, 250);
    },
    [flushSave],
  );

  const updateSetting = React.useCallback(
    <K extends keyof SessionSettings>(
      key: K,
      value: SessionSettings[K],
      persist = false,
    ) => {
      if (!sessionName) return;

      if (!sourceState.currentSettings.sessions[sessionName]) {
        sourceState.currentSettings.sessions[sessionName] = {
          ...sourceState.currentSettings.defaultSettings,
        };
      }

      sourceState.currentSettings.sessions[sessionName][key] = value;

      if (persist) {
        scheduleSave(true);
      } else {
        scheduleSave();
      }
    },
    [sessionName, scheduleSave],
  );

  useEffect(() => {
    if (!isOpen) {
      flushSave();
    }
  }, [isOpen, flushSave]);

  useEffect(() => {
    return () => flushSave();
  }, [flushSave]);

  useEffect(() => {
    if (isOpen) {
      const current = getSessionSettings(state.currentSettings, sessionName);
      setLocalMinRam(toGb(current.minRam));
      setLocalMaxRam(toGb(current.maxRam));
      setLocalShowLogs(current.showLogs);
      setLocalJvmArgs(current.jvmArgs);
      setLocalWrapperCommand(current.wrapperCommand);
      setLocalTelemetryEnabled(
        state.currentSettings.telemetryEnabled !== false,
      );
    }
  }, [
    isOpen,
    activeSettingsTab,
    state.currentSettings,
    sessionName,
    getSessionSettings,
    toGb,
  ]);

  const handleMinRamChange = (valGb: number) => {
    setLocalMinRam(valGb);
    updateSetting('minRam', valGb * 1024);
    if (valGb > localMaxRam) {
      setLocalMaxRam(valGb);
      updateSetting('maxRam', valGb * 1024);
    }
  };

  const handleMaxRamChange = (valGb: number) => {
    setLocalMaxRam(valGb);
    updateSetting('maxRam', valGb * 1024);
    if (valGb < localMinRam) {
      setLocalMinRam(valGb);
      updateSetting('minRam', valGb * 1024);
    }
  };

  const handleShowLogsChange = (val: boolean) => {
    setLocalShowLogs(val);
    updateSetting('showLogs', val, true);
  };

  const handleJvmArgsChange = (val: string) => {
    setLocalJvmArgs(val);
    updateSetting('jvmArgs', val);
  };

  const handleWrapperCommandChange = (val: string) => {
    setLocalWrapperCommand(val);
    updateSetting('wrapperCommand', val);
  };

  const tabs: {
    id: SettingsTabId;
    label: string;
    icon: typeof Users;
    desc: string;
  }[] = [
    {
      id: 'account',
      label: 'Comptes',
      icon: Users,
      desc: 'Minecraft et Discord',
    },
    {
      id: 'skin',
      label: 'Skin Studio 3D',
      icon: Palette,
      desc: 'Vestiaire 3D, cape et bibliothèque',
    },
    {
      id: 'general',
      label: 'Général et RAM',
      icon: Sliders,
      desc: 'Mémoire, logs et mises à jour',
    },
    {
      id: 'advanced',
      label: 'Paramètres avancés',
      icon: Terminal,
      desc: 'Arguments JVM et wrapper',
    },
  ];

  return (
    <FullScreenOverlay
      isOpen={isOpen}
      dialogRef={dialogRef}
      titleId="settings-title"
      backLabel="Retour"
      onBack={() => handlers.handleSettingsToggle(false)}
      titleSlot={
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            id="settings-title"
            className="shrink-0 text-sm font-bold tracking-tight"
          >
            Paramètres
          </span>
          {sessionName &&
            (activeSettingsTab === 'general' ||
              activeSettingsTab === 'advanced') && (
              <span
                title={sessionName}
                className="min-w-0 text-[11px] font-medium text-white/60 bg-white/5 px-2.5 py-0.5 rounded-md border border-white/10 flex items-center gap-1.5"
              >
                <Layers
                  className="w-3 h-3 shrink-0 text-emerald-400"
                  aria-hidden="true"
                />
                <span className="truncate">{sessionName}</span>
              </span>
            )}
        </div>
      }
      rightSlot={
        <span
          className={`shrink-0 text-[11px] text-white/45 ${
            activeSettingsTab === 'general' || activeSettingsTab === 'advanced'
              ? 'sr-only lg:not-sr-only'
              : 'hidden'
          }`}
        >
          Sauvegarde automatique
        </span>
      }
    >
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar Navigation */}
        <aside className="w-56 lg:w-64 border-r border-white/10 bg-black/20 p-4 lg:p-5 flex flex-col justify-between flex-shrink-0">
          <nav className="space-y-1.5" aria-label="Catégories des paramètres">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = state.activeSettingsTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handlers.handleTabChange(tab.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors cursor-pointer border ${
                    isActive
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : 'bg-transparent border-transparent text-white/65 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                      isActive
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-white/5 text-white/45'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-xs block truncate">
                      {tab.label}
                    </span>
                    <span className="text-[11px] text-white/40 block truncate mt-0.5">
                      {tab.desc}
                    </span>
                  </div>
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-white/10 flex items-center justify-between text-[11px] text-white/45 px-2">
            <span>Launched</span>
            <span className="font-mono">v{state.appVersion}</span>
          </div>
        </aside>

        {/* Right Content Area */}
        <main className="flex-1 min-w-0 overflow-y-auto p-6 xl:p-8 custom-scrollbar">
          <div
            className={`${activeSettingsTab === 'skin' ? 'max-w-6xl' : 'max-w-4xl'} mx-auto`}
          >
            <AnimatePresence mode="wait">
              {activeSettingsTab === 'account' && (
                <motion.div
                  key="account"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.14 }}
                  className="space-y-6"
                >
                  <AccountsTab state={state} handlers={handlers} />
                </motion.div>
              )}

              {activeSettingsTab === 'skin' && (
                <motion.div
                  key="skin"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.14 }}
                  className="space-y-6"
                >
                  <div>
                    <h2 className="text-xl font-bold tracking-tight">
                      Vestiaire 3D
                    </h2>
                    <p className="text-white/50 text-xs mt-1">
                      Personnage 3D, cape Mojang et bibliothèque de skins.
                    </p>
                  </div>

                  <Suspense
                    fallback={
                      <p
                        role="status"
                        className="py-12 text-center text-sm text-white/60"
                      >
                        Chargement du studio de skins…
                      </p>
                    }
                  >
                    <SkinTab />
                  </Suspense>
                </motion.div>
              )}

              {activeSettingsTab === 'general' && (
                <motion.div
                  key="general"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.14 }}
                  className="space-y-6"
                >
                  <div>
                    <h2 className="text-xl font-bold tracking-tight">
                      Général et mémoire
                    </h2>
                    <p className="text-white/50 text-xs mt-1">
                      Mémoire allouée à Java, console de logs et mises à jour.
                    </p>
                  </div>

                  <SettingsGeneralTab
                    localMinRam={localMinRam}
                    localMaxRam={localMaxRam}
                    localShowLogs={localShowLogs}
                    localTelemetryEnabled={localTelemetryEnabled}
                    maxSystemRam={Math.max(2, Math.round(maxSystemRam / 1024))}
                    state={state}
                    handlers={handlers}
                    onMinRamChange={handleMinRamChange}
                    onMaxRamChange={handleMaxRamChange}
                    onShowLogsChange={handleShowLogsChange}
                    onTelemetryEnabledChange={(val) => {
                      setLocalTelemetryEnabled(val);
                      sourceState.currentSettings.telemetryEnabled = val;
                      scheduleSave(true);
                    }}
                  />
                </motion.div>
              )}

              {activeSettingsTab === 'advanced' && (
                <motion.div
                  key="advanced"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.14 }}
                  className="space-y-6"
                >
                  <div>
                    <h2 className="text-xl font-bold tracking-tight">
                      Paramètres avancés
                    </h2>
                    <p className="text-white/50 text-xs mt-1">
                      Arguments JVM et commande wrapper de lancement.
                    </p>
                  </div>

                  <SettingsAdvancedTab
                    localJvmArgs={localJvmArgs}
                    localWrapperCommand={localWrapperCommand}
                    onJvmArgsChange={handleJvmArgsChange}
                    onWrapperCommandChange={handleWrapperCommandChange}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </main>
      </div>
    </FullScreenOverlay>
  );
};

export default SettingsModal;
