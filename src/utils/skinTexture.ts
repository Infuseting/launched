import {
  computeRgbaSignature,
  detectSkinVariantFromPixels,
  validateSkinDimensions,
  type SkinVariant,
} from './skinStudio';

export const MAX_SKIN_FILE_BYTES = 2 * 1024 * 1024;

export interface DecodedSkinAsset {
  b64: string;
  width: number;
  height: number;
  variant: SkinVariant;
  pixelHash: string;
}

function blobToBase64(blob: Blob, errorMessage: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.includes(',')) {
        resolve(reader.result.split(',')[1]);
      } else {
        reject(new Error(errorMessage));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error(errorMessage));
    reader.readAsDataURL(blob);
  });
}

export async function fetchTextureAsBase64(
  url: string,
  signal?: AbortSignal,
): Promise<string> {
  const secureUrl = url.replace(/^http:\/\//i, 'https://');
  const resp = await fetch(secureUrl, { signal });
  if (!resp.ok) {
    throw new Error(
      `Impossible de télécharger la texture (HTTP ${resp.status}).`,
    );
  }
  const blob = await resp.blob();
  return blobToBase64(blob, 'Format de texture PNG invalide.');
}

function readRgbaFromBase64(b64: string): Promise<{
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Impossible d’analyser les pixels du skin.'));
        return;
      }
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, width, height);
      resolve({ width, height, rgba: imageData.data });
    };
    img.onerror = () =>
      reject(new Error('Impossible de décoder le fichier PNG.'));
    img.src = `data:image/png;base64,${b64}`;
  });
}

export async function computeBase64PixelHash(b64: string): Promise<string> {
  const { rgba } = await readRgbaFromBase64(b64);
  return computeRgbaSignature(rgba);
}

export async function decodeSkinFile(file: File): Promise<DecodedSkinAsset> {
  const lowerName = file.name.toLowerCase();
  if (!lowerName.endsWith('.png') && file.type !== 'image/png') {
    throw new Error('Seuls les fichiers PNG sont acceptés.');
  }
  if (file.size === 0 || file.size > MAX_SKIN_FILE_BYTES) {
    throw new Error('Le fichier PNG doit faire moins de 2 Mo.');
  }

  const b64 = await blobToBase64(file, 'Impossible de lire le fichier PNG.');

  const { width, height, rgba } = await readRgbaFromBase64(b64);
  const check = validateSkinDimensions(width, height);
  if (!check.valid) {
    throw new Error(check.reason);
  }

  return {
    b64,
    width,
    height,
    variant: detectSkinVariantFromPixels(rgba, width, height),
    pixelHash: computeRgbaSignature(rgba),
  };
}
