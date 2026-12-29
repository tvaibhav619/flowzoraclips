'use client';

import React, { useEffect, useRef } from 'react';

export interface ParticleFieldProps {
  /** Additional classes merged onto the absolutely positioned wrapper. */
  className?: string;
  /** Deterministic PRNG seed so the field is identical on every load. */
  seed?: number;
  /** Optional explicit theme override; defaults to reading html.dark class. */
  theme?: 'auto' | 'dark' | 'light';
}

export interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: 1 | 2;
  color: 0 | 1; // 0 = violet (~82%), 1 = warm orange (~18%)
  baseAlpha: number;
  phase: number;
  rate: number;
}

export interface NodeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: 0 | 1;
  baseAlpha: number;
  phase: number;
  rate: number;
}

export interface ParticleFieldData {
  dust: DustParticle[];
  nodes: NodeParticle[];
  linkDist: number;
}

export interface ParallaxState {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
}

export interface PaletteConfig {
  violetRgb: string;
  orangeRgb: string;
  linkRgb: string;
  dustMaxAlpha: number;
  nodeMaxAlpha: number;
  linkMaxAlpha: number;
}

export const REF_WIDTH = 1440;
export const REF_HEIGHT = 810;
export const REF_AREA = REF_WIDTH * REF_HEIGHT;
export const REF_DUST_COUNT = 4800;
export const MIN_DUST_COUNT = 900;
export const MAX_DUST_COUNT = 10000;
export const REF_NODE_COUNT = 130;
export const MIN_NODE_COUNT = 36;
export const MAX_NODE_COUNT = 220;
export const VIOLET_RATIO = 0.82;
export const ALPHA_BUCKETS = 8;
export const WRAP_MARGIN = 24;
export const FLOW_DAMPING = 0.985;
export const FLOW_FORCE = 0.02;
export const MAX_PARALLAX_PX = 18;
export const PARALLAX_EASE = 0.045;
export const DUST_TO_NODE_PARALLAX = 1.9;
export const DEFAULT_SEED = 0x5f3759df;

const DARK_PALETTE: PaletteConfig = {
  violetRgb: '167, 139, 250',
  orangeRgb: '251, 146, 60',
  linkRgb: '167, 139, 250',
  dustMaxAlpha: 0.62,
  nodeMaxAlpha: 0.78,
  linkMaxAlpha: 0.24,
};

const LIGHT_PALETTE: PaletteConfig = {
  violetRgb: '109, 40, 217',
  orangeRgb: '234, 88, 12',
  linkRgb: '109, 40, 217',
  dustMaxAlpha: 0.46,
  nodeMaxAlpha: 0.62,
  linkMaxAlpha: 0.17,
};

/** Small deterministic PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Scale dust (~4,800 at 1440x810, floor 900) and node counts by area. */
export function computeCounts(width: number, height: number): {
  dustCount: number;
  nodeCount: number;
  linkDist: number;
} {
  const area = Math.max(1, width * height);
  const ratio = area / REF_AREA;
  const dustCount = Math.max(
    MIN_DUST_COUNT,
    Math.min(MAX_DUST_COUNT, Math.round(REF_DUST_COUNT * ratio))
  );
  const nodeCount = Math.max(
    MIN_NODE_COUNT,
    Math.min(MAX_NODE_COUNT, Math.round(REF_NODE_COUNT * ratio))
  );
  const linkDist = Math.max(88, Math.min(138, Math.sqrt(area) * 0.112));
  return { dustCount, nodeCount, linkDist };
}

/** Quantize alpha into 0..(buckets - 1). */
export function quantizeAlpha(
  alpha: number,
  maxAlpha: number = 1,
  buckets: number = ALPHA_BUCKETS
): number {
  if (alpha <= 0 || maxAlpha <= 0) return 0;
  const normalized = alpha >= maxAlpha ? 1 : alpha / maxAlpha;
  const idx = Math.floor(normalized * buckets);
  return idx >= buckets ? buckets - 1 : idx;
}

/** Per-particle sinusoidal twinkle modulation. */
export function twinkleAlpha(
  base: number,
  t: number,
  rate: number,
  phase: number
): number {
  return base * (0.62 + 0.38 * Math.sin(t * rate + phase));
}

/** Wrap coordinate across bounds with a 24px margin so edges never pop. */
export function wrapCoord(value: number, limit: number, margin: number = WRAP_MARGIN): number {
  if (value < -margin) return limit + margin;
  if (value > limit + margin) return -margin;
  return value;
}

