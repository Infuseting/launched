import React, { useEffect } from 'react';
import { KeyRound, Copy, Check, ShieldAlert } from 'lucide-react';
import { useModalFocus } from '../hooks/useModalFocus';
import { useCopyFeedback } from '../hooks/useCopyFeedback';
import type { MicrosoftAuthMode, MicrosoftAuthUiState } from '../types';
import ModalShell from './ModalShell';
import OAuthUrlActions from './OAuthUrlActions';

interface MicrosoftAuthModalProps {
  auth: MicrosoftAuthUiState;
  onSwitchMode: (mode: MicrosoftAuthMode) => void;
  onRetry: () => void;
  onClose: () => void;
}

export const MicrosoftAuthModal: React.FC<MicrosoftAuthModalProps> = ({
  auth,
  onSwitchMode,
  onRetry,
  onClose,
}) => {
  const dialogRef = useModalFocus(auth.isOpen, 40);
  const { copied: codeCopied, copy: copyCode } = useCopyFeedback(
    auth.deviceCode?.user_code ?? (auth.isOpen ? 'open' : null),
  );

  // Preserve keyboard focus inside the dialog when mode switching swaps subtrees.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!auth.isOpen || !dialog) return;
    if (!dialog.contains(document.activeElement)) {
      dialog.focus();
    }
  }, [auth.isOpen, auth.mode, dialogRef]);

  const showPkceBody = auth.isBusy || Boolean(auth.authUrl);
  const showDeviceBody = auth.isBusy || Boolean(auth.deviceCode);
  const nextMode: MicrosoftAuthMode =
    auth.mode === 'pkce' ? 'device_code' : 'pkce';

  return (
    <ModalShell
      isOpen={auth.isOpen}
      dialogRef={dialogRef}
      titleId="microsoft-login-title"
      title="Connexion Microsoft"
      subtitle={
        auth.mode === 'pkce'
          ? 'Authentification sécurisée OAuth2'
          : 'Connexion par code appareil'
      }
      icon={<KeyRound className="w-5 h-5" />}
      zIndexClass="z-[55]"
      onBackdropClick={onClose}
      onClose={onClose}
    >
      {auth.errorMessage && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-start gap-2.5"
        >
          <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-400" />
          <span>{auth.errorMessage}</span>
        </div>
      )}

      {auth.mode === 'pkce'
        ? showPkceBody && (
            <div className="space-y-3.5">
              <p className="text-xs text-white/65 leading-relaxed">
                Finalisez la connexion à votre compte Microsoft dans la page
                ouverte par votre navigateur, puis revenez sur Launched.
              </p>

              <OAuthUrlActions
                url={auth.authUrl}
                isBusy={auth.isBusy && !auth.errorMessage}
                primaryVariant="white"
                openLabel="Ouvrir la page de connexion"
                copyLabel="Copier le lien de connexion"
                copiedLabel="Lien copié"
                waitingLabel={
                  auth.isSwitchingMode
                    ? 'Basculement vers la connexion par code…'
                    : 'En attente de validation dans le navigateur…'
                }
              />
            </div>
          )
        : showDeviceBody && (
            <div className="space-y-3.5">
              <div>
                <span className="text-xs font-medium text-white/60 block mb-2">
                  Code d&apos;autorisation unique
                </span>

                <div className="flex items-center justify-between p-3 rounded-xl bg-black/40 border border-white/10">
                  <span className="font-mono text-xl font-bold tracking-widest text-white select-all px-2">
                    {auth.deviceCode?.user_code || '------'}
                  </span>
                  <button
                    type="button"
                    disabled={!auth.deviceCode?.user_code}
                    onClick={() => void copyCode(auth.deviceCode?.user_code)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      codeCopied
                        ? 'bg-white text-neutral-950'
                        : 'bg-white/10 hover:bg-white/20 text-white/90'
                    }`}
                  >
                    {codeCopied ? (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{codeCopied ? 'Copié' : 'Copier'}</span>
                  </button>
                </div>
              </div>

              <p className="text-xs text-white/60 leading-relaxed">
                Ouvrez la page officielle Microsoft pour valider la connexion
                avec ce code.
              </p>

              <OAuthUrlActions
                url={auth.deviceCode?.verification_uri ?? null}
                isBusy={auth.isBusy && !auth.errorMessage}
                primaryVariant="white"
                openLabel="Ouvrir la page de connexion"
                showCopyButton={false}
                waitingLabel="En attente de validation dans le navigateur…"
              />
            </div>
          )}

      <div className="pt-2 border-t border-white/5 flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={auth.isSwitchingMode}
          onClick={() => onSwitchMode(nextMode)}
          className="text-xs text-white/55 hover:text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {auth.mode === 'pkce'
            ? 'Utiliser un code à la place'
            : 'Retour à la connexion navigateur'}
        </button>

        <div className="flex items-center gap-2">
          {!auth.isBusy && auth.errorMessage && (
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              Réessayer
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs text-white/60 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            {auth.isBusy ? 'Annuler' : 'Fermer'}
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

export default MicrosoftAuthModal;
