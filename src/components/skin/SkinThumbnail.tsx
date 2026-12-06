import React, { useEffect, useRef } from 'react';
import type { SkinVariant } from '../../utils/skinStudio';

interface AtlasPart {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

function buildSkinParts(
  variant: SkinVariant,
  isLegacy64x32: boolean,
  showOuterLayer: boolean,
): AtlasPart[] {
  const isSlim = variant === 'slim';
  const armW = isSlim && !isLegacy64x32 ? 3 : 4;
  const armRightDx = isSlim && !isLegacy64x32 ? 1 : 0;

  if (isLegacy64x32) {
    // 64x32 legacy skins use right arm/leg textures for both sides and only have a hat outer layer.
    const legacy: AtlasPart[] = [
      { sx: 8, sy: 8, sw: 8, sh: 8, dx: 4, dy: 0, dw: 8, dh: 8 },
      { sx: 20, sy: 20, sw: 8, sh: 12, dx: 4, dy: 8, dw: 8, dh: 12 },
      { sx: 44, sy: 20, sw: 4, sh: 12, dx: 0, dy: 8, dw: 4, dh: 12 },
      { sx: 44, sy: 20, sw: 4, sh: 12, dx: 12, dy: 8, dw: 4, dh: 12 },
      { sx: 4, sy: 20, sw: 4, sh: 12, dx: 4, dy: 20, dw: 4, dh: 12 },
      { sx: 4, sy: 20, sw: 4, sh: 12, dx: 8, dy: 20, dw: 4, dh: 12 },
    ];
    if (showOuterLayer) {
      legacy.push({ sx: 40, sy: 8, sw: 8, sh: 8, dx: 4, dy: 0, dw: 8, dh: 8 });
    }
    return legacy;
  }

  const baseParts: AtlasPart[] = [
    { sx: 8, sy: 8, sw: 8, sh: 8, dx: 4, dy: 0, dw: 8, dh: 8 },
    { sx: 20, sy: 20, sw: 8, sh: 12, dx: 4, dy: 8, dw: 8, dh: 12 },
    {
      sx: 44,
      sy: 20,
      sw: armW,
      sh: 12,
      dx: armRightDx,
      dy: 8,
      dw: armW,
      dh: 12,
    },
    { sx: 36, sy: 52, sw: armW, sh: 12, dx: 12, dy: 8, dw: armW, dh: 12 },
    { sx: 4, sy: 20, sw: 4, sh: 12, dx: 4, dy: 20, dw: 4, dh: 12 },
    { sx: 20, sy: 52, sw: 4, sh: 12, dx: 8, dy: 20, dw: 4, dh: 12 },
  ];

  if (!showOuterLayer) return baseParts;

  const outerParts: AtlasPart[] = [
    { sx: 40, sy: 8, sw: 8, sh: 8, dx: 4, dy: 0, dw: 8, dh: 8 },
    { sx: 20, sy: 36, sw: 8, sh: 12, dx: 4, dy: 8, dw: 8, dh: 12 },
    {
      sx: 44,
      sy: 36,
      sw: armW,
      sh: 12,
      dx: armRightDx,
      dy: 8,
      dw: armW,
      dh: 12,
    },
    { sx: 52, sy: 52, sw: armW, sh: 12, dx: 12, dy: 8, dw: armW, dh: 12 },
    { sx: 4, sy: 36, sw: 4, sh: 12, dx: 4, dy: 20, dw: 4, dh: 12 },
    { sx: 4, sy: 52, sw: 4, sh: 12, dx: 8, dy: 20, dw: 4, dh: 12 },
  ];

  return [...baseParts, ...outerParts];
}

function hasAnyTransparency(img: HTMLImageElement): boolean {
  const probe = document.createElement('canvas');
  probe.width = img.naturalWidth;
  probe.height = img.naturalHeight;
  const pCtx = probe.getContext('2d');
  if (!pCtx) return true;
  pCtx.drawImage(img, 0, 0);
  const { data } = pCtx.getImageData(0, 0, probe.width, probe.height);
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 255) return true;
  }
  return false;
}

interface SkinThumbnailProps {
  textureB64: string;
  variant?: SkinVariant;
  scale?: number;
  showOuterLayer?: boolean;
}

const SkinThumbnail: React.FC<SkinThumbnailProps> = ({
  textureB64,
  variant = 'classic',
  scale = 5,
  showOuterLayer = true,
}) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !textureB64) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const S = scale;
    canvas.width = 16 * S;
    canvas.height = 32 * S;
    ctx.imageSmoothingEnabled = false;

    const img = new Image();
    img.onload = () => {
      const atlasScale = img.naturalWidth / 64;
      const isLegacy64x32 = img.naturalHeight === img.naturalWidth / 2;
      const renderOuter = showOuterLayer && hasAnyTransparency(img);
      const parts = buildSkinParts(variant, isLegacy64x32, renderOuter);

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of parts) {
        ctx.drawImage(
          img,
          p.sx * atlasScale,
          p.sy * atlasScale,
          p.sw * atlasScale,
          p.sh * atlasScale,
          p.dx * S,
          p.dy * S,
          p.dw * S,
          p.dh * S,
        );
      }
    };
    img.src = `data:image/png;base64,${textureB64}`;
    return () => {
      img.onload = null;
    };
  }, [textureB64, variant, scale, showOuterLayer]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      width={16 * scale}
      height={32 * scale}
      style={{ imageRendering: 'pixelated' }}
    />
  );
};

export default SkinThumbnail;
