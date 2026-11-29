import { useModalFocus } from '../hooks/useModalFocus';
import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  SlidersHorizontal,
  X,
  Check,
  Search,
  Folder,
  Sun,
  Palette,
  Box,
  FileCode,
  HardDrive,
  CheckSquare,
  Square,
  Loader2,
  ArrowUpCircle,
  RefreshCw,
} from 'lucide-react';
import type { Session, OptionalFileItem } from '../types';
import { getSessionOptionalFiles } from '../services/sessions';

interface OptionalModsModalProps {
  isOpen: boolean;
  session: Session | null;
  prefetchedFiles?: OptionalFileItem[] | null;
  isFirstSync?: boolean;
  hasUpdates?: boolean;
  onClose: () => void;
  onSave: (
    sessionName: string,
    enabledFiles: string[],
    allOptionalFiles: string[],
  ) => Promise<void>;
}

function formatBytes(bytesStr: string): string {
  const bytes = parseInt(bytesStr, 10);
  if (isNaN(bytes) || bytes <= 0) return '0 Ko';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function getFolderIcon(folder: string) {
  const lower = folder.toLowerCase();
  if (lower.includes('shader')) return Sun;
  if (lower.includes('resource') || lower.includes('texture')) return Palette;
  if (lower.includes('mod')) return Box;
  if (lower.includes('config')) return FileCode;
  return Folder;
}

export const OptionalModsModal: React.FC<OptionalModsModalProps> = ({
  isOpen,
  session,
  prefetchedFiles = null,
  isFirstSync = false,
  hasUpdates = false,
  onClose,
  onSave,
}) => {
  const dialogRef = useModalFocus(isOpen && !!session, 60);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<OptionalFileItem[]>([]);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !session) return;

    const applyFiles = (data: OptionalFileItem[]) => {
      setFiles(data);
      setLoaded(true);
      setSelectedPaths(
        new Set(data.filter((f) => f.isEnabled).map((f) => f.destPath)),
      );
    };

    setError(null);
    setSearchQuery('');

    if (prefetchedFiles) {
      setLoading(false);
      applyFiles(prefetchedFiles);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setLoaded(false);
    setFiles([]);
    setSelectedPaths(new Set());

    getSessionOptionalFiles(session)
      .then((data) => {
        if (!isMounted) return;
        applyFiles(data);
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Failed to load optional files:', err);
        setError(
          typeof err === 'string'
            ? err
            : 'Impossible de récupérer la liste des fichiers optionnels.',
        );
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, session, prefetchedFiles]);

  const groupedFiles = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const filtered = files.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.folder.toLowerCase().includes(q) ||
        f.destPath.toLowerCase().includes(q),
    );

    const map: Record<string, OptionalFileItem[]> = Object.create(null);
    for (const f of filtered) {
      const folderKey = f.folder || 'Autres';
      if (!map[folderKey]) {
        map[folderKey] = [];
      }
      map[folderKey].push(f);
    }
    return map;
  }, [files, searchQuery]);

  const updateFiles = useMemo(() => {
    return files.filter((f) => f.hasUpdate);
  }, [files]);

  const toggleFile = (destPath: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(destPath)) {
        next.delete(destPath);
      } else {
        next.add(destPath);
      }
      return next;
    });
  };

  const toggleFolder = (folderName: string, enable: boolean) => {
    const folderFiles = groupedFiles[folderName] ?? [];
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      folderFiles.forEach((f) => {
        if (enable) {
          next.add(f.destPath);
        } else {
          next.delete(f.destPath);
        }
      });
      return next;
    });
  };

  const selectAll = (enable: boolean) => {
    if (enable) {
      setSelectedPaths(new Set(files.map((f) => f.destPath)));
    } else {
      setSelectedPaths(new Set());
    }
  };

  const handleUpdateAll = () => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      updateFiles.forEach((f) => next.add(f.destPath));
      return next;
    });
  };

  const handleConfirm = async () => {
    if (!session || saving || loading || !loaded) return;
    setSaving(true);
    setError(null);
    try {
      const allOptional = files.map((f) => f.destPath);
      await onSave(session.name, Array.from(selectedPaths), allOptional);
    } catch (err) {
      console.error('Failed to save optional files:', err);
      setError(
        typeof err === 'string'
          ? err
          : err instanceof Error
            ? err.message
            : 'Erreur lors de la sauvegarde des modifications.',
      );
    } finally {
      setSaving(false);
    }
  };

  const isUpdateMode = hasUpdates || updateFiles.length > 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 select-none"
        >
          <div
            onClick={saving ? undefined : onClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-md"
          />

          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="optional-files-title"
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="relative z-10 w-full max-w-3xl max-h-[85vh] bg-neutral-900 border border-white/10 rounded-2xl shadow-2xl text-white overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-black/30 flex-shrink-0">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center flex-shrink-0 ${
                    isUpdateMode
                      ? 'bg-amber-500/15 border-amber-500/25 text-amber-400'
                      : 'bg-emerald-500/15 border-emerald-500/25 text-emerald-400'
                  }`}
                >
                  {isUpdateMode ? (
                    <ArrowUpCircle className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <SlidersHorizontal className="w-5 h-5" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3
                      id="optional-files-title"
                      className="font-semibold text-sm tracking-tight text-white"
                    >
                      {isUpdateMode
                        ? 'Mises à jour des mods optionnels'
                        : 'Mods et fichiers optionnels'}
                    </h3>
                    {session && (
                      <span className="text-[11px] font-medium text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20 truncate">
                        {session.name}
                      </span>
                    )}
                  </div>
                  <p className="text-white/50 text-xs mt-0.5 truncate">
                    {isUpdateMode
                      ? 'Des mises à jour sont disponibles pour vos fichiers optionnels.'
                      : 'Choisissez les mods, shaders et packs de ressources à installer.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={saving ? undefined : onClose}
                disabled={saving}
                aria-label="Fermer"
                title="Fermer"
                className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-white/50 hover:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Toolbar */}
            <fieldset
              disabled={loading || saving || !loaded}
              className="px-6 py-3.5 border-b border-white/10 bg-white/[0.02] flex items-center justify-between gap-4 flex-shrink-0"
            >
              <div className="relative flex-1 max-w-sm">
                <Search
                  className="w-4 h-4 text-white/35 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  placeholder="Rechercher un fichier ou dossier..."
                  aria-label="Rechercher un fichier ou dossier"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-black/40 border border-white/10 focus:border-white/30 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-white/25 outline-none transition-colors"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => selectAll(true)}
                  className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/75 hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <CheckSquare
                    className="w-3.5 h-3.5 text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>Tout cocher</span>
                </button>
                <button
                  type="button"
                  onClick={() => selectAll(false)}
                  className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/75 hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Square
                    className="w-3.5 h-3.5 text-white/45"
                    aria-hidden="true"
                  />
                  <span>Tout décocher</span>
                </button>
              </div>
            </fieldset>

            {/* Updates Banner */}
            {updateFiles.length > 0 && (
              <div className="mx-6 mt-4 p-3.5 px-4 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-3 text-amber-200 flex-shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/20 flex items-center justify-center text-amber-400 flex-shrink-0">
                    <ArrowUpCircle className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-amber-200">
                      {updateFiles.length} mise
                      {updateFiles.length > 1 ? 's' : ''} à jour disponible
                      {updateFiles.length > 1 ? 's' : ''}
                    </p>
                    <p className="text-[11px] text-amber-200/75">
                      Versions plus récentes disponibles sur le serveur.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleUpdateAll}
                  disabled={saving || loading || !loaded}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer flex-shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tout mettre à jour</span>
                </button>
              </div>
            )}

            {/* Content Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
              {error && (
                <div className="p-3.5 px-4 rounded-xl bg-red-500/15 border border-red-500/25 text-red-300 text-xs flex items-center justify-between">
                  <span>{error}</span>
                  <button
                    type="button"
                    aria-label="Fermer l'erreur"
                    onClick={() => setError(null)}
                    className="text-red-400 hover:text-red-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {loading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-3 text-white/45">
                  <Loader2
                    className="w-7 h-7 animate-spin text-emerald-400"
                    aria-hidden="true"
                  />
                  <span className="text-xs">
                    Chargement des fichiers optionnels...
                  </span>
                </div>
              ) : Object.keys(groupedFiles).length === 0 ? (
                <div className="py-16 text-center text-white/45 space-y-1.5">
                  <Box
                    className="w-8 h-8 mx-auto opacity-35"
                    aria-hidden="true"
                  />
                  <p className="text-xs font-semibold text-white/70">
                    Aucun fichier optionnel
                  </p>
                  <p className="text-[11px] text-white/40">
                    {searchQuery
                      ? 'Aucun fichier ne correspond à la recherche.'
                      : 'Cette session ne propose pas de fichiers optionnels.'}
                  </p>
                </div>
              ) : (
                Object.entries(groupedFiles).map(
                  ([folderName, folderFiles]) => {
                    const Icon = getFolderIcon(folderName);
                    const allFolderSelected = folderFiles.every((f) =>
                      selectedPaths.has(f.destPath),
                    );
                    const someFolderSelected = folderFiles.some((f) =>
                      selectedPaths.has(f.destPath),
                    );
                    const selectedCount = folderFiles.filter((f) =>
                      selectedPaths.has(f.destPath),
                    ).length;

                    return (
                      <div
                        key={folderName}
                        className="rounded-2xl border border-white/10 bg-white/[0.025] overflow-hidden"
                      >
                        <div className="p-3.5 px-4 bg-white/[0.03] border-b border-white/10 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-emerald-400">
                              <Icon
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                            </div>
                            <div className="flex items-baseline gap-2">
                              <span className="font-semibold text-xs text-white">
                                {folderName}
                              </span>
                              <span className="text-[11px] text-white/45 font-mono">
                                {selectedCount}/{folderFiles.length}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              toggleFolder(folderName, !allFolderSelected)
                            }
                            disabled={saving}
                            className={`px-3 py-1 rounded-xl text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer border ${
                              allFolderSelected
                                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                : someFolderSelected
                                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                                  : 'bg-white/5 border-white/10 text-white/65 hover:text-white'
                            }`}
                          >
                            <Check
                              className={`w-3 h-3 ${allFolderSelected ? 'opacity-100' : 'opacity-40'}`}
                              aria-hidden="true"
                            />
                            <span>
                              {allFolderSelected
                                ? 'Tout activé'
                                : 'Activer le dossier'}
                            </span>
                          </button>
                        </div>

                        <div className="divide-y divide-white/5">
                          {folderFiles.map((file) => {
                            const isChecked = selectedPaths.has(file.destPath);

                            return (
                              <div
                                key={file.destPath}
                                role="checkbox"
                                tabIndex={saving ? -1 : 0}
                                aria-disabled={saving}
                                aria-label={file.name}
                                aria-checked={isChecked}
                                onKeyDown={(e) => {
                                  if (
                                    !saving &&
                                    (e.key === ' ' || e.key === 'Enter')
                                  ) {
                                    e.preventDefault();
                                    toggleFile(file.destPath);
                                  }
                                }}
                                onClick={
                                  saving
                                    ? undefined
                                    : () => toggleFile(file.destPath)
                                }
                                className={`p-3 px-4 flex items-center justify-between gap-4 transition-colors cursor-pointer outline-none focus-visible:bg-white/10 ${
                                  isChecked
                                    ? 'bg-emerald-500/[0.04] hover:bg-emerald-500/[0.07]'
                                    : 'hover:bg-white/[0.03]'
                                }`}
                              >
                                <div className="flex items-center gap-3.5 min-w-0">
                                  <div
                                    className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors flex-shrink-0 ${
                                      isChecked
                                        ? 'bg-emerald-500 border-emerald-400 text-neutral-950'
                                        : 'border-white/20 bg-black/40 text-transparent'
                                    }`}
                                  >
                                    <Check
                                      className="w-3.5 h-3.5 stroke-[3]"
                                      aria-hidden="true"
                                    />
                                  </div>

                                  <div className="min-w-0">
                                    <p
                                      className={`text-xs font-medium truncate ${isChecked ? 'text-white' : 'text-white/65'}`}
                                    >
                                      {file.name}
                                    </p>
                                    <p className="text-[11px] text-white/35 font-mono truncate">
                                      {file.destPath}
                                    </p>
                                    {file.oldVersionPath && (
                                      <p className="text-[11px] text-amber-400/90 font-mono truncate flex items-center gap-1 mt-0.5">
                                        <RefreshCw
                                          className="w-2.5 h-2.5"
                                          aria-hidden="true"
                                        />
                                        Remplace :{' '}
                                        {file.oldVersionPath.split('/').pop()}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2.5 flex-shrink-0">
                                  <span className="text-[11px] font-mono text-white/45">
                                    {formatBytes(file.size)}
                                  </span>

                                  {file.hasUpdate ? (
                                    <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-[11px] font-medium text-amber-300 flex items-center gap-1">
                                      <ArrowUpCircle
                                        className="w-3 h-3 text-amber-400"
                                        aria-hidden="true"
                                      />
                                      Mise à jour
                                    </span>
                                  ) : file.isDownloaded ? (
                                    isChecked ? (
                                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/25 text-[11px] font-medium text-emerald-300">
                                        Actif
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/25 text-[11px] font-medium text-amber-300">
                                        Désactivé
                                      </span>
                                    )
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/25 text-[11px] font-medium text-sky-300">
                                      À télécharger
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  },
                )
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-white/10 bg-black/40 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-2 text-xs text-white/45">
                <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {selectedPaths.size} sélectionné
                  {selectedPaths.size > 1 ? 's' : ''}
                </span>
                {updateFiles.length > 0 && (
                  <span className="ml-1 text-amber-300/85">
                    ({updateFiles.length} à mettre à jour)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/75 hover:text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={saving || loading || !loaded}
                  className={`px-5 py-2.5 rounded-xl text-neutral-950 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 ${
                    isUpdateMode
                      ? 'bg-amber-400 hover:bg-amber-300'
                      : 'bg-emerald-500 hover:bg-emerald-400'
                  }`}
                >
                  {saving && (
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    {isUpdateMode
                      ? isFirstSync
                        ? 'Mettre à jour et synchroniser'
                        : 'Enregistrer la sélection'
                      : isFirstSync
                        ? 'Valider et synchroniser'
                        : 'Enregistrer'}
                  </span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
