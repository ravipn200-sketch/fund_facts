import React, { useEffect, useRef, useState } from 'react';

const SCENES = [
  { id: 'bse', src: '/bg-image.jpg', label: 'Bombay Stock Exchange' },
  { id: 'market', src: '/bg-market.jpg', label: 'Digital Trading Floor' },
  { id: 'exchange', src: '/bg-exchange.jpg', label: 'Financial Exchange Skyline' },
];

/**
 * Multi-scene 3D parallax & scroll-driven background:
 * - At top (scrollY = 0): displays the BSE building in 3D perspective.
 * - As the user scrolls or switches to FactBot/Compare, smoothly cross-fades
 *   and 3D-zooms between stock market & stock exchange scenes.
 */
export function Background3D({ activePage = 'dashboard' }) {
  const stageRef = useRef(null);
  const gridLayerRef = useRef(null);
  const glowLayerRef = useRef(null);
  const [sceneIndex, setSceneIndex] = useState(0);

  useEffect(() => {
    const updateSceneFromScroll = () => {
      const y = window.scrollY;
      const vh = window.innerHeight || 800;

      if (activePage === 'factbot' || activePage === 'compare') {
        setSceneIndex(y > vh * 0.25 ? 2 : 0);
        return;
      }

      if (y < vh * 0.35) {
        setSceneIndex(0);
      } else if (y < vh * 1.05) {
        setSceneIndex(1);
      } else {
        setSceneIndex(2);
      }
    };

    updateSceneFromScroll();
    window.addEventListener('scroll', updateSceneFromScroll, { passive: true });
    window.addEventListener('resize', updateSceneFromScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateSceneFromScroll);
      window.removeEventListener('resize', updateSceneFromScroll);
    };
  }, [activePage]);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return undefined;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = null;

    const onPointerMove = (e) => {
      targetX = (e.clientX / window.innerWidth - 0.5) * 2;
      targetY = (e.clientY / window.innerHeight - 0.5) * 2;
    };

    const animate = () => {
      currentX += (targetX - currentX) * 0.06;
      currentY += (targetY - currentY) * 0.06;
      const scrollRatio = Math.min(1, window.scrollY / (window.innerHeight || 800));

      if (stageRef.current) {
        const rotY = currentX * 4.5;
        const rotX = -currentY * 3.5;
        const moveX = -currentX * 18;
        const moveY = -currentY * 14 - scrollRatio * 20;
        const zoom = 1.12 + scrollRatio * 0.04;
        stageRef.current.style.transform = `perspective(1200px) translate3d(${moveX}px, ${moveY}px, -40px) rotateX(${rotX}deg) rotateY(${rotY}deg) scale(${zoom})`;
      }

      if (gridLayerRef.current) {
        const moveX = currentX * 26;
        const moveY = currentY * 20;
        gridLayerRef.current.style.transform = `perspective(900px) translate3d(${moveX}px, ${moveY}px, 30px) rotateX(${
          55 - currentY * 3
        }deg) rotateZ(${currentX * 2}deg)`;
      }

      if (glowLayerRef.current) {
        const gx = 50 + currentX * 15;
        const gy = 45 + currentY * 15;
        glowLayerRef.current.style.background = `radial-gradient(circle at ${gx}% ${gy}%, rgba(0, 255, 135, 0.14), rgba(11, 22, 48, 0.36) 52%, rgba(6, 12, 28, 0.65) 100%)`;
      }

      rafId = window.requestAnimationFrame(animate);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 overflow-hidden z-0 pointer-events-none bg-[#060C1C]"
    >
      {/* Layer 1: Multi-Scene 3D Perspective Stage */}
      <div
        ref={stageRef}
        className="relative w-full h-full will-change-transform"
        style={{
          transform: 'perspective(1200px) translate3d(0px, 0px, -40px) scale(1.12)',
        }}
      >
        {SCENES.map((scene, idx) => (
          <img
            key={scene.id}
            src={scene.src}
            alt=""
            className={`absolute inset-0 w-full h-full object-cover transition-all duration-1000 ease-out ${
              sceneIndex === idx ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
            }`}
          />
        ))}
      </div>

      {/* Layer 2: 3D Tilted Fintech Depth Grid */}
      <div
        ref={gridLayerRef}
        className="absolute inset-x-[-20%] bottom-[-18%] h-[65%] opacity-25 will-change-transform"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(0, 255, 135, 0.25) 1px, transparent 1px), linear-gradient(to bottom, rgba(59, 130, 246, 0.25) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
          transform: 'perspective(900px) rotateX(55deg)',
          maskImage: 'linear-gradient(to top, rgba(0,0,0,0.85) 10%, transparent 90%)',
          WebkitMaskImage: 'linear-gradient(to top, rgba(0,0,0,0.85) 10%, transparent 90%)',
        }}
      />

      {/* Layer 3: Dynamic 3D Lighting & Depth Vignette */}
      <div
        ref={glowLayerRef}
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(0, 255, 135, 0.14), rgba(11, 22, 48, 0.36) 52%, rgba(6, 12, 28, 0.65) 100%)',
        }}
      />
    </div>
  );
}
