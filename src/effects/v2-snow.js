import { createParticleEmitter } from 'particle-flux/lite';
import { oscillation } from 'particle-flux/features/oscillation';
import { prewarm } from 'particle-flux/features/prewarm';

const SnowEmitter = createParticleEmitter({ oscillation, prewarm });
const REFERENCE_AREA = 393 * 852;
const MAX_DPR = 1.75;
const FRAME_CAP_MS = 50;

const LAYERS = [
  {
    name: 'back', seed: 1201, count: 38, size: 2.2,
    minSpeed: 18, maxSpeed: 24, alpha: 0.34,
    sway: 6, minFrequency: 0.12, maxFrequency: 0.24,
  },
  {
    name: 'middle', seed: 2202, count: 25, size: 3.4,
    minSpeed: 36, maxSpeed: 48, alpha: 0.58,
    sway: 12, minFrequency: 0.16, maxFrequency: 0.32,
  },
  {
    name: 'front', seed: 3203, count: 14, size: 5.2,
    minSpeed: 68, maxSpeed: 88, alpha: 0.88,
    sway: 20, minFrequency: 0.2, maxFrequency: 0.38,
  },
];

class Snowflake {
  constructor(size) {
    this.x = 0;
    this.y = 0;
    this.scale = { x: 1, y: 1 };
    this.alpha = 1;
    this.tint = '#ffffff';
    this.angle = 0;
    this.destroyed = false;
    this.visible = false;
    this.width = size;
    this.height = size;
  }
}

function fadeCurve(alpha, reducedAlpha) {
  return {
    keys: [
      { lifePercent: 0, value: 0 },
      { lifePercent: 8, value: alpha },
      { lifePercent: 88, value: alpha },
      { lifePercent: 100, value: 0 },
    ],
    randomBetween: {
      keys: [
        { lifePercent: 0, value: 0 },
        { lifePercent: 8, value: reducedAlpha },
        { lifePercent: 88, value: reducedAlpha },
        { lifePercent: 100, value: 0 },
      ],
    },
  };
}

function layerConfig(layer, width, height) {
  const areaScale = Math.min(1.1, Math.max(0.7, (width * height) / REFERENCE_AREA));
  const targetCount = Math.max(8, Math.round(layer.count * areaScale));
  const lifeTime = Math.round(((height + 80) / layer.minSpeed) * 1000);

  return {
    lifeTime,
    config: {
      emitterConfig: {
        autoStart: false,
        spawnInterval: lifeTime / targetCount,
        particlesPerWave: 1,
        maxParticles: targetCount + 8,
      },
      particleConfig: {
        lifeTime: { value: lifeTime },
        spawnPosition: { x: width / 2, y: -30 },
        spawnShape: {
          shape: {
            type: 'Rectangle',
            x: -(width / 2) - 40,
            y: 0,
            width: width + 80,
            height: 4,
          },
        },
        direction: { minAngle: 86, maxAngle: 94 },
        speed: {
          keys: [{ lifePercent: 0, value: layer.minSpeed }],
          randomBetween: { keys: [{ lifePercent: 0, value: layer.maxSpeed }] },
        },
        oscillation: {
          velocity: {
            x: {
              amplitude: layer.sway,
              frequency: { min: layer.minFrequency, max: layer.maxFrequency },
              phase: { min: 0, max: 360 },
            },
          },
        },
        scale: {
          keys: [{ lifePercent: 0, value: 0.78 }],
          randomBetween: { keys: [{ lifePercent: 0, value: 1.2 }] },
        },
        alpha: fadeCurve(layer.alpha, layer.alpha * 0.68),
      },
    },
  };
}

