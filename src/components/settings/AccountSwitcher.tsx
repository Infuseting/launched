import React from 'react';
import { Box, Check, Plus, Trash2 } from 'lucide-react';
import type { AuthResponse } from '../../types';
import MinecraftAvatar from '../MinecraftAvatar';

interface AccountSwitcherProps {
  accounts: AuthResponse[];
  activeUuid?: string | null;
  onSwap: (uuid: string) => Promise<void>;
  onRemove: (uuid: string) => Promise<void>;
  onAdd: () => Promise<void>;
}

export const AccountSwitcher: React.FC<AccountSwitcherProps> = ({
  accounts,
  activeUuid,
  onSwap,
  onRemove,
  onAdd,
}) => (
  <section
    aria-labelledby="minecraft-accounts-title"
    className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]"
  >
    <header className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
      <h3
        id="minecraft-accounts-title"
        className="flex items-center gap-2.5 text-sm font-semibold text-white"
      >
        <Box aria-hidden="true" className="h-4 w-4 text-emerald-400" />
        Minecraft
        <span className="ml-1 text-xs font-mono font-normal text-white/45">
          {accounts.length}
        </span>
      </h3>
      <button
        type="button"
        onClick={() => void onAdd()}
        aria-label="Ajouter un compte Minecraft avec Microsoft"
        className="flex min-h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-semibold text-white/85 transition-colors hover:border-emerald-400/30 hover:bg-emerald-500/15 hover:text-emerald-200 cursor-pointer"
      >
        <Plus aria-hidden="true" className="h-3.5 w-3.5" />
        Ajouter
      </button>
    </header>

    {accounts.length === 0 ? (
      <p className="px-5 py-7 text-sm text-white/55">
        Aucun compte Minecraft ajouté.
      </p>
    ) : (
      <ul className="divide-y divide-white/[0.06]">
        {accounts.map((account) => {
          const isActive = activeUuid === account.uuid;
          return (
            <li
              key={account.uuid}
              className={
                'flex items-center justify-between gap-3 px-4 py-4 sm:px-5 ' +
                (isActive ? 'bg-emerald-400/[0.035]' : '')
              }
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-neutral-800">
                  <MinecraftAvatar
                    uuid={account.uuid}
                    fallbackIcon={
                      <Box
                        aria-hidden="true"
                        className="h-5 w-5 text-white/35"
                      />
                    }
                  />
                </div>
                <div className="min-w-0">
                  <p
                    title={account.name}
                    className="truncate text-sm font-semibold text-white"
                  >
                    {account.name}
                  </p>
                  <p
                    className={
                      'mt-1 flex items-center gap-1 text-xs ' +
                      (isActive ? 'text-emerald-300' : 'text-white/50')
                    }
                  >
                    {isActive && (
                      <Check aria-hidden="true" className="h-3 w-3" />
                    )}
                    {isActive ? 'Actif' : 'Microsoft'}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {!isActive && (
                  <button
                    type="button"
                    onClick={() => void onSwap(account.uuid)}
                    aria-label={'Utiliser le compte ' + account.name}
                    className="min-h-9 rounded-xl px-3 text-xs font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    Utiliser
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void onRemove(account.uuid)}
                  title="Retirer ce compte"
                  aria-label={'Retirer le compte Minecraft ' + account.name}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-white/45 transition-colors hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    )}
  </section>
);

export default AccountSwitcher;
