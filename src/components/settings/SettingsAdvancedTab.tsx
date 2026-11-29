import React from 'react';
import { Terminal, Command } from 'lucide-react';

interface SettingsAdvancedTabProps {
  localJvmArgs: string;
  localWrapperCommand: string;
  onJvmArgsChange: (val: string) => void;
  onWrapperCommandChange: (val: string) => void;
}

export const SettingsAdvancedTab: React.FC<SettingsAdvancedTabProps> = ({
  localJvmArgs,
  localWrapperCommand,
  onJvmArgsChange,
  onWrapperCommandChange,
}) => {
  return (
    <div className="space-y-5">
      {/* JVM Arguments Panel */}
      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-white/10">
          <div className="w-8 h-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-white/70">
            <Terminal className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h3
              id="jvm-args-label"
              className="text-white font-semibold text-sm tracking-tight"
            >
              Arguments JVM
            </h3>
            <p className="text-[11px] text-white/45">
              Paramètres transmis à la machine virtuelle Java
            </p>
          </div>
        </div>

        <textarea
          aria-labelledby="jvm-args-label"
          rows={4}
          value={localJvmArgs}
          onChange={(e) => onJvmArgsChange(e.target.value)}
          placeholder="-XX:+UseG1GC -XX:+ParallelRefProcEnabled"
          className="w-full bg-black/40 border border-white/10 focus:border-white/30 rounded-xl p-3.5 text-white font-mono text-xs outline-none transition-colors placeholder-white/25 resize-none"
        />
      </div>

      {/* Wrapper Command Panel */}
      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-white/10">
          <div className="w-8 h-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-white/70">
            <Command className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h3
              id="wrapper-command-label"
              className="text-white font-semibold text-sm tracking-tight"
            >
              Commande wrapper
            </h3>
            <p className="text-[11px] text-white/45">
              Préfixe exécuté avant Java (ex : gamemoderun)
            </p>
          </div>
        </div>

        <input
          aria-labelledby="wrapper-command-label"
          type="text"
          value={localWrapperCommand}
          onChange={(e) => onWrapperCommandChange(e.target.value)}
          placeholder="gamemoderun"
          className="w-full bg-black/40 border border-white/10 focus:border-white/30 rounded-xl px-3.5 py-2.5 text-white font-mono text-xs outline-none transition-colors placeholder-white/25"
        />
      </div>
    </div>
  );
};

export default SettingsAdvancedTab;
