import type { SkinEntry } from '../services/skin';

export type SkinPose = 'walk' | 'run' | 'idle' | 'fly' | 'static';
export type BackEquipmentMode = 'cape' | 'elytra' | 'none';
export type SkinVariantFilter = 'all' | 'classic' | 'slim';
export type SkinVariant = 'classic' | 'slim';

export interface StageSkinResolution {
  textureB64: string | null;
  variant: SkinVariant;
  source: 'hover' | 'inspected' | 'active';
  entry: SkinEntry | null;
}

export function validateSkinDimensions(
  width: number,
  height: number,
): { valid: boolean; reason?: string } {
  if ((width === 64 && height === 64) || (width === 128 && height === 128)) {
    return { valid: true };
  }
  return {
    valid: false,
    reason: `Dimensions invalides (${width}×${height} px). Mojang exige 64×64 ou 128×128.`,
  };
}

/**
 * Inspects the 2px-wide unused arm columns of a 64x64 / 128x128 skin RGBA buffer
 * to infer whether the skin targets the Slim (Alex, 3px arms) or Classic (Steve, 4px arms) model.
 */
export function detectSkinVariantFromPixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): SkinVariant {
  if (width < 64 || height < 64 || rgba.length < width * height * 4) {
    return 'classic';
  }

  const scale = width / 64;
  const regions: ReadonlyArray<readonly [number, number, number, number]> = [
    [50, 16, 2, 4],
    [54, 20, 2, 12],
    [42, 48, 2, 4],
    [46, 52, 2, 12],
  ];

  const allRegionsMatch = (
    predicate: (r: number, g: number, b: number, a: number) => boolean,
  ): boolean =>
    regions.every(([rx, ry, rw, rh]) => {
      const startX = Math.floor(rx * scale);
      const startY = Math.floor(ry * scale);
      const endX = Math.floor((rx + rw) * scale);
      const endY = Math.floor((ry + rh) * scale);

      for (let y = startY; y < endY; y++) {
        for (let x = startX; x < endX; x++) {
          const idx = (y * width + x) * 4;
          if (
            !predicate(rgba[idx], rgba[idx + 1], rgba[idx + 2], rgba[idx + 3])
          ) {
            return false;
          }
        }
      }
      return true;
    });

  if (allRegionsMatch((_r, _g, _b, a) => a === 0)) {
    return 'slim';
  }
  if (
    allRegionsMatch(
      (r, g, b, a) => r === 255 && g === 255 && b === 255 && a === 255,
    )
  ) {
    return 'slim';
  }
  if (
    allRegionsMatch((r, g, b, a) => r === 0 && g === 0 && b === 0 && a === 255)
  ) {
    return 'slim';
  }
  return 'classic';
}

/**
 * Computes a deterministic 64-bit FNV-1a hex signature over RGBA pixels
 * so identical skins match even if Mojang re-encodes PNG zlib/metadata chunks.
 */
export function computeRgbaSignature(rgba: Uint8ClampedArray): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;

  for (let i = 0; i < rgba.length; i++) {
    const byte = rgba[i];
    h1 ^= byte;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= byte + (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }

  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0')
  );
}

export function findActiveLibrarySkinId(
  library: readonly SkinEntry[],
  pixelHashes: Readonly<Record<string, string>>,
  activeHash: string | null,
  activeVariant: SkinVariant,
): string | null {
  if (!activeHash) return null;
  const match = library.find(
    (entry) =>
      entry.variant === activeVariant && pixelHashes[entry.id] === activeHash,
  );
  return match?.id ?? null;
}

export function filterSkinLibrary(
  library: readonly SkinEntry[],
  query: string,
  variantFilter: SkinVariantFilter,
): SkinEntry[] {
  const normalizedQuery = query.trim().toLowerCase();
  return library.filter((entry) => {
    if (variantFilter !== 'all' && entry.variant !== variantFilter) {
      return false;
    }
    if (
      normalizedQuery &&
      !entry.name.toLowerCase().includes(normalizedQuery)
    ) {
      return false;
    }
    return true;
  });
}

export function resolveStageSkin(params: {
  hovered: SkinEntry | null;
  inspected: SkinEntry | null;
  currentSkinB64: string | null;
  currentVariant: SkinVariant;
}): StageSkinResolution {
  const { hovered, inspected, currentSkinB64, currentVariant } = params;
  if (hovered) {
    return {
      textureB64: hovered.textureB64,
      variant: hovered.variant,
      source: hovered.id === inspected?.id ? 'inspected' : 'hover',
      entry: hovered,
    };
  }
  if (inspected) {
    return {
      textureB64: inspected.textureB64,
      variant: inspected.variant,
      source: 'inspected',
      entry: inspected,
    };
  }
  return {
    textureB64: currentSkinB64,
    variant: currentVariant,
    source: 'active',
    entry: null,
  };
}
