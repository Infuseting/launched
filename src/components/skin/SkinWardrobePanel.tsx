import React from 'react';
import { AnimatePresence } from 'framer-motion';
import { FolderOpen, Image as ImageIcon, Plus, Search, X } from 'lucide-react';
import type { SkinEntry } from '../../services/skin';
import type { SkinVariantFilter } from '../../utils/skinStudio';
import SkinCard from './SkinCard';

interface SkinWardrobePanelProps {
  library: SkinEntry[];
  filteredLibrary: SkinEntry[];
  activeSkinId: string | null;
  inspectedSkinId: string | null;
  applyingId: string | null;
  isMutating: boolean;
  canMutateMojang: boolean;
  searchQuery: string;
  variantFilter: SkinVariantFilter;
  onSearchChange: (value: string) => void;
  onVariantFilterChange: (value: SkinVariantFilter) => void;
  onOpenUpload: () => void;
  onHoverSkin: (skin: SkinEntry | null) => void;
  onInspectSkin: (skin: SkinEntry) => void;
  onApplySkin: (skin: SkinEntry) => Promise<void>;
  onRequestDelete: (skin: SkinEntry) => void;
}

const FILTER_TABS: ReadonlyArray<{ id: SkinVariantFilter; label: string }> = [
  { id: 'all', label: 'Tous' },
  { id: 'classic', label: 'Classic' },
  { id: 'slim', label: 'Slim' },
];

export const SkinWardrobePanel: React.FC<SkinWardrobePanelProps> = ({
  library,
  filteredLibrary,
  activeSkinId,
  inspectedSkinId,
  applyingId,
  isMutating,
  canMutateMojang,
  searchQuery,
  variantFilter,
  onSearchChange,
  onVariantFilterChange,
  onOpenUpload,
  onHoverSkin,
  onInspectSkin,
  onApplySkin,
  onRequestDelete,
}) => {
  return (
    <section
      aria-label="Bibliothèque de skins"
      className="lg:col-span-7 flex flex-col gap-3.5 bg-white/[0.02] border border-white/10 rounded-2xl p-4 sm:p-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <FolderOpen className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          <h3 className="text-white font-semibold text-sm tracking-tight">
            Bibliothèque
          </h3>
          {library.length > 0 && (
            <span className="text-white/55 text-xs font-mono bg-white/5 px-2 py-0.5 rounded-md border border-white/10 tabular-nums">
              {library.length}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={!canMutateMojang || isMutating}
          onClick={onOpenUpload}
          title={
            canMutateMojang
              ? 'Importer un fichier PNG'
              : 'Connectez un compte Microsoft pour envoyer un skin vers Mojang'
          }
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-neutral-950 hover:bg-neutral-200 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Ajouter un skin</span>
        </button>
      </div>

      {/* Search & Variant Filters */}
      {library.length > 0 && (
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[180px]">
            <Search
              className="w-3.5 h-3.5 text-white/35 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Rechercher un skin..."
              aria-label="Rechercher un skin dans la bibliothèque"
              className="w-full bg-black/40 border border-white/10 focus:border-white/30 rounded-xl pl-8 pr-8 py-2 text-xs text-white placeholder-white/30 outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Effacer la recherche"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/40 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filtrer par modèle de bras"
            className="inline-flex items-center rounded-xl bg-black/40 border border-white/10 p-1"
          >
            {FILTER_TABS.map((tab) => {
              const selected = variantFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onVariantFilterChange(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'bg-white/15 text-white'
                      : 'text-white/50 hover:text-white/80'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Grid or Empty States */}
      {library.length === 0 ? (
        <div className="flex-1 min-h-[320px] flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-white/10 bg-black/20 p-8 gap-2.5">
          <ImageIcon className="w-8 h-8 text-white/25" aria-hidden="true" />
          <p className="text-sm font-semibold text-white/75">
            Aucun skin enregistré
          </p>
          <p className="text-xs text-white/45 max-w-xs">
            Ajoutez vos skins PNG pour les comparer en 3D et changer de tenue en
            un clic.
          </p>
          {canMutateMojang && (
            <button
              type="button"
              onClick={onOpenUpload}
              className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Importer un premier skin</span>
            </button>
          )}
        </div>
      ) : filteredLibrary.length === 0 ? (
        <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-white/10 bg-black/20 p-6 gap-2">
          <p className="text-xs font-semibold text-white/70">
            Aucun skin ne correspond à cette recherche
          </p>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onVariantFilterChange('all');
            }}
            className="text-xs text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
          >
            Réinitialiser les filtres
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[430px] overflow-y-auto custom-scrollbar pr-1">
          <AnimatePresence mode="popLayout">
            {filteredLibrary.map((skin) => (
              <SkinCard
                key={skin.id}
                skin={skin}
                isActive={activeSkinId === skin.id}
                isInspected={inspectedSkinId === skin.id}
                isApplying={applyingId === skin.id}
                isMutating={isMutating}
                canMutateMojang={canMutateMojang}
                onHover={onHoverSkin}
                onInspect={onInspectSkin}
                onApply={onApplySkin}
                onRequestDelete={onRequestDelete}
              />
            ))}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
};

export default SkinWardrobePanel;
