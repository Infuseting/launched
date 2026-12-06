import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import * as skinService from '../../services/skin';
import type { MinecraftProfile, SkinEntry } from '../../services/skin';
import {
  filterSkinLibrary,
  findActiveLibrarySkinId,
  resolveStageSkin,
  type SkinVariant,
  type SkinVariantFilter,
} from '../../utils/skinStudio';
import {
  computeBase64PixelHash,
  fetchTextureAsBase64,
} from '../../utils/skinTexture';
import NoticeModal from '../NoticeModal';
import SkinStagePanel, { type StageSettings } from './SkinStagePanel';
import SkinWardrobePanel from './SkinWardrobePanel';
import SkinUploadModal from './SkinUploadModal';

export const SkinTab: React.FC = () => {
  const reducedMotion = useReducedMotion();
  const { authCache } = useAuth();
  const canMutateMojang = Boolean(authCache);

  const [profile, setProfile] = useState<MinecraftProfile | null>(null);
  const [library, setLibrary] = useState<SkinEntry[]>([]);
  const [pixelHashes, setPixelHashes] = useState<Record<string, string>>({});
  const [currentSkinB64, setCurrentSkinB64] = useState<string | null>(null);
  const [currentSkinHash, setCurrentSkinHash] = useState<string | null>(null);
  const [currentCapeB64, setCurrentCapeB64] = useState<string | null>(null);
  const [currentVariant, setCurrentVariant] = useState<SkinVariant>('classic');

  const [hoveredSkin, setHoveredSkin] = useState<SkinEntry | null>(null);
  const [inspectedSkinId, setInspectedSkinId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [variantFilter, setVariantFilter] = useState<SkinVariantFilter>('all');

  const [stageSettings, setStageSettings] = useState<StageSettings>(() => ({
    pose: reducedMotion ? 'static' : 'walk',
    autoRotate: false,
    outerLayer: true,
    backEquipment: 'cape',
  }));
  const [resetCameraToken, setResetCameraToken] = useState(0);

  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SkinEntry | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const syncSeqRef = useRef(0);
  const syncAbortRef = useRef<AbortController | null>(null);

  const isMutating =
    applyingId !== null || isResetting || isUploading || isDeleting;

  const notify = useCallback((type: 'ok' | 'err', msg: string) => {
    if (type === 'ok') {
      setError(null);
      setSuccess(msg);
    } else {
      setError(msg);
    }
  }, []);

  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => setSuccess(null), 3200);
    return () => window.clearTimeout(timer);
  }, [success]);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(null), 5000);
    return () => window.clearTimeout(timer);
  }, [error]);

  const syncProfileFromMojang = useCallback(
    async (externalSignal?: AbortSignal) => {
      const seq = ++syncSeqRef.current;
      syncAbortRef.current?.abort();
      const controller = new AbortController();
      syncAbortRef.current = controller;

      const onExternalAbort = () => controller.abort();
      externalSignal?.addEventListener('abort', onExternalAbort, {
        once: true,
      });

      if (!authCache) {
        setProfile(null);
        setCurrentSkinB64(null);
        setCurrentSkinHash(null);
        setCurrentCapeB64(null);
        setCurrentVariant('classic');
        externalSignal?.removeEventListener('abort', onExternalAbort);
        return;
      }

      try {
        const prof = await skinService.getMinecraftProfile();
        if (controller.signal.aborted || syncSeqRef.current !== seq) return;

        const nextVariant: SkinVariant =
          prof.skinVariant?.toLowerCase() === 'slim' ? 'slim' : 'classic';

        const [nextSkinB64, nextCapeB64] = await Promise.all([
          prof.skinUrl
            ? fetchTextureAsBase64(prof.skinUrl, controller.signal)
            : Promise.resolve(null),
          prof.capeUrl
            ? fetchTextureAsBase64(prof.capeUrl, controller.signal).catch(
                (err) => {
                  console.warn('Unable to fetch Mojang cape texture:', err);
                  return null;
                },
              )
            : Promise.resolve(null),
        ]);
        if (controller.signal.aborted || syncSeqRef.current !== seq) return;

        const nextSkinHash = nextSkinB64
          ? await computeBase64PixelHash(nextSkinB64)
          : null;
        if (controller.signal.aborted || syncSeqRef.current !== seq) return;

        // Commit profile and textures atomically so stale account data never lingers.
        setProfile(prof);
        setCurrentVariant(nextVariant);
        setCurrentSkinB64(nextSkinB64);
        setCurrentSkinHash(nextSkinHash);
        setCurrentCapeB64(nextCapeB64);
      } catch (e) {
        if (controller.signal.aborted || syncSeqRef.current !== seq) return;
        setProfile(null);
        setCurrentSkinB64(null);
        setCurrentSkinHash(null);
        setCurrentCapeB64(null);
        notify('err', e instanceof Error ? e.message : String(e));
      } finally {
        externalSignal?.removeEventListener('abort', onExternalAbort);
      }
    },
    [authCache, notify],
  );

  const loadData = useCallback(
    async (signal: AbortSignal) => {
      setIsLoading(true);
      try {
        const [lib] = await Promise.all([
          skinService.getSkinHistory(),
          syncProfileFromMojang(signal),
        ]);
        if (!signal.aborted) setLibrary(lib);
      } catch (e) {
        if (!signal.aborted) notify('err', String(e));
      } finally {
        if (!signal.aborted) setIsLoading(false);
      }
    },
    [notify, syncProfileFromMojang],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => {
      controller.abort();
      syncAbortRef.current?.abort();
    };
  }, [loadData]);

  // Compute pixel signatures for library items lazily to match Mojang-reencoded active skins.
  useEffect(() => {
    let cancelled = false;
    const missing = library.filter((entry) => !pixelHashes[entry.id]);
    if (missing.length === 0) return;

    void (async () => {
      const updates: Record<string, string> = {};
      for (const entry of missing) {
        if (cancelled) return;
        try {
          updates[entry.id] = await computeBase64PixelHash(entry.textureB64);
        } catch {
          // Ignore malformed legacy entry thumbnails without blocking the rest.
        }
      }
      if (!cancelled && Object.keys(updates).length > 0) {
        setPixelHashes((prev) => ({ ...prev, ...updates }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [library, pixelHashes]);

  const activeSkinId = useMemo(
    () =>
      findActiveLibrarySkinId(
        library,
        pixelHashes,
        currentSkinHash,
        currentVariant,
      ),
    [library, pixelHashes, currentSkinHash, currentVariant],
  );

  const inspectedSkin = useMemo(
    () => library.find((entry) => entry.id === inspectedSkinId) ?? null,
    [library, inspectedSkinId],
  );

  const stageSkin = useMemo(
    () =>
      resolveStageSkin({
        hovered: hoveredSkin,
        inspected: inspectedSkin,
        currentSkinB64,
        currentVariant,
      }),
    [hoveredSkin, inspectedSkin, currentSkinB64, currentVariant],
  );

  const filteredLibrary = useMemo(
    () => filterSkinLibrary(library, searchQuery, variantFilter),
    [library, searchQuery, variantFilter],
  );

  const handleUploadSubmit = async (payload: {
    name: string;
    b64: string;
    variant: SkinVariant;
    pixelHash: string;
  }) => {
    if (isMutating) return;
    setIsUploading(true);
    try {
      const entry = await skinService.uploadSkin(
        payload.name,
        payload.b64,
        payload.variant,
      );
      setLibrary((prev) => [entry, ...prev].slice(0, 50));
      setPixelHashes((prev) => ({ ...prev, [entry.id]: payload.pixelHash }));
      setCurrentSkinB64(payload.b64);
      setCurrentSkinHash(payload.pixelHash);
      setCurrentVariant(payload.variant);
      setInspectedSkinId(null);
      setHoveredSkin(null);
      setUploadModalOpen(false);
      notify('ok', `"${entry.name}" appliqué et enregistré.`);
      void syncProfileFromMojang();
    } finally {
      setIsUploading(false);
    }
  };

  const handleApplySkin = async (skin: SkinEntry) => {
    if (isMutating) return;
    setApplyingId(skin.id);
    try {
      await skinService.applySkinFromHistory(skin.id, skin);
      setCurrentSkinB64(skin.textureB64);
      setCurrentVariant(skin.variant);
      if (pixelHashes[skin.id]) {
        setCurrentSkinHash(pixelHashes[skin.id]);
      } else {
        const hash = await computeBase64PixelHash(skin.textureB64);
        setPixelHashes((prev) => ({ ...prev, [skin.id]: hash }));
        setCurrentSkinHash(hash);
      }
      setInspectedSkinId(null);
      notify('ok', `"${skin.name}" défini comme skin actif.`);
      void syncProfileFromMojang();
    } catch (e) {
      notify('err', e instanceof Error ? e.message : String(e));
    } finally {
      setApplyingId((prev) => (prev === skin.id ? null : prev));
    }
  };

  const handleConfirmDelete = async (confirmed: boolean) => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!confirmed || !target || isDeleting) return;
    setIsDeleting(true);
    try {
      await skinService.deleteSkinFromHistory(target.id);
      setLibrary((prev) => prev.filter((s) => s.id !== target.id));
      if (inspectedSkinId === target.id) setInspectedSkinId(null);
      if (hoveredSkin?.id === target.id) setHoveredSkin(null);
      notify('ok', `"${target.name}" retiré de la bibliothèque.`);
    } catch (e) {
      notify('err', e instanceof Error ? e.message : String(e));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmReset = async (confirmed: boolean) => {
    setConfirmResetOpen(false);
    if (!confirmed || isResetting) return;
    setIsResetting(true);
    try {
      await skinService.resetSkin();
      setCurrentSkinB64(null);
      setCurrentSkinHash(null);
      setInspectedSkinId(null);
      notify('ok', 'Skin réinitialisé au modèle par défaut.');
      await syncProfileFromMojang();
    } catch (e) {
      notify('err', e instanceof Error ? e.message : String(e));
    } finally {
      setIsResetting(false);
    }
  };

  if (isLoading) {
    return (
      <div
        role="status"
        className="flex flex-col items-center justify-center py-20 gap-3"
      >
        <div
          aria-hidden="true"
          className="w-8 h-8 border-2 border-emerald-400/20 border-t-emerald-400 rounded-full motion-safe:animate-spin"
        />
        <p className="text-white/45 text-xs font-medium">
          Chargement du Vestiaire 3D...
        </p>
      </div>
    );
  }

  const fallbackSkinUrl =
    profile?.skinUrl ||
    (authCache?.uuid ? `https://mc-heads.net/skin/${authCache.uuid}` : null);

  return (
    <div className="space-y-4">
      {!canMutateMojang && (
        <div className="bg-white/[0.04] border border-white/10 text-white/75 text-xs px-4 py-3 rounded-2xl flex items-center gap-2.5">
          <Info className="w-4 h-4 text-white/60 shrink-0" aria-hidden="true" />
          <span>
            Aucun compte Microsoft actif. Vous pouvez inspecter votre
            bibliothèque locale en 3D ; connectez un compte dans{' '}
            <strong className="text-white font-semibold">Comptes</strong> pour
            synchroniser votre skin Mojang.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <SkinStagePanel
          stageSkin={stageSkin}
          skinUrl={fallbackSkinUrl}
          capeB64={currentCapeB64}
          capeAlias={profile?.capeAlias ?? null}
          playerName={profile?.name ?? authCache?.name ?? null}
          isInspectedActive={
            inspectedSkin !== null && activeSkinId === inspectedSkin.id
          }
          canMutateMojang={canMutateMojang}
          applyingId={applyingId}
          isResetting={isResetting}
          isMutating={isMutating}
          stageSettings={stageSettings}
          resetCameraToken={resetCameraToken}
          onStageSettingsChange={setStageSettings}
          onResetCamera={() => setResetCameraToken((n) => n + 1)}
          onClearInspection={() => setInspectedSkinId(null)}
          onApplyInspected={handleApplySkin}
          onRequestResetDefault={() => setConfirmResetOpen(true)}
        />

        <SkinWardrobePanel
          library={library}
          filteredLibrary={filteredLibrary}
          activeSkinId={activeSkinId}
          inspectedSkinId={inspectedSkinId}
          applyingId={applyingId}
          isMutating={isMutating}
          canMutateMojang={canMutateMojang}
          searchQuery={searchQuery}
          variantFilter={variantFilter}
          onSearchChange={setSearchQuery}
          onVariantFilterChange={setVariantFilter}
          onOpenUpload={() => setUploadModalOpen(true)}
          onHoverSkin={setHoveredSkin}
          onInspectSkin={(skin) =>
            setInspectedSkinId((prev) => (prev === skin.id ? null : skin.id))
          }
          onApplySkin={handleApplySkin}
          onRequestDelete={setDeleteTarget}
        />
      </div>

      {/* Non-intrusive floating status toast */}
      <div className="fixed bottom-6 right-8 z-[65] pointer-events-none flex flex-col gap-2 max-w-sm">
        <AnimatePresence>
          {success && (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="pointer-events-auto bg-neutral-900/95 border border-emerald-400/35 text-emerald-300 text-xs font-semibold px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-2xl backdrop-blur-xl"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{success}</span>
            </motion.div>
          )}
          {error && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="pointer-events-auto bg-neutral-900/95 border border-red-400/35 text-red-300 text-xs font-semibold px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-2xl backdrop-blur-xl"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{error}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <SkinUploadModal
        isOpen={uploadModalOpen}
        isUploading={isUploading}
        onClose={() => setUploadModalOpen(false)}
        onSubmit={handleUploadSubmit}
      />

      <NoticeModal
        dialog={
          deleteTarget
            ? {
                title: 'Supprimer ce skin',
                message: `Retirer "${deleteTarget.name}" de votre bibliothèque locale ?`,
                variant: 'warning',
                confirmLabel: 'Supprimer',
                cancelLabel: 'Annuler',
              }
            : confirmResetOpen
              ? {
                  title: 'Réinitialiser le skin',
                  message: 'Réinitialiser au skin Mojang par défaut ?',
                  variant: 'warning',
                  confirmLabel: 'Réinitialiser',
                  cancelLabel: 'Annuler',
                }
              : null
        }
        onResolve={(confirmed) => {
          if (deleteTarget) {
            void handleConfirmDelete(confirmed);
          } else if (confirmResetOpen) {
            void handleConfirmReset(confirmed);
          }
        }}
      />
    </div>
  );
};

export default SkinTab;
