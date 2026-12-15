import { LoaderCircle } from 'lucide-react';
import type { AppHandlers, LauncherStateModel } from '../types';
import DiscordIcon from './DiscordIcon';
import OAuthUrlActions from './OAuthUrlActions';
import SeasonalLogo from './SeasonalLogo';

export default function DiscordLoginScreen({
  state,
  handlers,
}: {
  state: LauncherStateModel;
  handlers: AppHandlers;
}) {
  const busy = state.discordChecking || state.discordBusy;

  return (
    <div className="flex h-full min-h-0 items-center justify-center overflow-hidden bg-neutral-950 px-6 py-4 text-white">
      <div className="w-full max-w-sm text-center">
        <SeasonalLogo className="mx-auto mb-6 size-16 [@media(max-height:480px)]:mb-4" />
        <h1 className="text-2xl font-bold tracking-tight">
          Bienvenue sur Launched
        </h1>
        <p className="mt-2 text-sm text-white/55">
          Connectez-vous avec Discord.
        </p>

        {(state.discordError || busy) && (
          <div
            className="mt-5"
            role={state.discordError ? 'alert' : 'status'}
            aria-live={state.discordError ? 'assertive' : 'polite'}
          >
            {state.discordError ? (
              <p
                title={state.discordError}
                className="line-clamp-3 break-words rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200"
              >
                {state.discordError}
              </p>
            ) : (
              <p className="flex items-center justify-center gap-2 text-sm text-indigo-200">
                <LoaderCircle
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 motion-safe:animate-spin"
                />
                {state.discordChecking
                  ? 'Vérification…'
                  : 'Connexion en cours…'}
              </p>
            )}
          </div>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={() => void handlers.handleDiscordLogin()}
          className="mt-6 flex min-h-12 w-full items-center justify-center gap-3 rounded-xl bg-indigo-500 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-indigo-400 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-300 disabled:cursor-wait disabled:opacity-60"
        >
          <DiscordIcon className="h-4 w-5" />
          Continuer avec Discord
        </button>

        <div className="mt-2 flex flex-col items-center justify-center gap-2">
          {state.discordBusy ? (
            <>
              <div className="w-full pt-1">
                <OAuthUrlActions
                  url={state.discordLoginUrl}
                  isBusy={false}
                  showOpenButton={false}
                  copyLabel="Copier le lien de connexion"
                  copiedLabel="Lien copié"
                  compact
                />
              </div>
              <button
                type="button"
                onClick={() => void handlers.handleDiscordCancel()}
                className="min-h-10 rounded-lg px-4 text-xs text-white/65 hover:text-white focus-visible:outline-2 focus-visible:outline-indigo-300 cursor-pointer"
              >
                Annuler
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void handlers.handleContinueWithoutDiscord()}
              className="min-h-10 rounded-lg px-4 text-xs text-white/65 hover:text-white focus-visible:outline-2 focus-visible:outline-indigo-300 cursor-pointer"
            >
              Continuer sans se connecter
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
