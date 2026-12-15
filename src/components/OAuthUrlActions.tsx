import React from 'react';
import { Check, Copy, ExternalLink, LoaderCircle } from 'lucide-react';
import { open } from '@tauri-apps/plugin-shell';
import { useCopyFeedback } from '../hooks/useCopyFeedback';

interface OAuthUrlActionsProps {
  url: string | null;
  isBusy: boolean;
  primaryVariant?: 'white' | 'indigo';
  openLabel?: string;
  copyLabel?: string;
  copiedLabel?: string;
  waitingLabel?: string;
  showOpenButton?: boolean;
  showCopyButton?: boolean;
  compact?: boolean;
}

export const OAuthUrlActions: React.FC<OAuthUrlActionsProps> = ({
  url,
  isBusy,
  primaryVariant = 'white',
  openLabel = 'Ouvrir la page de connexion',
  copyLabel = 'Copier le lien de connexion',
  copiedLabel = 'Lien copié',
  waitingLabel = 'En attente de validation dans le navigateur…',
  showOpenButton = true,
  showCopyButton = true,
  compact = false,
}) => {
  const { copied, copy } = useCopyFeedback(url);

  const handleOpenBrowser = async () => {
    if (!url) return;
    try {
      await open(url);
    } catch (error) {
      console.error('Failed to open browser:', error);
    }
  };

  const primaryClass =
    primaryVariant === 'indigo'
      ? 'bg-indigo-500 text-white hover:bg-indigo-400 focus-visible:outline-indigo-300'
      : 'bg-white text-neutral-950 hover:bg-neutral-200 focus-visible:outline-white';

  const disabledCursor = isBusy
    ? 'disabled:cursor-wait'
    : 'disabled:cursor-not-allowed';

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
      {isBusy && waitingLabel && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-2 text-xs text-white/65"
        >
          <LoaderCircle
            aria-hidden="true"
            className="h-3.5 w-3.5 shrink-0 motion-safe:animate-spin"
          />
          <span>{waitingLabel}</span>
        </div>
      )}

      {(showOpenButton || showCopyButton) && (
        <div className="flex flex-col gap-2">
          {showOpenButton && (
            <button
              type="button"
              disabled={!url}
              onClick={() => void handleOpenBrowser()}
              className={`w-full py-2.5 px-4 rounded-xl font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${disabledCursor} focus-visible:outline-2 focus-visible:outline-offset-2 ${primaryClass}`}
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{openLabel}</span>
            </button>
          )}

          {showCopyButton && (
            <button
              type="button"
              disabled={!url}
              onClick={() => void copy(url)}
              className={`w-full py-2.5 px-4 rounded-xl text-xs font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer border border-white/10 disabled:opacity-50 ${disabledCursor} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60 ${
                copied
                  ? 'bg-white text-neutral-950 border-white font-semibold'
                  : 'bg-white/5 hover:bg-white/10 text-white/85'
              }`}
            >
              {copied ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copied ? copiedLabel : copyLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default OAuthUrlActions;
