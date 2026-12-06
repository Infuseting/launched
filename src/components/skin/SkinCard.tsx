import React from 'react';
import { motion } from 'framer-motion';
import { Check, Trash2 } from 'lucide-react';
import type { SkinEntry } from '../../services/skin';
import SkinThumbnail from './SkinThumbnail';

interface SkinCardProps {
  skin: SkinEntry;
  isActive: boolean;
  isInspected: boolean;
  isApplying: boolean;
  isMutating: boolean;
  canMutateMojang: boolean;
  onHover: (skin: SkinEntry | null) => void;
  onInspect: (skin: SkinEntry) => void;
  onApply: (skin: SkinEntry) => Promise<void>;
  onRequestDelete: (skin: SkinEntry) => void;
}

export const SkinCard: React.FC<SkinCardProps> = ({
  skin,
  isActive,
  isInspected,
  isApplying,
  isMutating,
  canMutateMojang,
  onHover,
  onInspect,
  onApply,
  onRequestDelete,
}) => {
  const cardTone = isActive
    ? 'bg-emerald-500/[0.06] border-emerald-500/45'
    : isInspected
      ? 'bg-white/[0.08] border-white/35'
      : 'bg-white/[0.03] hover:bg-white/[0.05] border-white/10 hover:border-white/25';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.14 }}
      onMouseEnter={() => onHover(skin)}
      onMouseLeave={() => onHover(null)}
      className={`group relative border rounded-2xl p-2.5 flex flex-col gap-2 transition-colors ${cardTone}`}
    >
      {/* Status corner pill */}
      {isActive ? (
        <span className="absolute top-2 right-2 z-10 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 text-[10px] font-semibold">
          <span
            className="w-1.5 h-1.5 rounded-full bg-emerald-400"
            aria-hidden="true"
          />
          Actif
        </span>
      ) : (
        isInspected && (
          <span className="absolute top-2 right-2 z-10 px-1.5 py-0.5 rounded-md bg-white/15 border border-white/25 text-white text-[10px] font-medium">
            Aperçu
          </span>
        )
      )}

      {/* Clickable inspection trigger */}
      <button
        type="button"
        aria-pressed={isInspected}
        onClick={() => onInspect(skin)}
        onFocus={() => onHover(skin)}
        onBlur={() => onHover(null)}
        aria-label={`Inspecter ${skin.name} en 3D`}
        className="w-full flex flex-col items-center gap-2 text-left cursor-pointer rounded-xl focus-visible:outline-emerald-400"
      >
        <div className="bg-black/45 rounded-xl p-2.5 flex items-center justify-center w-full h-[96px]">
          <SkinThumbnail
            textureB64={skin.textureB64}
            variant={skin.variant}
            scale={2.5}
          />
        </div>

        <div className="w-full px-0.5 flex items-center justify-between gap-1.5">
          <p
            className="text-white/90 text-xs font-semibold truncate flex-1"
            title={skin.name}
          >
            {skin.name}
          </p>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/5 text-white/50 border border-white/10 shrink-0">
            {skin.variant === 'slim' ? 'Slim' : 'Classic'}
          </span>
        </div>
      </button>

      {/* Card actions */}
      <div className="flex items-center gap-1.5 pt-0.5">
        {isActive ? (
          <div className="flex-1 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-400/20 text-emerald-300 text-[11px] font-medium flex items-center justify-center gap-1">
            <Check className="w-3 h-3" aria-hidden="true" />
            <span>Équipé</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void onApply(skin)}
            aria-label={`Appliquer le skin ${skin.name}`}
            disabled={!canMutateMojang || isMutating}
            className="flex-1 py-1.5 rounded-xl bg-white/10 hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-400/30 text-white/85 hover:text-emerald-300 text-[11px] font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer flex items-center justify-center gap-1"
          >
            <Check className="w-3 h-3" aria-hidden="true" />
            <span>{isApplying ? 'Envoi...' : 'Activer'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onRequestDelete(skin)}
          aria-label={`Supprimer le skin ${skin.name}`}
          title="Supprimer de la bibliothèque"
          className="w-7 h-7 shrink-0 flex items-center justify-center rounded-xl bg-white/5 hover:bg-red-500/20 text-white/45 hover:text-red-300 border border-white/10 transition-colors cursor-pointer"
        >
          <Trash2 className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>
    </motion.div>
  );
};

export default SkinCard;
