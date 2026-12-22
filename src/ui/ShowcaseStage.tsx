import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { loadHeroModel } from '../heroes/modelLoader';
import type { ChibiRig } from '../heroes/chibiBuilder';
import type { HeroConfig } from '../core/types';
import { getHeroShowcaseTheme } from './showcaseTheme';

interface ShowcaseStageProps {
  hero: HeroConfig;
  compact?: boolean;
  slideDirection?: 'left' | 'right' | 'none';
  overrideSpritePath?: string | null;
  overrideAuraColor?: string | null;
  children?: React.ReactNode;
}

const SPARKLES = Array.from({ length: 22 }, (_, i) => {
  // Deterministic pastel-star scatter around the showcase
  const seed = (i * 73 + 19) % 100;
  const x = 6 + ((i * 37 + 11) % 88);
  const y = 8 + ((i * 29 + 17) % 82);
  const size = i % 4 === 0 ? 11 : i % 3 === 0 ? 8 : 5;
  const delay = (seed % 30) * 0.12;
  const duration = 2.4 + (i % 5) * 0.55;
  const isStar = i % 3 === 0;
  return { id: i, x, y, size, delay, duration, isStar };
});

export const ShowcaseStage: React.FC<ShowcaseStageProps> = ({
  hero,
  compact = false,
  slideDirection = 'none',
  overrideSpritePath = null,
  overrideAuraColor = null,
  children,
}) => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const [frameIdx, setFrameIdx] = useState(0);
  const theme = useMemo(
    () => getHeroShowcaseTheme(hero.rarity, hero.element),
    [hero.rarity, hero.element],
  );

  // Cycle idle animation frames softly on Showcase / Tăng Sao screen for animated sprite heroes (Kaito!)
  useEffect(() => {
    setFrameIdx(0);
    if (overrideSpritePath) return;
    const frames = hero.spriteAnims?.idle;
    if (!frames || frames.length <= 1) return;
    const timer = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % frames.length);
    }, 360);
    return () => window.clearInterval(timer);
  }, [hero.id, hero.spriteAnims, overrideSpritePath]);

  const activeSpriteSrc =
    overrideSpritePath ||
    (hero.spriteAnims?.idle && hero.spriteAnims.idle.length > 0
      ? hero.spriteAnims.idle[frameIdx % hero.spriteAnims.idle.length]
      : hero.spritePath);

  // Only spin up WebGL 3D canvas for procedural heroes (spritePath heroes render razor-sharp PNG)
  useEffect(() => {
    if (hero.spritePath) return;
    const host = canvasHostRef.current;
    if (!host) return;

    const w = host.clientWidth || 320;
    const h = host.clientHeight || (compact ? 155 : 220);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 40);
    camera.position.set(0, 1.85, 5.45);
    camera.lookAt(0, 1.08, 0);

    // Warm rim + bright studio toon lights
    scene.add(new THREE.HemisphereLight('#FFFDF7', '#FDE2B8', 1.28));
    const keyLight = new THREE.DirectionalLight('#FFF6E5', 1.22);
    keyLight.position.set(3.5, 6.5, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#FFE082', 0.85);
    rimLight.position.set(-4, 5, -5);
    scene.add(rimLight);

    let activeRig: ChibiRig | null = null;
    let cancelled = false;

    void loadHeroModel(hero, true).then((rig) => {
      if (cancelled) return;
      activeRig = rig;
      rig.root.position.y = 0.02;
      scene.add(rig.root);
    });

    let raf = 0;
    let last = performance.now();
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (activeRig) {
        activeRig.root.rotation.y += dt * 0.55;
        activeRig.updateAnimation(dt, {
          isMoving: false,
          speedRatio: 0,
          attackProgress: 0,
          isDead: false,
          deathProgress: 0,
        });
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

    const onResize = () => {
      if (!host) return;
      const rw = host.clientWidth || 320;
      const rh = host.clientHeight || (compact ? 155 : 220);
      camera.aspect = rw / rh;
      camera.updateProjectionMatrix();
      renderer.setSize(rw, rh);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    };
  }, [hero, compact]);

  const animClass =
    slideDirection === 'left'
      ? 'showcase-slide-left'
      : slideDirection === 'right'
        ? 'showcase-slide-right'
        : 'showcase-fade-in';

  return (
    <div
      className="showcase-stage"
      style={{
        background: theme.gradient,
      }}
    >
      {/* Large Soft Radial Halo Behind Character */}
      <div
        className="showcase-halo"
        style={{
          background: `radial-gradient(circle, ${overrideAuraColor ? `${overrideAuraColor}88` : theme.haloColor} 0%, rgba(255,255,255,0) 70%)`,
        }}
      />

      {/* Floating Sparkle Motes & 4-Point Stars */}
      <div className="showcase-sparkles" aria-hidden="true">
        {SPARKLES.map((sp) => (
          <span
            key={sp.id}
            className="showcase-sparkle-dot"
            style={{
              left: `${sp.x}%`,
              top: `${sp.y}%`,
              width: sp.size,
              height: sp.size,
              color: theme.sparkleColor,
              animationDelay: `${sp.delay}s`,
              animationDuration: `${sp.duration}s`,
            }}
          >
            {sp.isStar ? (
              <svg viewBox="0 0 24 24" width={sp.size} height={sp.size} fill="currentColor">
                <path d="M12 0 L15 9 L24 12 L15 15 L12 24 L9 15 L0 12 L9 9 Z" />
              </svg>
            ) : (
              <span
                style={{
                  display: 'block',
                  width: sp.size,
                  height: sp.size,
                  borderRadius: '50%',
                  background: theme.sparkleColor,
                  boxShadow: `0 0 6px ${theme.sparkleColor}`,
                }}
              />
            )}
          </span>
        ))}

        {/* Iconic Larger 4-Point Sparkle Stars at Bottom-Right Corner (Kaito Concept Style) */}
        <svg
          className="showcase-corner-star"
          style={{ right: 16, bottom: 18, color: theme.sparkleColor }}
          viewBox="0 0 24 24"
          width={compact ? 22 : 30}
          height={compact ? 22 : 30}
          fill="currentColor"
        >
          <path d="M12 0 L15 9 L24 12 L15 15 L12 24 L9 15 L0 12 L9 9 Z" />
        </svg>
        <svg
          className="showcase-corner-star"
          style={{ right: 42, bottom: 44, color: theme.sparkleColor, animationDelay: '1.1s' }}
          viewBox="0 0 24 24"
          width={compact ? 11 : 14}
          height={compact ? 11 : 14}
          fill="currentColor"
        >
          <path d="M12 0 L15 9 L24 12 L15 15 L12 24 L9 15 L0 12 L9 9 Z" />
        </svg>
      </div>

      {/* Concentric Slow-Rotating Pale Magic Ring + Warm Elliptical Ground Shadow */}
      <div
        className="showcase-magic-ring"
        style={{
          borderColor: theme.magicRingColor,
          bottom: compact ? 10 : 22,
        }}
      />
      <div
        className="showcase-ground-shadow"
        style={{
          background: `radial-gradient(ellipse at center, ${theme.shadowColor} 0%, rgba(0,0,0,0) 72%)`,
          bottom: compact ? 8 : 18,
        }}
      />

      {/* Character Actor (Crisp PNG Sprite or Live 3D Procedural Chibi) */}
      <div key={hero.id} className={`showcase-character-wrap ${animClass}`}>
        {activeSpriteSrc ? (
          <img
            src={activeSpriteSrc}
            alt={`${hero.name} - ${hero.title}`}
            className="showcase-sprite-img"
            style={{
              height: compact ? '90%' : '86%',
              filter: `drop-shadow(0 0 16px ${overrideAuraColor ?? theme.rimGlow})`,
            }}
            draggable={false}
          />
        ) : (
          <div ref={canvasHostRef} className="hero-preview-canvas" />
        )}
      </div>

      {/* Foreground HUD / Overlays */}
      {children}
    </div>
  );
};