/** Build deterministic dust & node arrays for a given CSS box size. */
export function buildField(
  width: number,
  height: number,
  seed: number = DEFAULT_SEED
): ParticleFieldData {
  const rng = mulberry32(seed);
  const { dustCount, nodeCount, linkDist } = computeCounts(width, height);
  const spanX = width + WRAP_MARGIN * 2;
  const spanY = height + WRAP_MARGIN * 2;

  const dust: DustParticle[] = new Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    const color: 0 | 1 = rng() < VIOLET_RATIO ? 0 : 1;
    const isLarger = rng() < 0.32;
    dust[i] = {
      x: rng() * spanX - WRAP_MARGIN,
      y: rng() * spanY - WRAP_MARGIN,
      vx: (rng() - 0.5) * 1.8, // ±0.9 px/frame
      vy: (rng() - 0.5) * 1.8,
      size: isLarger ? 2 : 1,
      color,
      baseAlpha: color === 0 ? 0.24 + rng() * 0.76 : 0.28 + rng() * 0.72,
      phase: rng() * Math.PI * 2,
      rate: 0.75 + rng() * 1.9,
    };
  }

  const nodes: NodeParticle[] = new Array(nodeCount);
  for (let i = 0; i < nodeCount; i++) {
    const color: 0 | 1 = rng() < VIOLET_RATIO ? 0 : 1;
    nodes[i] = {
      x: rng() * spanX - WRAP_MARGIN,
      y: rng() * spanY - WRAP_MARGIN,
      vx: (rng() - 0.5) * 1.0, // ±0.5 px/frame
      vy: (rng() - 0.5) * 1.0,
      radius: 1.7 + rng() * 1.5,
      color,
      baseAlpha: color === 0 ? 0.45 + rng() * 0.55 : 0.5 + rng() * 0.5,
      phase: rng() * Math.PI * 2,
      rate: 0.55 + rng() * 1.25,
    };
  }

  return { dust, nodes, linkDist };
}

/**
 * Advance dust one simulation tick:
 * - Standing-wave flow push: sin(y*0.0045 + t*0.34)*0.02, cos(x*0.0052 - t*0.29)*0.02
 * - Velocity damping: 0.985 per frame so flow never accelerates without bound
 * - Wrap with 24px margin
 */
export function stepDust(
  dust: DustParticle[],
  width: number,
  height: number,
  t: number
): void {
  const len = dust.length;
  const maxX = width + WRAP_MARGIN;
  const maxY = height + WRAP_MARGIN;
  for (let i = 0; i < len; i++) {
    const p = dust[i];
    const vx = (p.vx + Math.sin(p.y * 0.0045 + t * 0.34) * FLOW_FORCE) * FLOW_DAMPING;
    const vy = (p.vy + Math.cos(p.x * 0.0052 - t * 0.29) * FLOW_FORCE) * FLOW_DAMPING;
    p.vx = vx;
    p.vy = vy;
    let nx = p.x + vx;
    let ny = p.y + vy;
    if (nx < -WRAP_MARGIN) nx = maxX;
    else if (nx > maxX) nx = -WRAP_MARGIN;
    if (ny < -WRAP_MARGIN) ny = maxY;
    else if (ny > maxY) ny = -WRAP_MARGIN;
    p.x = nx;
    p.y = ny;
  }
}

/** Advance nodes linearly with slow drift and wrap at 24px margin. */
export function stepNodes(
  nodes: NodeParticle[],
  width: number,
  height: number
): void {
  const len = nodes.length;
  const maxX = width + WRAP_MARGIN;
  const maxY = height + WRAP_MARGIN;
  for (let i = 0; i < len; i++) {
    const n = nodes[i];
    let nx = n.x + n.vx;
    let ny = n.y + n.vy;
    if (nx < -WRAP_MARGIN) nx = maxX;
    else if (nx > maxX) nx = -WRAP_MARGIN;
    if (ny < -WRAP_MARGIN) ny = maxY;
    else if (ny > maxY) ny = -WRAP_MARGIN;
    n.x = nx;
    n.y = ny;
  }
}

/** Ease parallax offset toward target (0.045 per frame), or hard-zero for reduced motion. */
export function stepParallax(state: ParallaxState, reducedMotion: boolean): void {
  if (reducedMotion) {
    state.targetX = 0;
    state.targetY = 0;
    state.x = 0;
    state.y = 0;
    return;
  }
  state.x += (state.targetX - state.x) * PARALLAX_EASE;
  state.y += (state.targetY - state.y) * PARALLAX_EASE;
}

