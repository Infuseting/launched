import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { useModalFocus } from '../hooks/useModalFocus';
import DiscordIcon from './DiscordIcon';
import ModalShell from './ModalShell';
import OAuthUrlActions from './OAuthUrlActions';

interface DiscordLoginModalProps {
  isOpen: boolean;
  isBusy: boolean;
  authUrl: string | null;
  errorMessage: string | null;
  onClose: () => void;
}

export const DiscordLoginModal: React.FC<DiscordLoginModalProps> = ({
  isOpen,
  isBusy,
  authUrl,
  errorMessage,
  onClose,
}) => {
  const dialogRef = useModalFocus(isOpen, 35);

  return (
    <ModalShell
      isOpen={isOpen}
      dialogRef={dialogRef}
      titleId="discord-login-modal-title"
      title="Connexion Discord"
      subtitle="Authentification via navigateur"
      icon={<DiscordIcon className="w-5 h-4 text-indigo-300" />}
      iconClassName="bg-indigo-500/15 border-indigo-400/25 text-indigo-300"
      zIndexClass="z-[55]"
      onBackdropClick={onClose}
      onClose={onClose}
    >
      {errorMessage && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-start gap-2.5"
        >
          <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-400" />
          <span>{errorMessage}</span>
        </div>
      )}

      {isBusy && (
        <div className="space-y-3.5">
          <p className="text-xs text-white/65 leading-relaxed">
            Finalisez la connexion Discord dans votre navigateur, ou copiez le
            lien pour l&apos;ouvrir dans un autre navigateur.
          </p>

          <OAuthUrlActions
            url={authUrl}
            isBusy={isBusy}
            primaryVariant="indigo"
            openLabel="Ouvrir la page Discord"
            copyLabel="Copier le lien de connexion"
            copiedLabel="Lien copié"
            waitingLabel="Connexion en cours…"
          />
        </div>
      )}

      <div className="pt-2 border-t border-white/5 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-2 rounded-xl text-xs font-medium text-white/70 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer"
        >
          {isBusy ? 'Annuler' : 'Fermer'}
        </button>
      </div>
    </ModalShell>
  );
};

export default DiscordLoginModal;
