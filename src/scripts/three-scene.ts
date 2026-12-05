/* ==========================================================================
   DERRETE — Scene bootstrap
   Loads Three.js only in the browser, degrades gracefully without WebGL.
   Wires the scroll position through the journey section into the scene,
   so the camera travels down from the cone to the taça to the sundae cup.
   ========================================================================== */

import { createScene } from '../lib/scene';

const canvas = document.getElementById('derrete-scene') as HTMLCanvasElement | null;
const stage = document.getElementById('derrete-stage');
const fallback = document.getElementById('derrete-fallback');
const journey = document.getElementById('passeio');

if (canvas && stage) {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Detect WebGL support before attempting to build the scene.
  // A context can exist yet fail to produce a real drawing buffer
  // (software renderers, blocklisted drivers, remote desktops), so we
  // allocate and clear a tiny framebuffer as a real capability probe.
  const hasWebGL = (() => {
    try {
      const test = document.createElement('canvas');
      test.width = 2;
      test.height = 2;
      const gl = (test.getContext('webgl2') ||
        test.getContext('webgl')) as WebGLRenderingContext | null;

      if (!gl) return false;

      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return gl.getError() === gl.NO_ERROR;
    } catch {
      return false;
    }
  })();

  const showFallback = () => {
    canvas.hidden = true;
    if (fallback) fallback.hidden = false;
    stage.classList.add('stage--fallback');
  };

  if (!hasWebGL) {
    showFallback();
  } else {
    const isMobile = window.matchMedia('(max-width: 640px)').matches;
    const isLowPower =
      (navigator as any).hardwareConcurrency &&
      (navigator as any).hardwareConcurrency <= 4;

    const quality = isMobile ? 'medium' : isLowPower ? 'medium' : 'high';

    try {
      const { destroy, setScrollProgress, setHeroFactor, camera } = createScene({
        canvas,
        quality,
        reducedMotion: prefersReducedMotion,
      });

      // The scene owns the stage now — make sure the fallback stays out of the way
      if (fallback) fallback.hidden = true;
      canvas.hidden = false;

      // Expose cleanup for Astro view transitions (camera included for debugging)
      (window as any).__derreteScene = { destroy, setScrollProgress, setHeroFactor, camera };

      /* Scroll -> camera travels down the stack.
         Progress runs 0 at the top of the journey to 1 at its end;
         before the journey (hero) it stays 0, after it stays 1.
         The hero factor is 1 at the very top of the page and 0 once the
         journey begins — the scene drops the model lower in frame while
         the headline is on screen. */
      let ticking = false;
      const updateScroll = () => {
        ticking = false;
        if (!journey) return;
        const rect = journey.getBoundingClientRect();
        const total = Math.max(1, rect.height - window.innerHeight);
        const p = Math.min(1, Math.max(0, -rect.top / total));
        setScrollProgress(p);
        const heroFactor = Math.min(
          1,
          Math.max(0, 1 - window.scrollY / (window.innerHeight * 0.9))
        );
        setHeroFactor(heroFactor);
      };

      const onScroll = () => {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(updateScroll);
        }
      };

      updateScroll();
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll);

      document.addEventListener('astro:before-preparation', () => {
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onScroll);
        destroy();
      });
    } catch (error) {
      console.error('[derrete] 3D scene failed to initialise', error);
      showFallback();
    }
  }
}