/** Build rgba style lookup tables for a palette so render never allocates strings. */
function buildStyleTables(palette: PaletteConfig): {
  dustViolet: string[];
  dustOrange: string[];
  nodeViolet: string[];
  nodeOrange: string[];
  links: string[];
} {
  const make = (rgb: string, maxAlpha: number): string[] => {
    const arr: string[] = new Array(ALPHA_BUCKETS);
    for (let b = 0; b < ALPHA_BUCKETS; b++) {
      const a = (((b + 0.5) / ALPHA_BUCKETS) * maxAlpha).toFixed(3);
      arr[b] = `rgba(${rgb}, ${a})`;
    }
    return arr;
  };
  return {
    dustViolet: make(palette.violetRgb, palette.dustMaxAlpha),
    dustOrange: make(palette.orangeRgb, palette.dustMaxAlpha),
    nodeViolet: make(palette.violetRgb, palette.nodeMaxAlpha),
    nodeOrange: make(palette.orangeRgb, palette.nodeMaxAlpha),
    links: make(palette.linkRgb, palette.linkMaxAlpha),
  };
}

function resolveIsDark(theme: 'auto' | 'dark' | 'light'): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  if (typeof document === 'undefined') return true;
  return document.documentElement.classList.contains('dark');
}

export default function ParticleField({
  className = '',
  seed = DEFAULT_SEED,
  theme = 'auto',
}: ParticleFieldProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    // Local instance state — never key rebuild on canvas.width / canvas.height attributes
    // so React Strict Mode's double-mount always builds its own field.
    let dust: DustParticle[] = [];
    let nodes: NodeParticle[] = [];
    let linkDist = 120;
    let cssWidth = 0;
    let cssHeight = 0;
    let dpr = 1;
    let simTime = 0;
    let lastTimestamp = 0;
    let frameCount = 0;
    let lastTelemetryTime = 0;
    let rafId: number | null = null;
    let disposed = false;

    const parallax: ParallaxState = { x: 0, y: 0, targetX: 0, targetY: 0 };

    // Pre-allocated bucket arrays cleared via .length = 0 every frame (zero GC churn)
    const dustBuckets: number[][] = Array.from({ length: ALPHA_BUCKETS * 2 }, () => []);
    const nodeBuckets: number[][] = Array.from({ length: ALPHA_BUCKETS * 2 }, () => []);
    const linkBuckets: number[][] = Array.from({ length: ALPHA_BUCKETS }, () => []);

    let styles = buildStyleTables(resolveIsDark(theme) ? DARK_PALETTE : LIGHT_PALETTE);
    let paletteRef = resolveIsDark(theme) ? DARK_PALETTE : LIGHT_PALETTE;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;
    let isTabVisible = document.visibilityState !== 'hidden';
    let isInView = true;

    const updateStaticDataset = (running: boolean) => {
      canvas.dataset.ready = dust.length > 0 ? 'true' : 'false';
      canvas.dataset.dustCount = String(dust.length);
      canvas.dataset.nodeCount = String(nodes.length);
      canvas.dataset.running = running ? 'true' : 'false';
      canvas.dataset.reducedMotion = reducedMotion ? 'true' : 'false';
      canvas.dataset.frameCount = String(frameCount);
      canvas.dataset.parallaxX = parallax.x.toFixed(2);
      canvas.dataset.parallaxY = parallax.y.toFixed(2);
    };

    const drawFrame = () => {
      if (cssWidth <= 0 || cssHeight <= 0 || dust.length === 0) return;

      ctx.clearRect(0, 0, cssWidth, cssHeight);

      const dustOffsetX = reducedMotion ? 0 : parallax.x;
      const dustOffsetY = reducedMotion ? 0 : parallax.y;
      const nodeOffsetX = reducedMotion ? 0 : parallax.x / DUST_TO_NODE_PARALLAX;
      const nodeOffsetY = reducedMotion ? 0 : parallax.y / DUST_TO_NODE_PARALLAX;

      // --- Layer 1: DUST (batched fillRect across 2 colors × 8 alpha buckets = <=16 state changes) ---
      for (let b = 0; b < dustBuckets.length; b++) {
        dustBuckets[b].length = 0;
      }

      for (let i = 0; i < dust.length; i++) {
        const p = dust[i];
        const a = twinkleAlpha(p.baseAlpha, simTime, p.rate, p.phase);
        const bucket = quantizeAlpha(a, 1, ALPHA_BUCKETS);
        dustBuckets[p.color * ALPHA_BUCKETS + bucket].push(i);
      }

      for (let color = 0; color < 2; color++) {
        const paletteArr = color === 0 ? styles.dustViolet : styles.dustOrange;
        const baseBucket = color * ALPHA_BUCKETS;
        for (let b = 0; b < ALPHA_BUCKETS; b++) {
          const indices = dustBuckets[baseBucket + b];
          const count = indices.length;
          if (count === 0) continue;
          ctx.fillStyle = paletteArr[b];
          for (let j = 0; j < count; j++) {
            const p = dust[indices[j]];
            ctx.fillRect(p.x + dustOffsetX, p.y + dustOffsetY, p.size, p.size);
          }
        }
      }

      // --- Layer 2: NODE LINKS (O(n²) over ~130 nodes, batched into 8 alpha stroke buckets) ---
      for (let b = 0; b < ALPHA_BUCKETS; b++) {
        linkBuckets[b].length = 0;
      }

      const linkDistSq = linkDist * linkDist;
      const nodeLen = nodes.length;
      for (let i = 0; i < nodeLen; i++) {
        const a = nodes[i];
        const ax = a.x + nodeOffsetX;
        const ay = a.y + nodeOffsetY;
        for (let j = i + 1; j < nodeLen; j++) {
          const b = nodes[j];
          const bx = b.x + nodeOffsetX;
          const by = b.y + nodeOffsetY;
          const dx = ax - bx;
          const dy = ay - by;
          const dSq = dx * dx + dy * dy;
          if (dSq >= linkDistSq || dSq === 0) continue;
          const dist = Math.sqrt(dSq);
          const alphaNorm = 1 - dist / linkDist;
          const bucket = quantizeAlpha(alphaNorm, 1, ALPHA_BUCKETS);
          linkBuckets[bucket].push(ax, ay, bx, by);
        }
      }

      ctx.lineWidth = 0.75;
      for (let b = 0; b < ALPHA_BUCKETS; b++) {
        const segs = linkBuckets[b];
        const segLen = segs.length;
        if (segLen === 0) continue;
        ctx.strokeStyle = styles.links[b];
        ctx.beginPath();
        for (let k = 0; k < segLen; k += 4) {
          ctx.moveTo(segs[k], segs[k + 1]);
          ctx.lineTo(segs[k + 2], segs[k + 3]);
        }
        ctx.stroke();
      }

      // --- Layer 2: NODES (batched arc fills across 2 colors × 8 alpha buckets) ---
      for (let b = 0; b < nodeBuckets.length; b++) {
        nodeBuckets[b].length = 0;
      }

      for (let i = 0; i < nodeLen; i++) {
        const n = nodes[i];
        const a = twinkleAlpha(n.baseAlpha, simTime, n.rate, n.phase);
        const bucket = quantizeAlpha(a, 1, ALPHA_BUCKETS);
        nodeBuckets[n.color * ALPHA_BUCKETS + bucket].push(i);
      }

      for (let color = 0; color < 2; color++) {
        const paletteArr = color === 0 ? styles.nodeViolet : styles.nodeOrange;
        const baseBucket = color * ALPHA_BUCKETS;
        for (let b = 0; b < ALPHA_BUCKETS; b++) {
          const indices = nodeBuckets[baseBucket + b];
          const count = indices.length;
          if (count === 0) continue;
          ctx.fillStyle = paletteArr[b];
          ctx.beginPath();
          for (let j = 0; j < count; j++) {
            const n = nodes[indices[j]];
            const nx = n.x + nodeOffsetX;
            const ny = n.y + nodeOffsetY;
            ctx.moveTo(nx + n.radius, ny);
            ctx.arc(nx, ny, n.radius, 0, Math.PI * 2);
          }
          ctx.fill();
        }
      }

      // Keep unused paletteRef reference meaningful if ever inspected
      void paletteRef;
      frameCount += 1;
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = (now: number) => {
      rafId = null;
      if (disposed || reducedMotion || !isInView || !isTabVisible || cssWidth <= 0 || cssHeight <= 0) {
        updateStaticDataset(false);
        return;
      }

      const dt = lastTimestamp > 0 ? Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000)) : 1 / 60;
      lastTimestamp = now;
      simTime += dt;

      stepParallax(parallax, false);
      stepDust(dust, cssWidth, cssHeight, simTime);
      stepNodes(nodes, cssWidth, cssHeight);
      drawFrame();

      // Throttle telemetry attributes to ~4Hz to avoid per-frame DOM mutation churn
      if (now - lastTelemetryTime >= 250) {
        lastTelemetryTime = now;
        canvas.dataset.frameCount = String(frameCount);
        canvas.dataset.parallaxX = parallax.x.toFixed(2);
        canvas.dataset.parallaxY = parallax.y.toFixed(2);
      }

      rafId = requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      const shouldRun =
        !disposed &&
        !reducedMotion &&
        isInView &&
        isTabVisible &&
        cssWidth > 0 &&
        cssHeight > 0 &&
        dust.length > 0;

      if (shouldRun) {
        if (rafId === null) {
          lastTimestamp = 0;
          updateStaticDataset(true);
          rafId = requestAnimationFrame(tick);
        }
      } else {
        stopLoop();
        updateStaticDataset(false);
      }
    };

    const measureAndSync = () => {
      const w = wrapper.clientWidth || Math.round(wrapper.getBoundingClientRect().width);
      const h = wrapper.clientHeight || Math.round(wrapper.getBoundingClientRect().height);
      if (w <= 0 || h <= 0) return;

      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      const sizeChanged = w !== cssWidth || h !== cssHeight;
      const needsBuild = dust.length === 0 || sizeChanged;

      cssWidth = w;
      cssHeight = h;
      dpr = nextDpr;

      const targetW = Math.round(cssWidth * dpr);
      const targetH = Math.round(cssHeight * dpr);
      const backingResized = canvas.width !== targetW || canvas.height !== targetH;
      if (backingResized) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (needsBuild) {
        const field = buildField(cssWidth, cssHeight, seed);
        dust = field.dust;
        nodes = field.nodes;
        linkDist = field.linkDist;
        frameCount = 0;
        if (reducedMotion) {
          stepParallax(parallax, true);
        }
        // Draw immediately so canvas is never briefly empty (and reduced-motion shows 1 frame)
        drawFrame();
        updateStaticDataset(rafId !== null);
      } else if (backingResized) {
        drawFrame();
        updateStaticDataset(rafId !== null);
      }

      syncLoop();
    };

    // Initial check against viewport before IntersectionObserver delivers its first entry
    const initialRect = wrapper.getBoundingClientRect();
    if (initialRect.width > 0 && initialRect.height > 0) {
      isInView = initialRect.bottom > 0 && initialRect.top < window.innerHeight;
    }

    // Immediate first paint on mount
    measureAndSync();

    // Observers
    const resizeObserver = new ResizeObserver(() => {
      measureAndSync();
    });
    resizeObserver.observe(wrapper);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isInView = entry.isIntersecting;
        syncLoop();
      },
      { threshold: 0 }
    );
    intersectionObserver.observe(wrapper);

    const themeObserver =
      theme === 'auto'
        ? new MutationObserver(() => {
            const nextPalette = resolveIsDark('auto') ? DARK_PALETTE : LIGHT_PALETTE;
            if (nextPalette === paletteRef) return;
            paletteRef = nextPalette;
            styles = buildStyleTables(nextPalette);
            if (reducedMotion || rafId === null) {
              drawFrame();
              updateStaticDataset(rafId !== null);
            }
          })
        : null;

    if (themeObserver) {
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class'],
      });
    }

    // Listeners
    const onMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (reducedMotion) {
        stopLoop();
        stepParallax(parallax, true);
        frameCount = 0;
        drawFrame();
        updateStaticDataset(false);
      } else {
        syncLoop();
      }
    };
    motionQuery.addEventListener('change', onMotionChange);

    const onVisibilityChange = () => {
      isTabVisible = document.visibilityState !== 'hidden';
      syncLoop();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const onPointerMove = (event: PointerEvent) => {
      if (reducedMotion || cssWidth <= 0 || cssHeight <= 0) return;
      const rect = wrapper.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
      // Parallax away from the pointer, up to MAX_PARALLAX_PX (18px) for dust
      parallax.targetX = -nx * MAX_PARALLAX_PX;
      parallax.targetY = -ny * MAX_PARALLAX_PX;
    };

    const onPointerLeave = () => {
      if (reducedMotion) return;
      parallax.targetX = 0;
      parallax.targetY = 0;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('blur', onPointerLeave);

    return () => {
      disposed = true;
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      themeObserver?.disconnect();
      motionQuery.removeEventListener('change', onMotionChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('blur', onPointerLeave);
    };
  }, [seed, theme]);

  return (
    <div
      aria-hidden="true"
      ref={wrapperRef}
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`.trim()}
    >
      <canvas
        ref={canvasRef}
        data-testid="particle-field-canvas"
        className="block h-full w-full"
      />
    </div>
  );
}
