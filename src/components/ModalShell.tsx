import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

interface ModalShellProps {
  isOpen: boolean;
  dialogRef: React.RefObject<HTMLDivElement | null>;
  titleId: string;
  descriptionId?: string;
  title: string;
  subtitle?: React.ReactNode;
  icon: React.ReactNode;
  iconClassName?: string;
  role?: 'dialog' | 'alertdialog';
  zIndexClass?: string;
  maxWidthClass?: string;
  showCloseButton?: boolean;
  closeDisabled?: boolean;
  onBackdropClick?: () => void;
  onClose?: () => void;
  children: React.ReactNode;
}

/**
 * Shared modal overlay, backdrop, spring container, and header shell.
 */
export const ModalShell: React.FC<ModalShellProps> = ({
  isOpen,
  dialogRef,
  titleId,
  descriptionId,
  title,
  subtitle,
  icon,
  iconClassName = 'bg-white/5 border-white/10 text-white/90',
  role = 'dialog',
  zIndexClass = 'z-50',
  maxWidthClass = 'max-w-md',
  showCloseButton = true,
  closeDisabled = false,
  onBackdropClick,
  onClose,
  children,
}) => (
  <AnimatePresence>
    {isOpen && (
      <div
        className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-6 select-none`}
      >
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={closeDisabled ? undefined : onBackdropClick}
          className="absolute inset-0 bg-black/80 backdrop-blur-md"
        />

        <motion.div
          ref={dialogRef}
          tabIndex={-1}
          role={role}
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          initial={{ opacity: 0, scale: 0.97, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 8, pointerEvents: 'none' }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className={`relative z-10 w-full ${maxWidthClass} bg-neutral-900 border border-white/10 rounded-2xl p-6 shadow-2xl text-white overflow-hidden space-y-5`}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl border flex items-center justify-center flex-shrink-0 ${iconClassName}`}
              >
                {icon}
              </div>
              <div className="min-w-0">
                <h3
                  id={titleId}
                  className="font-semibold text-sm tracking-tight text-white truncate"
                >
                  {title}
                </h3>
                {subtitle && (
                  <div className="text-white/50 text-xs mt-0.5 truncate">
                    {subtitle}
                  </div>
                )}
              </div>
            </div>
            {showCloseButton && onClose && (
              <button
                type="button"
                disabled={closeDisabled}
                aria-label="Fermer"
                title="Fermer"
                onClick={onClose}
                className="w-8 h-8 shrink-0 rounded-lg bg-white/5 hover:bg-white/10 text-white/50 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {children}
        </motion.div>
      </div>
    )}
  </AnimatePresence>
);

export default ModalShell;