export function initV2Snow() {
  const root = document.querySelector('.v2-bg-fixed');
  if (!root || document.documentElement.dataset.app === '3') return null;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const layers = LAYERS.map((layer) => {
    const canvas = root.querySelector(`[data-snow-layer="${layer.name}"]`);
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return null;
    const views = new Set();
    return {
      ...layer,
      canvas,
      context,
      views,
      emitter: null,
      width: 0,
      height: 0,
      dpr: 1,
      visibleCount: 0,
      container: {
        addChild(view) { views.add(view); },
        removeChild(view) { views.delete(view); },
        removeChildrenBatch(removed) {
          for (const view of removed) views.delete(view);
        },
      },
    };
  }).filter(Boolean);

  if (!layers.length) return null;

  let frameId = 0;
  let previous = 0;
  let smoothFrameMS = 1000 / 60;
  let destroyed = false;
  let resizeTimer = 0;

  function renderLayer(layer) {
    const { context, width, height, dpr } = layer;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    context.fillStyle = '#ffffff';
    let visibleCount = 0;

    for (const flake of layer.views) {
      if (!flake.visible || flake.destroyed) continue;
      const radius = Math.max(0.2, (flake.width * flake.scale.x) / 2);
      if (flake.y + radius < 0 || flake.y - radius > height || flake.x + radius < 0 || flake.x - radius > width) continue;
      context.globalAlpha = Math.max(0, Math.min(1, flake.alpha));
      context.beginPath();
      context.arc(flake.x, flake.y, radius, 0, Math.PI * 2);
      context.fill();
      visibleCount += 1;
    }
    context.globalAlpha = 1;
    layer.visibleCount = visibleCount;
  }

  function prepareLayer(layer) {
    layer.emitter?.destroy();
    layer.views.clear();
    layer.width = Math.max(1, root.clientWidth);
    layer.height = Math.max(1, root.clientHeight);
    layer.dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    layer.canvas.width = Math.round(layer.width * layer.dpr);
    layer.canvas.height = Math.round(layer.height * layer.dpr);

    const { config, lifeTime } = layerConfig(layer, layer.width, layer.height);
    layer.emitter = new SnowEmitter(
      layer.container,
      () => new Snowflake(layer.size),
      config,
      { autoUpdate: false, seed: layer.seed },
    );
    layer.emitter.prewarm({
      durationMS: lifeTime,
      stepMS: 50,
      maxSteps: Math.ceil(lifeTime / 50) + 2,
    });
    if (!reducedMotion.matches && !document.hidden) layer.emitter.play();
    renderLayer(layer);
  }

  function tick(now) {
    frameId = 0;
    if (destroyed || document.hidden || reducedMotion.matches) return;
    const elapsed = now - previous;
    previous = now;
    const deltaMS = Math.min(Math.max(0, elapsed), FRAME_CAP_MS);
    if (elapsed > 0 && elapsed < 250) smoothFrameMS += (elapsed - smoothFrameMS) * 0.08;
    for (const layer of layers) {
      layer.emitter.update(deltaMS);
      renderLayer(layer);
    }
    frameId = requestAnimationFrame(tick);
  }

  function start() {
    if (destroyed || document.hidden || reducedMotion.matches) return;
    for (const layer of layers) layer.emitter.play();
    if (!frameId) {
      previous = performance.now();
      frameId = requestAnimationFrame(tick);
    }
  }

  function pause() {
    if (frameId) cancelAnimationFrame(frameId);
    frameId = 0;
    for (const layer of layers) layer.emitter.pause();
  }

  function prepareAll() {
    for (const layer of layers) prepareLayer(layer);
    start();
  }

  function onVisibilityChange() {
    if (document.hidden) pause();
    else start();
  }

  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (destroyed) return;
      const unchanged = layers.every((layer) => layer.width === root.clientWidth && layer.height === root.clientHeight);
      if (!unchanged) prepareAll();
    }, 180);
  }

  function onMotionChange() {
    if (reducedMotion.matches) {
      pause();
      for (const layer of layers) renderLayer(layer);
    } else {
      start();
    }
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clearTimeout(resizeTimer);
    if (frameId) cancelAnimationFrame(frameId);
    frameId = 0;
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pagehide', destroy);
    reducedMotion.removeEventListener('change', onMotionChange);
    for (const layer of layers) {
      layer.emitter?.destroy();
      layer.views.clear();
      layer.context.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
    }
    delete root.dataset.snowReady;
  }

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('pagehide', destroy, { once: true });
  reducedMotion.addEventListener('change', onMotionChange);
  prepareAll();
  root.dataset.snowReady = 'true';

  if (new URLSearchParams(location.search).has('snowDebug')) {
    window.__V2_SNOW__ = {
      getStats: () => ({
        running: Boolean(frameId),
        reducedMotion: reducedMotion.matches,
        fps: Math.round(1000 / smoothFrameMS),
        layers: layers.map((layer) => ({
          name: layer.name,
          active: layer.emitter.getParticlesCount(),
          visible: layer.visibleCount,
          width: layer.width,
          height: layer.height,
          dpr: layer.dpr,
        })),
      }),
      restart: prepareAll,
      destroy,
    };
  }

  return { destroy, restart: prepareAll };
}

initV2Snow();
