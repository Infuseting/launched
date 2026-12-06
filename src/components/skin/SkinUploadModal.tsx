import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Image as ImageIcon, Upload } from 'lucide-react';
import ModalShell from '../ModalShell';
import { useCaptureEscape, useModalFocus } from '../../hooks/useModalFocus';
import type { SkinVariant } from '../../utils/skinStudio';
import { decodeSkinFile, type DecodedSkinAsset } from '../../utils/skinTexture';
import SkinThumbnail from './SkinThumbnail';

interface SkinUploadModalProps {
  isOpen: boolean;
  isUploading: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    b64: string;
    variant: SkinVariant;
    pixelHash: string;
  }) => Promise<void>;
}

export const SkinUploadModal: React.FC<SkinUploadModalProps> = ({
  isOpen,
  isUploading,
  onClose,
  onSubmit,
}) => {
  const dialogRef = useModalFocus(isOpen, 60);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const decodeSeqRef = useRef(0);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  const [asset, setAsset] = useState<DecodedSkinAsset | null>(null);
  const [name, setName] = useState('');
  const [variant, setVariant] = useState<SkinVariant>('classic');
  const [autoDetectedVariant, setAutoDetectedVariant] =
    useState<SkinVariant | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      decodeSeqRef.current += 1;
      setAsset(null);
      setName('');
      setVariant('classic');
      setAutoDetectedVariant(null);
      setIsDragging(false);
      setLocalError(null);
      dragDepthRef.current = 0;
    }
  }, [isOpen]);

  useCaptureEscape(isOpen, dialogRef, () => {
    if (!isUploading) {
      onClose();
    }
  });

  const processFile = useCallback(async (file: File) => {
    const seq = ++decodeSeqRef.current;
    setLocalError(null);
    try {
      const decoded = await decodeSkinFile(file);
      if (!isOpenRef.current || decodeSeqRef.current !== seq) return;
      setAsset(decoded);
      setVariant(decoded.variant);
      setAutoDetectedVariant(decoded.variant);
      const cleanName = file.name.replace(/\.png$/i, '').trim();
      if (cleanName) {
        setName((prev) => (prev.trim() ? prev : cleanName.slice(0, 64)));
      }
    } catch (err) {
      if (!isOpenRef.current || decodeSeqRef.current !== seq) return;
      setLocalError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  // Allow pasting a PNG directly from clipboard while modal is open and idle.
  useEffect(() => {
    if (!isOpen) return;
    const handlePaste = (event: ClipboardEvent) => {
      if (isUploading) return;
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type === 'image/png') {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            void processFile(file);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isOpen, isUploading, processFile]);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && !isUploading) void processFile(file);
    e.target.value = '';
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isUploading) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = isUploading ? 'none' : 'copy';
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (isUploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploading) return;
    if (!asset) {
      setLocalError('Sélectionnez ou déposez un fichier PNG Minecraft.');
      return;
    }
    setLocalError(null);
    try {
      await onSubmit({
        name: name.trim() || 'Mon skin',
        b64: asset.b64,
        variant,
        pixelHash: asset.pixelHash,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      dialogRef={dialogRef}
      titleId="skin-upload-modal-title"
      title="Ajouter un skin"
      subtitle="PNG 64×64 ou 128×128 — glisser-déposer ou Ctrl+V"
      icon={<Upload className="w-4 h-4" />}
      iconClassName="bg-emerald-500/15 border-emerald-400/25 text-emerald-400"
      zIndexClass="z-[60]"
      maxWidthClass="max-w-lg"
      closeDisabled={isUploading}
      onBackdropClick={() => {
        if (!isUploading) onClose();
      }}
      onClose={() => {
        if (!isUploading) onClose();
      }}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {localError && (
          <div
            role="alert"
            className="bg-red-500/15 border border-red-400/30 text-red-300 text-xs font-medium px-3.5 py-2.5 rounded-xl flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{localError}</span>
          </div>
        )}

        {/* Drag-and-drop zone */}
        <div
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <button
            type="button"
            data-initial-focus
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className={`w-full h-32 rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
              isDragging
                ? 'border-emerald-400 bg-emerald-500/10'
                : 'border-white/15 hover:border-emerald-500/40 bg-black/40 hover:bg-black/55'
            }`}
          >
            {asset ? (
              <div className="flex items-center gap-4 px-4">
                <SkinThumbnail
                  textureB64={asset.b64}
                  variant={variant}
                  scale={3.2}
                />
                <div className="text-left space-y-0.5">
                  <span className="text-xs font-semibold text-emerald-300 block">
                    Skin prêt ({asset.width}×{asset.height} px)
                  </span>
                  <span className="text-[11px] text-white/50 block">
                    Cliquer ou déposer un autre PNG pour remplacer
                  </span>
                </div>
              </div>
            ) : (
              <>
                <ImageIcon
                  className="w-6 h-6 text-white/35"
                  aria-hidden="true"
                />
                <span className="text-xs font-medium text-white/70">
                  {isDragging
                    ? 'Déposez le fichier PNG ici'
                    : 'Déposer un PNG ici ou cliquer pour parcourir'}
                </span>
              </>
            )}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".png,image/png"
            disabled={isUploading}
            className="hidden"
            onChange={handleFileInput}
          />
        </div>

        {/* Name */}
        <div className="space-y-1.5">
          <label
            htmlFor="skin-modal-name"
            className="text-white/70 text-xs font-medium block"
          >
            Nom dans la bibliothèque
          </label>
          <input
            id="skin-modal-name"
            type="text"
            maxLength={64}
            disabled={isUploading}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="ex: Tenue d'hiver"
            className="w-full bg-black/40 border border-white/10 focus:border-white/30 rounded-xl px-3.5 py-2.5 text-white text-xs outline-none transition-colors placeholder-white/25 disabled:opacity-60"
          />
        </div>

        {/* Arm Variant */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span
              id="skin-modal-variant-label"
              className="text-white/70 text-xs font-medium"
            >
              Modèle de bras
            </span>
            {autoDetectedVariant && (
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
                Auto-détecté :{' '}
                {autoDetectedVariant === 'slim'
                  ? 'Slim (Alex)'
                  : 'Classic (Steve)'}
              </span>
            )}
          </div>
          <div
            role="group"
            aria-labelledby="skin-modal-variant-label"
            className="grid grid-cols-2 gap-2.5"
          >
            {(['classic', 'slim'] as const).map((v) => (
              <button
                key={v}
                type="button"
                disabled={isUploading}
                aria-pressed={variant === v}
                onClick={() => setVariant(v)}
                className={`py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer border disabled:opacity-60 disabled:cursor-not-allowed ${
                  variant === v
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                    : 'bg-white/5 border-white/10 text-white/60 hover:bg-white/10 hover:text-white'
                }`}
              >
                {v === 'classic' ? 'Steve (4 px classique)' : 'Alex (3 px fin)'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={isUploading}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs font-medium text-white/75 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 disabled:opacity-40 transition-colors cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={!asset || isUploading}
            className="px-4 py-2.5 rounded-xl bg-white text-neutral-950 font-semibold text-xs hover:bg-neutral-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer inline-flex items-center gap-2"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isUploading
                ? 'Envoi vers Mojang...'
                : 'Appliquer et sauvegarder'}
            </span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

export default SkinUploadModal;
