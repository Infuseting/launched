import React, { useRef } from 'react';
import { Upload, Image as ImageIcon, Check } from 'lucide-react';
import SkinThumbnail from './SkinThumbnail';

interface SkinUploadFormProps {
  uploadB64: string | null;
  uploadName: string;
  uploadVariant: 'classic' | 'slim';
  isUploading: boolean;
  onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onNameChange: (name: string) => void;
  onVariantChange: (variant: 'classic' | 'slim') => void;
  onSubmit: () => Promise<void>;
}

export const SkinUploadForm: React.FC<SkinUploadFormProps> = ({
  uploadB64,
  uploadName,
  uploadVariant,
  isUploading,
  onFileSelect,
  onNameChange,
  onVariantChange,
  onSubmit,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="lg:col-span-7 bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-5">
      <div className="flex items-center gap-3 pb-3 border-b border-white/10">
        <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center text-emerald-400">
          <Upload className="w-4 h-4" aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-white font-semibold text-sm tracking-tight">
            Importer un skin
          </h3>
          <p className="text-[11px] text-white/45">
            Fichier PNG Minecraft officiel (64x64 ou 128x128)
          </p>
        </div>
      </div>

      {/* File Drop / Select Area */}
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="w-full h-28 rounded-xl border-2 border-dashed border-white/15 hover:border-emerald-500/40 bg-black/40 hover:bg-black/50 flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer group"
      >
        {uploadB64 ? (
          <div className="flex items-center gap-4">
            <SkinThumbnail textureB64={uploadB64} scale={3.5} />
            <div className="text-left">
              <span className="text-xs font-semibold text-emerald-300 block">
                Skin prêt
              </span>
              <span className="text-[11px] text-white/45">
                Cliquer pour changer d&apos;image
              </span>
            </div>
          </div>
        ) : (
          <>
            <ImageIcon
              className="w-6 h-6 text-white/35 group-hover:text-emerald-400/80 transition-colors"
              aria-hidden="true"
            />
            <span className="text-xs font-medium text-white/55 group-hover:text-white/80 transition-colors">
              Sélectionner un fichier PNG
            </span>
          </>
        )}
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".png,image/png"
        className="hidden"
        onChange={onFileSelect}
      />

      {/* Name input */}
      <div className="space-y-1.5">
        <label
          htmlFor="skin-library-name"
          className="text-white/60 text-xs font-medium block"
        >
          Nom dans la bibliothèque
        </label>
        <input
          id="skin-library-name"
          type="text"
          value={uploadName}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="ex: Mon skin"
          className="w-full bg-black/40 border border-white/10 focus:border-white/30 rounded-xl px-3.5 py-2.5 text-white text-xs outline-none transition-colors placeholder-white/25"
        />
      </div>

      {/* Arm Model Variant Selector */}
      <div className="space-y-1.5">
        <span
          id="skin-arm-model-label"
          className="text-white/60 text-xs font-medium block"
        >
          Modèle de bras
        </span>
        <div
          role="group"
          aria-labelledby="skin-arm-model-label"
          className="flex gap-2.5"
        >
          {(['classic', 'slim'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={uploadVariant === v}
              onClick={() => onVariantChange(v)}
              className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
                uploadVariant === v
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  : 'bg-white/5 border-white/10 text-white/60 hover:bg-white/10 hover:text-white'
              }`}
            >
              {v === 'classic' ? 'Steve (4px classique)' : 'Alex (3px fin)'}
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={() => void onSubmit()}
        disabled={!uploadB64 || isUploading}
        className="w-full py-2.5 px-4 rounded-xl bg-white text-neutral-950 font-semibold text-xs hover:bg-neutral-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors flex items-center justify-center gap-2 text-center"
      >
        {isUploading ? (
          <span>Enregistrement en cours...</span>
        ) : (
          <>
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Appliquer et sauvegarder</span>
          </>
        )}
      </button>
    </div>
  );
};

export default SkinUploadForm;
