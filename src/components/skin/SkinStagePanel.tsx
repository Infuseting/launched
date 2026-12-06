import React from 'react';
import {
  Check,
  Crosshair,
  Eye,
  EyeOff,
  Feather,
  Footprints,
  Pause,
  RefreshCw,
  RotateCcw,
  Shield,
  User,
  Wind,
} from 'lucide-react';
import type { SkinEntry } from '../../services/skin';
import type {
  BackEquipmentMode,
  SkinPose,
  StageSkinResolution,
} from '../../utils/skinStudio';
import Skin3DViewer from './Skin3DViewer';

export interface StageSettings {
  pose: SkinPose;
  autoRotate: boolean;
  outerLayer: boolean;
  backEquipment: BackEquipmentMode;
}

interface SkinStagePanelProps {
  stageSkin: StageSkinResolution;
  skinUrl: string | null;
  capeB64: string | null;
  capeAlias: string | null;
  playerName: string | null;
  isInspectedActive: boolean;
  canMutateMojang: boolean;
  applyingId: string | null;
  isResetting: boolean;
  isMutating: boolean;
  stageSettings: StageSettings;
  resetCameraToken: number;
  onStageSettingsChange: (
    updater: (prev: StageSettings) => StageSettings,
  ) => void;
  onResetCamera: () => void;
  onClearInspection: () => void;
  onApplyInspected: (entry: SkinEntry) => Promise<void>;
  onRequestResetDefault: () => void;
}

const POSE_OPTIONS: ReadonlyArray<{
  id: SkinPose;
  label: string;
  icon: typeof Footprints;
}> = [
  { id: 'walk', label: 'Marche', icon: Footprints },
  { id: 'run', label: 'Course', icon: Wind },
  { id: 'idle', label: 'Idle', icon: User },
  { id: 'fly', label: 'Vol', icon: Feather },
  { id: 'static', label: 'Fixe', icon: Pause },
];

