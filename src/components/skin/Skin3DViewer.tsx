import React, { useEffect, useRef, useState } from 'react';
import * as skinview3d from 'skinview3d';
import type {
  BackEquipmentMode,
  SkinPose,
  SkinVariant,
} from '../../utils/skinStudio';
import SkinThumbnail from './SkinThumbnail';

interface Skin3DViewerProps {
  textureB64?: string | null;
  skinUrl?: string | null;
  capeB64?: string | null;
  variant?: SkinVariant;
  pose?: SkinPose;
  autoRotate?: boolean;
  outerLayer?: boolean;
  backEquipment?: BackEquipmentMode;
  resetCameraToken?: number;
}

const DEFAULT_STEVE_SKIN =
  'https://textures.minecraft.net/texture/1a429d89cc0c3260840b2a7585a9ef2249e0c5d35a51cf163351d7ea94e7';
const DEFAULT_ALEX_SKIN =
  'https://textures.minecraft.net/texture/3e67ae8a89151522f281e05be3ff5e79603cf3d7a858ff8f5c3577dcf95f5043';

function createAnimationForPose(
  pose: SkinPose,
): skinview3d.PlayerAnimation | null {
  switch (pose) {
    case 'walk': {
      const anim = new skinview3d.WalkingAnimation();
      anim.speed = 0.6;
      return anim;
    }
    case 'run': {
      const anim = new skinview3d.RunningAnimation();
      anim.speed = 0.75;
      return anim;
    }
    case 'idle':
      return new skinview3d.IdleAnimation();
    case 'fly':
      return new skinview3d.FlyingAnimation();
    case 'static':
    default:
      return null;
  }
}

export const Skin3DViewer: React.FC<Skin3DViewerProps> = ({
  textureB64,
  skinUrl,
  capeB64,
  variant = 'classic',
  pose = 'walk',
  autoRotate = false,
  outerLayer = true,
  backEquipment = 'cape',
  resetCameraToken = 0,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewerRef = useRef<skinview3d.SkinViewer | null>(null);
  const outerLayerRef = useRef(outerLayer);
  outerLayerRef.current = outerLayer;
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const initialW = Math.max(240, Math.floor(container.clientWidth || 300));
    const initialH = Math.max(300, Math.floor(container.clientHeight || 360));

    // Do NOT pass background string (causes Three.js to fallback to solid white)
    let viewer: skinview3d.SkinViewer;
    try {
      viewer = new skinview3d.SkinViewer({
        canvas,
        width: initialW,
        height: initialH,
        zoom: 0.9,
        fov: 46,
      });
    } catch {
      setContextLost(true);
      return;
    }

    viewer.controls.enableZoom = true;
    viewer.controls.enableRotate = true;
    viewer.controls.enablePan = false;
    viewer.controls.minDistance = 12;
    viewer.controls.maxDistance = 60;
    viewer.autoRotateSpeed = 0.65;
    viewer.camera.position.set(0, 2, 36);
    viewerRef.current = viewer;

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };

    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    let rafId = 0;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || !viewerRef.current) return;
      const w = Math.max(200, Math.floor(rect.width));
      const h = Math.max(260, Math.floor(rect.height));
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (viewerRef.current && !viewerRef.current.disposed) {
          viewerRef.current.setSize(w, h);
        }
      });
    });
    observer.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      viewer.dispose();
      viewerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.disposed) return;
    viewer.animation = createAnimationForPose(pose);
  }, [pose]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.disposed) return;
    viewer.autoRotate = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.disposed) return;
    viewer.playerObject.skin.setOuterLayerVisible(outerLayer);
  }, [outerLayer]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.disposed) return;

    let cancelled = false;
    const modelType = variant === 'slim' ? 'slim' : 'default';
    const source = textureB64
      ? `data:image/png;base64,${textureB64}`
      : skinUrl ||
        (variant === 'slim' ? DEFAULT_ALEX_SKIN : DEFAULT_STEVE_SKIN);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled || viewer.disposed) return;
      viewer.loadSkin(img, { model: modelType });
      viewer.playerObject.skin.setOuterLayerVisible(outerLayerRef.current);
    };
    img.onerror = () => {
      if (!cancelled) {
        console.error('Failed to load skin preview');
      }
    };
    img.src = source;

    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
    };
  }, [textureB64, skinUrl, variant]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.disposed) return;

    let cancelled = false;
    if (!capeB64 || backEquipment === 'none') {
      viewer.resetCape();
      return;
    }

    const equipMode = backEquipment === 'elytra' ? 'elytra' : 'cape';
    const img = new Image();
    img.onload = () => {
      if (cancelled || viewer.disposed) return;
      viewer.loadCape(img, {
        backEquipment: equipMode,
        makeVisible: true,
      });
    };
    img.onerror = () => {
      if (!cancelled) {
        console.error('Failed to load cape preview');
      }
    };
    img.src = `data:image/png;base64,${capeB64}`;

    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
    };
  }, [capeB64, backEquipment]);

  useEffect(() => {
    if (resetCameraToken === 0) return;
    const viewer = viewerRef.current;
    if (!viewer || viewer.disposed) return;
    viewer.resetCameraPose();
    viewer.playerWrapper.rotation.set(0, 0, 0);
    viewer.controls.target.set(0, 0, 0);
    viewer.camera.position.set(0, 2, 36);
    viewer.controls.update();
  }, [resetCameraToken]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[340px] flex items-center justify-center"
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Aperçu 3D du skin Minecraft"
        className={`cursor-grab active:cursor-grabbing outline-none block ${
          contextLost ? 'invisible' : ''
        }`}
      />

      {contextLost && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
          {textureB64 && (
            <SkinThumbnail
              textureB64={textureB64}
              variant={variant}
              scale={6}
              showOuterLayer={outerLayer}
            />
          )}
          <p className="text-xs text-white/55">
            Aperçu 3D indisponible (contexte WebGL interrompu).
          </p>
        </div>
      )}
    </div>
  );
};

export default Skin3DViewer;
