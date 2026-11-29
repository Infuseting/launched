import React from 'react';
import { AnimatePresence } from 'framer-motion';
import { FolderOpen, Image as ImageIcon } from 'lucide-react';
import type { SkinEntry } from '../../services/skin';
import SkinCard from './SkinCard';

interface SkinLibraryGridProps {
  library: SkinEntry[];
  applyingId: string | null;
  onPreview: (skin: SkinEntry | null) => void;
  onApply: (skin: SkinEntry) => Promise<void>;
  onDelete: (skin: SkinEntry) => Promise<void>;
}

export const SkinLibraryGrid: React.FC<SkinLibraryGridProps> = ({
  library,
  applyingId,
  onPreview,
  onApply,
  onDelete,
}) => {
  return (
    <div className="space-y-4 pt-4 border-t border-white/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <FolderOpen className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          <h3 className="text-white font-semibold text-sm tracking-tight">
            Bibliothèque de skins
          </h3>
          {library.length > 0 && (
            <span className="text-white/50 text-xs font-mono bg-white/5 px-2 py-0.5 rounded-md border border-white/10">
              {library.length}
            </span>
          )}
        </div>
        <span className="text-xs text-white/40">
          Survolez un skin pour l&apos;essayer en direct
        </span>
      </div>

      {library.length === 0 ? (
        <div className="text-center py-10 text-white/45 text-xs rounded-2xl border border-dashed border-white/10 p-6 space-y-1.5">
          <ImageIcon
            className="w-7 h-7 mx-auto opacity-35"
            aria-hidden="true"
          />
          <p className="font-semibold text-white/70">Aucun skin enregistré</p>
          <p className="text-[11px] text-white/40">
            Importez un PNG ci-dessus pour l&apos;ajouter à votre bibliothèque.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3.5">
          <AnimatePresence mode="popLayout">
            {library.map((skin) => (
              <SkinCard
                key={skin.id}
                skin={skin}
                isApplying={applyingId === skin.id}
                onPreview={onPreview}
                onApply={onApply}
                onDelete={onDelete}
              />
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};

export default SkinLibraryGrid;
