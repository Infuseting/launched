import { useModalFocus } from '../hooks/useModalFocus';
import React, { useState } from 'react';
import type { LauncherState } from '../state';
import type { Session } from '../types';
import { getLocalSessionNames } from '../services/sessions';
import {
  Server,
  Star,
  Check,
  Search,
  Box,
  Settings,
  Trash2,
  LoaderCircle,
} from 'lucide-react';
import defaultBackground from '../assets/default-bg.jpg';
import FullScreenOverlay from './FullScreenOverlay';
import ModalShell from './ModalShell';

interface ServerSelectModalProps {
  isOpen: boolean;
  state: LauncherState;
  onSelect: (index: number) => void;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onDelete: (session: Session) => Promise<void>;
  onFetchAssets?: (index: number) => Promise<void>;
  onOpenOptionalMods?: (session: Session) => void;
}

export const ServerSelectModal: React.FC<ServerSelectModalProps> = ({
  isOpen,
  state,
  onSelect,
  onClose,
  onRefresh,
  onDelete,
  onFetchAssets,
  onOpenOptionalMods,
}) => {
  const dialogRef = useModalFocus(isOpen, 20);
  const [searchQuery, setSearchQuery] = useState('');
  const [localSessionNames, setLocalSessionNames] = useState<string[]>([]);
  const [sessionToDelete, setSessionToDelete] = useState<Session | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteMessage, setDeleteMessage] = useState<string | null>(null);
  const confirmationRef = useModalFocus(isOpen && !!sessionToDelete, 25);
  const isDeleting = !!state.deletingSessionName;
  const isBusy = state.isSyncing || state.isPreparingLaunch || isDeleting;

  const sessionNames = React.useMemo(
    () => state.globalSessions.map((session) => session.name),
    [state.globalSessions],
  );
  const sessionNamesKey = sessionNames.join('\0');

  React.useEffect(() => {
    if (!isOpen || isBusy || state.sessionsLoading) return;
    let cancelled = false;
    const namesToCheck = sessionNamesKey ? sessionNamesKey.split('\0') : [];
    void getLocalSessionNames(namesToCheck)
      .then((names) => {
        if (!cancelled) setLocalSessionNames(names);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLocalSessionNames([]);
          console.error('Failed to check local session files:', error);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, isBusy, state.sessionsLoading, sessionNamesKey]);

  const confirmDelete = async () => {
    if (!sessionToDelete || isBusy) return;
    setDeleteError(null);
    try {
      await onDelete(sessionToDelete);
      setLocalSessionNames((names) =>
        names.filter((name) => name !== sessionToDelete.name),
      );
      setDeleteMessage(
        `Fichiers locaux de « ${sessionToDelete.name} » supprimés.`,
      );
      setSessionToDelete(null);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : String(error));
    }
  };

  React.useEffect(() => {
    if (isOpen && onFetchAssets) {
      state.globalSessions.forEach((s, index) => {
        if (!s.assetsData && s.assetsPath) {
          void onFetchAssets(index);
        }
      });
    }
  }, [isOpen, state.globalSessions, onFetchAssets]);

  const filteredSessions = state.globalSessions
    .map((s, index) => ({ ...s, originalIndex: index }))
    .filter(
      (s) =>
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.minecraft.includes(searchQuery),
    );

  return (
    <FullScreenOverlay
      isOpen={isOpen}
      dialogRef={dialogRef}
      titleId="server-select-title"
      backLabel="Retour"
      backDisabled={isDeleting}
      onBack={onClose}
      titleSlot={
        <div className="flex items-center gap-2.5">
          <Server
            className="w-4 h-4 text-emerald-400 shrink-0"
            aria-hidden="true"
          />
          <span
            id="server-select-title"
            className="text-sm font-bold tracking-tight"
          >
            Serveurs
          </span>
          <span className="text-xs font-mono text-white/50 bg-white/5 px-2 py-0.5 rounded-md border border-white/10">
            {state.globalSessions.length}
          </span>
        </div>
      }
      rightSlot={
        <div className="relative w-60 sm:w-80">
          <Search
            className="w-4 h-4 text-white/35 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Rechercher un serveur par nom ou version"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher par nom ou version..."
            className="w-full bg-white/5 border border-white/10 focus:border-white/30 rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-white/30 outline-none transition-colors"
          />
        </div>
      }
    >
      <main className="flex-1 overflow-y-auto p-6 lg:p-8 custom-scrollbar">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold tracking-tight">
                Choisir une session
              </h2>
              <p className="text-white/50 text-xs mt-1">
                Sélectionnez le serveur ou le modpack à lancer.
              </p>
            </div>
            <button
              type="button"
              disabled={state.sessionsLoading || isBusy}
              onClick={() => void onRefresh()}
              className="min-h-10 shrink-0 rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-semibold text-white/85 transition-colors hover:bg-white/10 cursor-pointer disabled:opacity-50"
            >
              {state.sessionsLoading ? 'Actualisation…' : 'Actualiser'}
            </button>
          </div>

          {deleteMessage && (
            <p
              role="status"
              className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-xs text-emerald-200"
            >
              {deleteMessage}
            </p>
          )}

          {filteredSessions.length === 0 ? (
            <div className="text-center py-16 text-white/40 text-xs rounded-2xl border border-dashed border-white/10 p-10 space-y-2">
              <Box className="w-9 h-9 mx-auto opacity-35" aria-hidden="true" />
              <p className="font-semibold text-sm text-white/70">
                Aucun serveur trouvé
              </p>
              <p className="text-xs text-white/40">
                Modifiez votre recherche pour afficher d&apos;autres sessions.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredSessions.map((s) => {
                const isActive = s.originalIndex === state.activeSessionIndex;
                const rawBg = Array.isArray(s.assetsData?.background)
                  ? s.assetsData.background[0]
                  : s.assetsData?.background;
                const bgUrl = rawBg || defaultBackground;

                return (
                  <div
                    key={s.originalIndex}
                    className={`
                      group relative rounded-2xl overflow-hidden border transition-colors duration-150 flex flex-col justify-between min-h-48
                      ${
                        isActive
                          ? 'bg-neutral-900 border-emerald-500/50'
                          : 'bg-white/[0.03] hover:bg-white/[0.05] border-white/10 hover:border-white/25'
                      }
                    `}
                  >
                    <button
                      type="button"
                      aria-label={`Sélectionner ${s.name}`}
                      aria-pressed={isActive}
                      disabled={isBusy}
                      onClick={() => {
                        onSelect(s.originalIndex);
                        onClose();
                      }}
                      className="absolute inset-0 z-20 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-emerald-300 cursor-pointer disabled:cursor-not-allowed"
                    />
                    {bgUrl && (
                      <div className="absolute inset-0 z-0 opacity-20 group-hover:opacity-25 transition-opacity pointer-events-none">
                        <img
                          src={bgUrl}
                          alt=""
                          className="w-full h-full object-cover select-none"
                          onError={(e) => {
                            if (e.currentTarget.src !== defaultBackground) {
                              e.currentTarget.src = defaultBackground;
                            }
                          }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-neutral-950 via-neutral-950/80 to-transparent" />
                      </div>
                    )}

                    <div className="relative z-10 p-5 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-12 h-12 rounded-xl overflow-hidden bg-neutral-800 border border-white/15 flex items-center justify-center flex-shrink-0">
                            {s.assetsData?.icon ? (
                              <img
                                src={s.assetsData.icon}
                                alt={s.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Box
                                className="w-6 h-6 text-white/40"
                                aria-hidden="true"
                              />
                            )}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h3
                                className={`font-bold text-sm tracking-tight truncate ${isActive ? 'text-emerald-300' : 'text-white'}`}
                              >
                                {s.name}
                              </h3>
                              {s.isDefault && (
                                <Star
                                  aria-hidden="true"
                                  className="w-3.5 h-3.5 fill-amber-400 text-amber-400 flex-shrink-0"
                                />
                              )}
                            </div>

                            {s.hostname ? (
                              <p className="text-[11px] font-mono text-white/45 truncate">
                                {s.hostname}
                              </p>
                            ) : (
                              <p className="text-[11px] text-white/45">
                                Session Launched
                              </p>
                            )}
                          </div>
                        </div>

                        {isActive && (
                          <span className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-500/30 text-[11px] font-semibold text-emerald-300">
                            <Check className="w-3 h-3" aria-hidden="true" />
                            Actuel
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-md bg-white/10 text-white/90 border border-white/5">
                          MC {s.minecraft}
                        </span>
                        {s.forge && (
                          <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/20">
                            Forge {s.forge}
                          </span>
                        )}
                        {s.neoforge && (
                          <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-md bg-orange-500/15 text-orange-300 border border-orange-500/20">
                            NeoForge {s.neoforge}
                          </span>
                        )}
                        {s.fabric && (
                          <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-300 border border-sky-500/20">
                            Fabric {s.fabric}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="relative z-30 pointer-events-none p-4 px-5 bg-black/45 border-t border-white/5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-white/45 text-[11px]">
                        {isActive ? 'Prêt' : 'Sélectionner'}
                      </span>
                      <div className="flex items-center gap-2">
                        {onOpenOptionalMods && (
                          <button
                            type="button"
                            title="Mods et fichiers optionnels"
                            aria-label={`Configurer ${s.name}`}
                            disabled={isBusy}
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenOptionalMods(s);
                            }}
                            className="pointer-events-auto relative z-30 p-1.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-white/65 hover:text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Settings
                              aria-hidden="true"
                              className="w-3.5 h-3.5"
                            />
                          </button>
                        )}
                        {localSessionNames.includes(s.name) && (
                          <button
                            type="button"
                            title="Supprimer les fichiers locaux"
                            aria-label={`Supprimer les fichiers locaux de ${s.name}`}
                            disabled={isBusy}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteError(null);
                              setDeleteMessage(null);
                              setSessionToDelete(s);
                            }}
                            className="pointer-events-auto relative z-30 p-1.5 rounded-xl bg-white/5 hover:bg-red-500/15 border border-white/10 hover:border-red-400/40 text-white/65 hover:text-red-300 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Trash2
                              aria-hidden="true"
                              className="w-3.5 h-3.5"
                            />
                          </button>
                        )}
                        <span
                          className={`px-3 py-1 rounded-xl text-xs font-semibold transition-colors ${
                            isActive
                              ? 'bg-emerald-400 text-neutral-950'
                              : 'bg-white/10 group-hover:bg-white text-white group-hover:text-neutral-950'
                          }`}
                        >
                          {isActive ? 'Sélectionné' : 'Rejoindre'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <ModalShell
        isOpen={isOpen && !!sessionToDelete}
        dialogRef={confirmationRef}
        titleId="delete-session-title"
        title="Supprimer les fichiers locaux ?"
        subtitle={sessionToDelete?.name}
        icon={<Trash2 className="w-5 h-5" aria-hidden="true" />}
        iconClassName="bg-red-500/10 border-red-500/20 text-red-400"
        role="alertdialog"
        zIndexClass="z-[60]"
        showCloseButton={!isDeleting}
        onBackdropClick={() => {
          if (!isDeleting) setSessionToDelete(null);
        }}
        onClose={() => {
          if (!isDeleting) setSessionToDelete(null);
        }}
      >
        <p className="text-xs leading-relaxed text-white/75">
          Tous les fichiers de « {sessionToDelete?.name} » (mondes, mods et
          réglages locaux) seront supprimés de cet ordinateur. La session
          restera téléchargeable au prochain lancement.
        </p>

        {deleteError && (
          <p role="alert" className="text-xs text-red-300">
            {deleteError}
          </p>
        )}

        <div className="flex justify-end gap-2.5 pt-1">
          <button
            type="button"
            data-initial-focus
            disabled={isDeleting}
            onClick={() => setSessionToDelete(null)}
            className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-white/75 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void confirmDelete()}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            {isDeleting ? (
              <LoaderCircle
                aria-hidden="true"
                className="w-3.5 h-3.5 motion-safe:animate-spin"
              />
            ) : (
              <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
            )}
            <span>{isDeleting ? 'Suppression…' : 'Supprimer'}</span>
          </button>
        </div>
      </ModalShell>
    </FullScreenOverlay>
  );
};

export default ServerSelectModal;