export const SkinStagePanel: React.FC<SkinStagePanelProps> = ({
  stageSkin,
  skinUrl,
  capeB64,
  capeAlias,
  playerName,
  isInspectedActive,
  canMutateMojang,
  applyingId,
  isResetting,
  isMutating,
  stageSettings,
  resetCameraToken,
  onStageSettingsChange,
  onResetCamera,
  onClearInspection,
  onApplyInspected,
  onRequestResetDefault,
}) => {
  const isPreviewingOther =
    stageSkin.source !== 'active' && stageSkin.entry !== null;
  const canApplyPreview =
    stageSkin.source === 'inspected' &&
    stageSkin.entry !== null &&
    !isInspectedActive;
  const hasCape = Boolean(capeB64);

  return (
    <section
      aria-label="Scène 3D du personnage"
      className="lg:col-span-5 flex flex-col gap-3"
    >
      {/* Showcase Stage */}
      <div className="relative rounded-2xl border border-white/10 bg-neutral-950/90 overflow-hidden flex flex-col">
        {/* Top Stage Status Header */}
        <div className="px-4 py-3 border-b border-white/[0.07] bg-black/40 flex items-center justify-between gap-2 z-10">
          <div className="min-w-0 flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isPreviewingOther ? 'bg-amber-400' : 'bg-emerald-400'
              }`}
              aria-hidden="true"
            />
            <span className="text-xs font-semibold text-white truncate">
              {isPreviewingOther && stageSkin.entry
                ? stageSkin.entry.name
                : playerName || 'Skin actuel'}
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/5 text-white/60 border border-white/10 shrink-0">
              {stageSkin.variant === 'slim' ? 'Slim' : 'Classic'}
            </span>
          </div>

          {stageSkin.source === 'inspected' ? (
            <button
              type="button"
              onClick={onClearInspection}
              className="text-[11px] font-medium text-white/65 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg px-2 py-1 transition-colors cursor-pointer shrink-0"
            >
              Skin actif
            </button>
          ) : (
            capeAlias &&
            hasCape &&
            stageSettings.backEquipment !== 'none' && (
              <span
                title={`Cape Mojang : ${capeAlias}`}
                className="inline-flex items-center gap-1 text-[10px] font-medium text-white/55 bg-white/5 px-2 py-0.5 rounded-md border border-white/10 truncate max-w-[120px]"
              >
                <Shield
                  className="w-3 h-3 text-emerald-400 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">{capeAlias}</span>
              </span>
            )
          )}
        </div>

        {/* 3D Canvas + Subtle Pedestal Floor */}
        <div className="relative h-[360px] w-full flex items-center justify-center bg-[radial-gradient(ellipse_at_bottom,rgba(52,211,153,0.08)_0%,rgba(9,9,11,0)_65%)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 w-36 h-7 rounded-full bg-emerald-400/10 blur-md border border-emerald-400/10"
          />
          <Skin3DViewer
            textureB64={stageSkin.textureB64}
            skinUrl={skinUrl}
            capeB64={capeB64}
            variant={stageSkin.variant}
            pose={stageSettings.pose}
            autoRotate={stageSettings.autoRotate}
            outerLayer={stageSettings.outerLayer}
            backEquipment={stageSettings.backEquipment}
            resetCameraToken={resetCameraToken}
          />
          <span className="pointer-events-none absolute bottom-2.5 right-3 text-[10px] text-white/30">
            Glisser · Molette
          </span>
        </div>

        {/* Studio Pose & Camera Controls */}
        <div className="p-3 border-t border-white/[0.07] bg-black/35 space-y-2.5">
          <div
            role="group"
            aria-label="Animation du personnage"
            className="grid grid-cols-5 gap-1 bg-white/[0.03] p-1 rounded-xl border border-white/[0.07]"
          >
            {POSE_OPTIONS.map((item) => {
              const Icon = item.icon;
              const active = stageSettings.pose === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onStageSettingsChange((prev) => ({
                      ...prev,
                      pose: item.id,
                    }))
                  }
                  className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[10px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                      : 'text-white/55 hover:text-white hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={stageSettings.autoRotate}
                onClick={() =>
                  onStageSettingsChange((prev) => ({
                    ...prev,
                    autoRotate: !prev.autoRotate,
                  }))
                }
                title="Rotation automatique"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                  stageSettings.autoRotate
                    ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                    : 'bg-white/5 border-white/10 text-white/60 hover:text-white hover:bg-white/10'
                }`}
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>Rotation</span>
              </button>

              <button
                type="button"
                aria-pressed={stageSettings.outerLayer}
                onClick={() =>
                  onStageSettingsChange((prev) => ({
                    ...prev,
                    outerLayer: !prev.outerLayer,
                  }))
                }
                title="Afficher ou masquer la 2e couche (chapeau, veste)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                  stageSettings.outerLayer
                    ? 'bg-white/10 border-white/20 text-white'
                    : 'bg-white/5 border-white/10 text-white/50 hover:text-white hover:bg-white/10'
                }`}
              >
                {stageSettings.outerLayer ? (
                  <Eye className="w-3 h-3" aria-hidden="true" />
                ) : (
                  <EyeOff className="w-3 h-3" aria-hidden="true" />
                )}
                <span>2e couche</span>
              </button>

              <button
                type="button"
                onClick={onResetCamera}
                title="Recentrer la caméra"
                aria-label="Recentrer la caméra"
                className="inline-flex items-center justify-center p-1.5 rounded-lg bg-white/5 border border-white/10 text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {hasCape && (
              <div
                role="group"
                aria-label="Équipement dorsal"
                className="inline-flex items-center rounded-lg bg-white/[0.04] border border-white/10 p-0.5"
              >
                {(
                  [
                    { id: 'cape', label: 'Cape' },
                    { id: 'elytra', label: 'Élytre' },
                    { id: 'none', label: 'Sans' },
                  ] as const
                ).map((mode) => {
                  const active = stageSettings.backEquipment === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onStageSettingsChange((prev) => ({
                          ...prev,
                          backEquipment: mode.id,
                        }))
                      }
                      className={`px-2 py-1 rounded-md text-[10px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'text-white/55 hover:text-white'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Stage Primary / Reset Actions */}
      <div className="flex items-center gap-2.5">
        {canApplyPreview && stageSkin.entry && (
          <button
            type="button"
            disabled={!canMutateMojang || isMutating}
            onClick={() => void onApplyInspected(stageSkin.entry!)}
            className="flex-1 py-2.5 px-4 rounded-xl bg-white text-neutral-950 font-semibold text-xs hover:bg-neutral-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer flex items-center justify-center gap-2"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {applyingId === stageSkin.entry.id
                ? 'Application...'
                : 'Appliquer ce skin'}
            </span>
          </button>
        )}

        <button
          type="button"
          disabled={!canMutateMojang || isMutating}
          onClick={onRequestResetDefault}
          title="Réinitialiser au skin Mojang par défaut"
          className={`${canApplyPreview ? 'px-3.5' : 'flex-1'} py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer flex items-center justify-center gap-2`}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isResetting ? 'Réinitialisation...' : 'Skin par défaut'}</span>
        </button>
      </div>
    </section>
  );
};

export default SkinStagePanel;
