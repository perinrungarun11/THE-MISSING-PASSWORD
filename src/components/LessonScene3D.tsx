import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Compass } from 'lucide-react';
import type { LessonSoundTheme } from '../types';
import {
  buildAllDioramas,
  createProceduralTextures,
  disposeObjectHierarchy,
  type ThemeDiorama,
} from './three/lessonModels';

interface LessonScene3DProps {
  theme: LessonSoundTheme;
  coverImage?: string;
  title: string;
  showCoverOverlay?: boolean;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return false;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoft = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
    const loseExt = gl.getExtension('WEBGL_lose_context');
    if (loseExt) loseExt.loseContext();
    return isSoft;
  } catch {
    return false;
  }
}

export const LessonScene3D: React.FC<LessonScene3DProps> = ({
  theme,
  coverImage,
  title,
  showCoverOverlay = false,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const activeThemeRef = useRef<LessonSoundTheme>(theme);
  activeThemeRef.current = theme;

  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = reducedMotionQuery.matches;
    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
    };
    reducedMotionQuery.addEventListener('change', handleMotionChange);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      reducedMotionQuery.removeEventListener('change', handleMotionChange);
      return;
    }

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'pan-y';
    container.appendChild(canvas);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    const handleContextRestored = () => {
      setWebglFailed(false);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(0x070b16);
    scene.background = bgColor;
    scene.fog = new THREE.FogExp2(0x070b16, 0.055);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 45);
    camera.position.set(0, 3.15, 6.9);
    camera.lookAt(0, 1.35, 0);

    // Studio PBR environment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.85;

    // Three-point lighting + theme accent light
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
    keyLight.position.set(4.5, 7.5, 5.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      keyLight.shadow.camera.left = -4;
      keyLight.shadow.camera.right = 4;
      keyLight.shadow.camera.top = 4;
      keyLight.shadow.camera.bottom = -4;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rimLight.position.set(-5.0, 4.2, -4.5);
    scene.add(rimLight);

    const accentLight = new THREE.PointLight(0xf59e0b, 2.2, 12, 1.5);
    accentLight.position.set(0.8, 3.2, 2.2);
    scene.add(accentLight);

    // Build all 4 theme dioramas once for instant, zero-stutter carousel switching
    const textures = createProceduralTextures();
    const dioramas: Record<LessonSoundTheme, ThemeDiorama> = buildAllDioramas(textures);
    const turntable = new THREE.Group();
    turntable.position.set(0, -0.05, 0);
    scene.add(turntable);

    const themeOrder: LessonSoundTheme[] = ['lighthouse', 'mystery', 'adventure', 'cyber'];
    const scales: Record<LessonSoundTheme, number> = {
      lighthouse: activeThemeRef.current === 'lighthouse' ? 1 : 0.001,
      mystery: activeThemeRef.current === 'mystery' ? 1 : 0.001,
      adventure: activeThemeRef.current === 'adventure' ? 1 : 0.001,
      cyber: activeThemeRef.current === 'cyber' ? 1 : 0.001,
    };

    themeOrder.forEach((key) => {
      const d = dioramas[key];
      const isInitial = key === activeThemeRef.current;
      d.group.visible = isInitial;
      d.group.scale.setScalar(scales[key]);
      turntable.add(d.group);
    });

    // Subtle floating starfield motes
    const moteCount = 65;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const rad = 2.8 + Math.random() * 4.5;
      motePos[i * 3] = Math.cos(angle) * rad;
      motePos[i * 3 + 1] = 0.3 + Math.random() * 4.2;
      motePos[i * 3 + 2] = Math.sin(angle) * rad - 1.2;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xfde68a,
      size: 0.045,
      transparent: true,
      opacity: 0.55,
      sizeAttenuation: true,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    // Pre-allocated scratch colors for zero-GC light damping
    const targetAccentColor = new THREE.Color();
    const targetRimColor = new THREE.Color();

    // Pointer orbit interaction
    let isDragging = false;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let targetYaw = 0.25;
    let currentYaw = 0.25;
    let targetPitch = 0;
    let currentPitch = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      targetYaw += dx * 0.0085;
      targetPitch = THREE.MathUtils.clamp(targetPitch + dy * 0.004, -0.25, 0.32);
    };
    const onPointerUp = () => {
      isDragging = false;
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // ResizeObserver for crisp sizing
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 100);
        const h = Math.max(Math.floor(entry.contentRect.height), 100);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      }
    });
    resizeObserver.observe(container);

    // WebGL2 fenceSync pacing helper for software GL
    const afterDraw = (next: () => void) => {
      if (!isSoftwareGl) {
        requestAnimationFrame(next);
        return;
      }
      const gl2 = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl2.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          gl2.flush();
          const poll = () => {
            const status = gl2.clientWaitSync(sync, 0, 0);
            if (status === gl2.TIMEOUT_EXPIRED) {
              setTimeout(poll, 16);
            } else {
              gl2.deleteSync(sync);
              requestAnimationFrame(next);
            }
          };
          setTimeout(poll, 0);
          return;
        }
      }
      setTimeout(() => requestAnimationFrame(next), 60);
    };

    let disposed = false;
    let prevTime = performance.now();
    let elapsed = 0;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - prevTime) / 1000, 0.05);
      prevTime = now;
      elapsed += dt;

      const currentTheme = activeThemeRef.current;
      const activeDiorama = dioramas[currentTheme];

      // Smoothly transition light colors toward active lesson theme
      targetAccentColor.setHex(activeDiorama.accentHex);
      targetRimColor.setHex(activeDiorama.rimHex);
      const dampFactor = 1 - Math.exp(-5.5 * dt);
      accentLight.color.lerp(targetAccentColor, dampFactor);
      rimLight.color.lerp(targetRimColor, dampFactor);

      // Gentle auto-turntable when not dragging
      if (!isDragging && !reducedMotion) {
        targetYaw += dt * 0.22;
      }
      currentYaw = THREE.MathUtils.damp(currentYaw, targetYaw, 8, dt);
      currentPitch = THREE.MathUtils.damp(currentPitch, targetPitch, 8, dt);
      turntable.rotation.y = currentYaw;
      turntable.rotation.x = currentPitch;

      // Cross-scale dioramas cleanly on theme switch
      for (let i = 0; i < themeOrder.length; i++) {
        const key = themeOrder[i];
        const isCurrent = key === currentTheme;
        const targetS = isCurrent ? 1 : 0.001;
        scales[key] = THREE.MathUtils.damp(scales[key], targetS, 11, dt);
        const grp = dioramas[key].group;
        grp.visible = scales[key] > 0.015;
        if (grp.visible) {
          grp.scale.setScalar(scales[key]);
        }
      }

      activeDiorama.animate(elapsed, dt, reducedMotion);

      if (!reducedMotion) {
        motes.rotation.y = elapsed * 0.03;
      }

      renderer.render(scene, camera);
      afterDraw(tick);
    };

    const rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      reducedMotionQuery.removeEventListener('change', handleMotionChange);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);

      themeOrder.forEach((key) => disposeObjectHierarchy(dioramas[key].group));
      moteGeo.dispose();
      moteMat.dispose();
      Object.values(textures).forEach((tex) => tex.dispose());
      envTarget.dispose();
      roomEnv.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="relative h-full w-full bg-gradient-to-br from-slate-900 via-[#0b1329] to-amber-950/35 flex items-center justify-center">
        {coverImage ? (
          <img
            src={coverImage}
            alt={title}
            className="h-full w-full object-cover opacity-80"
          />
        ) : (
          <Compass className="h-16 w-16 text-amber-400/50" aria-hidden="true" />
        )}
      </div>
    );
  }

  return (
    <div className="relative h-full w-full select-none">
      {/* Isolated WebGL mount container */}
      <div
        ref={mountRef}
        className="absolute inset-0 cursor-grab active:cursor-grabbing"
        aria-label={`Interactive 3D diorama for ${title}`}
      />

      {/* Optional Cover Photo Preview toggle overlay (solid rgba surface, no backdrop-filter over WebGL) */}
      {showCoverOverlay && coverImage && (
        <div
          className="absolute inset-0 z-10 transition-opacity duration-200"
          style={{ backgroundColor: 'rgba(7, 11, 22, 0.92)' }}
        >
          <img
            src={coverImage}
            alt={title}
            className="h-full w-full object-cover"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(to top, rgba(7,11,22,0.95) 0%, rgba(7,11,22,0.45) 48%, rgba(7,11,22,0.12) 100%)',
            }}
          />
        </div>
      )}
    </div>
  );
};
