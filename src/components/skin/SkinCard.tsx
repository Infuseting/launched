import React from 'react';
import { motion } from 'framer-motion';
import { Check, Trash2 } from 'lucide-react';
import type { SkinEntry } from '../../services/skin';
import SkinThumbnail from './SkinThumbnail';

interface SkinCardProps {
  skin: SkinEntry;
  isApplying: boolean;
  onPreview: (skin: SkinEntry | null) => void;
  onApply: (skin: SkinEntry) => Promise<void>;
  onDelete: (skin: SkinEntry) => Promise<void>;
}

export const SkinCard: React.FC<SkinCardProps> = ({
  skin,
  isApplying,
  onPreview,
  onApply,
  onDelete,
}) => {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.14 }}
      onMouseEnter={() => onPreview(skin)}
      onMouseLeave={() => onPreview(null)}
      onFocus={() => onPreview(skin)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onPreview(null);
      }}
      className="group relative bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 hover:border-emerald-500/40 rounded-2xl p-3 flex flex-col items-center gap-2.5 transition-colors"
    >
      <div className="bg-black/40 rounded-xl p-2.5 flex items-center justify-center w-full min-h-[85px]">
        <SkinThumbnail textureB64={skin.textureB64} scale={3.2} />
      </div>

      <p
        className="text-white/90 text-xs font-semibold text-center truncate w-full px-1"
        title={skin.name}
      >
        {skin.name}
      </p>

      <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white/5 text-white/50 border border-white/5">
        {skin.variant === 'slim' ? 'Alex' : 'Steve'}
      </span>

      <div className="flex gap-1.5 w-full pt-0.5">
        <button
          type="button"
          onClick={() => void onApply(skin)}
          aria-label={`Activer le skin ${skin.name}`}
          disabled={isApplying}
          className="flex-1 py-1.5 rounded-xl bg-white/10 hover:bg-emerald-500/20 border border-white/10 text-white/85 hover:text-emerald-300 text-[11px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1"
        >
          <Check className="w-3 h-3" aria-hidden="true" />
          <span>{isApplying ? '...' : 'Activer'}</span>
        </button>
        <button
          type="button"
          onClick={() => void onDelete(skin)}
          aria-label={`Supprimer le skin ${skin.name}`}
          className="w-7 h-7 flex items-center justify-center rounded-xl bg-white/5 hover:bg-red-500/20 text-white/45 hover:text-red-300 border border-white/10 transition-colors cursor-pointer"
          title="Supprimer"
        >
          <Trash2 className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>
    </motion.div>
  );
};

export default SkinCard;
