import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';

interface FullScreenOverlayProps {
  isOpen: boolean;
  dialogRef: React.RefObject<HTMLDivElement | null>;
  titleId: string;
  backLabel?: string;
  backDisabled?: boolean;
  onBack: () => void;
  titleSlot: React.ReactNode;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Shared full-window overlay container below the custom TitleBar.
 */
export const FullScreenOverlay: React.FC<FullScreenOverlayProps> = ({
  isOpen,
  dialogRef,
  titleId,
  backLabel = 'Retour',
  backDisabled = false,
  onBack,
  titleSlot,
  rightSlot,
  children,
}) => (
  <AnimatePresence>
    {isOpen && (
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="fixed inset-x-0 bottom-0 top-8 z-50 bg-neutral-950/96 backdrop-blur-2xl flex flex-col text-white select-none overflow-hidden"
      >
        <header className="h-16 px-6 lg:px-8 border-b border-white/10 flex items-center justify-between gap-4 bg-black/40 flex-shrink-0">
          <div className="flex min-w-0 items-center gap-4">
            <button
              type="button"
              disabled={backDisabled}
              onClick={onBack}
              className="group flex shrink-0 items-center gap-2 whitespace-nowrap px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <ArrowLeft
                aria-hidden="true"
                className="w-4 h-4 transition-transform group-hover:-translate-x-0.5"
              />
              <span>{backLabel}</span>
            </button>

            <div className="h-4 w-px shrink-0 bg-white/10" aria-hidden="true" />

            <div className="flex min-w-0 items-center gap-2.5">{titleSlot}</div>
          </div>

          {rightSlot}
        </header>

        {children}
      </motion.div>
    )}
  </AnimatePresence>
);

export default FullScreenOverlay;
