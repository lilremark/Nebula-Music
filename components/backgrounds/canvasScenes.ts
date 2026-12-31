/**
 * Canvas scenes for the animated content-pane backgrounds. Each factory gets a
 * 2D context already scaled to CSS pixels and returns a `draw(timeMs)` that
 * paints one complete frame. Factories are re-created on resize and palette
 * changes, so they may precompute freely.
 *
 * Lean local takes on shadcn-ecosystem backgrounds (see components/vendor/README.md):
 * Magic UI Flickering Grid / Particles / Meteors / Warp, Aceternity Beams / Waves,
 * and ASCII/matrix-style glyph fields.
 */

export interface ScenePalette {
  /** Primary accent as [r, g, b]. */
  accent: [number, number, number];
  /** Body text colour as [r, g, b] (used for neutral ink). */
  ink: [number, number, number];
  /** Optional secondary accent as [r, g, b]. */
  secondary?: [number, number, number];
}

export interface SceneSize { width: number; height: number; dpr: number }

export interface Scene {
  draw: (timeMs: number) => void;
  /** Frames per second the scene needs (capped at 30 by the runner). */
  fps: number;
}

export type SceneFactory = (ctx: CanvasRenderingContext2D, size: SceneSize, palette: ScenePalette) => Scene;

const rgba = ([r, g, b]: [number, number, number], alpha: number) => `rgba(${r}, ${g}, ${b}, ${alpha})`;

/** Small deterministic hash -> [0, 1). */
const hash = (x: number, y: number, seed = 0) => {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};

const MONO_FONT = "'JetBrains Mono', ui-monospace, 'Cascadia Mono', Consolas, monospace";

/**
 * Pre-renders glyphs once so frames use drawImage (much cheaper than fillText
 * for thousands of cells).
 */
const createGlyphAtlas = (glyphs: string, cellW: number, cellH: number, fontPx: number, color: string, dpr: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(cellW * glyphs.length * dpr);
  canvas.height = Math.ceil(cellH * dpr);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(dpr, dpr);
    ctx.font = `500 ${fontPx}px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    for (let i = 0; i < glyphs.length; i++) ctx.fillText(glyphs[i], i * cellW + cellW / 2, cellH / 2 + 0.5);
  }
  return {
    draw: (target: CanvasRenderingContext2D, index: number, x: number, y: number) => {
      target.drawImage(canvas, index * cellW * dpr, 0, cellW * dpr, cellH * dpr, x, y, cellW, cellH);
    },
  };
};

/** Magic UI-style flickering grid: small squares whose opacity flickers at random. */
export const flickeringGridScene: SceneFactory = (ctx, { width, height }, palette) => {
  const square = 3;
  const gap = 9;
  const cell = square + gap;
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const levels = 6;
  const maxOpacity = 0.55;
  const count = cols * rows;
  const values = new Uint8Array(count);
  for (let i = 0; i < count; i++) values[i] = Math.floor(Math.random() * levels);
  const styles = Array.from({ length: levels }, (_, level) => rgba(palette.accent, (level / (levels - 1)) * maxOpacity));
  let last = 0;
  return {
    fps: 20,
    draw: (time) => {
      const dt = last ? Math.min(0.25, (time - last) / 1000) : 0;
      last = time;
      const changes = Math.round(count * 0.3 * dt);
      for (let i = 0; i < changes; i++) values[(Math.random() * count) | 0] = (Math.random() * levels) | 0;
      ctx.clearRect(0, 0, width, height);
      for (let level = 1; level < levels; level++) {
        ctx.fillStyle = styles[level];
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          if (values[i] !== level) continue;
          ctx.rect((i % cols) * cell, ((i / cols) | 0) * cell, square, square);
        }
        ctx.fill();
      }
    },
  };
};

/** Sparse, slow-drifting specks that gently twinkle (after Magic UI Particles, minus the mouse). */
export const particlesScene: SceneFactory = (ctx, { width, height }, palette) => {
  const total = Math.min(90, Math.round((width * height) / 16000));
  const particles = Array.from({ length: total }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    r: 0.6 + Math.random() * 1.3,
    vx: (Math.random() - 0.5) * 6,
    vy: -2 - Math.random() * 6,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.35 + Math.random() * 0.55,
  }));
  let last = 0;
  return {
    fps: 30,
    draw: (time) => {
      const dt = last ? Math.min(0.25, (time - last) / 1000) : 0;
      last = time;
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y < -4) { p.y = height + 4; p.x = Math.random() * width; }
        if (p.x < -4) p.x = width + 4;
        else if (p.x > width + 4) p.x = -4;
        const twinkle = 0.65 + 0.35 * Math.sin(time / 1400 + p.phase);
        ctx.fillStyle = rgba(palette.accent, p.alpha * twinkle);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  };
};

/** Aceternity / Magic UI-inspired diagonal meteor streaks with soft glowing heads. */
export const meteorShowerScene: SceneFactory = (ctx, { width, height }, palette) => {
  const secondary = palette.secondary ?? palette.accent;
  const count = Math.max(10, Math.min(22, Math.round(width / 75)));
  const angle = Math.PI * 0.72; // diagonal down-left
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);

  const spawn = (scatter: boolean) => {
    const startX = Math.random() * (width + height * 0.6);
    const startY = scatter ? Math.random() * height : -40 - Math.random() * 160;
    return {
      x: startX,
      y: startY,
      length: 70 + Math.random() * 130,
      speed: 140 + Math.random() * 180,
      alpha: 0.25 + Math.random() * 0.5,
      color: Math.random() > 0.35 ? palette.accent : secondary,
      width: 1 + Math.random() * 0.9,
    };
  };

  const meteors = Array.from({ length: count }, () => spawn(true));
  let last = 0;

  return {
    fps: 30,
    draw: (time) => {
      const dt = last ? Math.min(0.25, (time - last) / 1000) : 0.016;
      last = time;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < meteors.length; i++) {
        const m = meteors[i];
        m.x += dx * m.speed * dt;
        m.y += dy * m.speed * dt;
        if (m.y - m.length > height + 40 || m.x + m.length < -40) {
          meteors[i] = spawn(false);
          continue;
        }
        const tailX = m.x - dx * m.length;
        const tailY = m.y - dy * m.length;
        const grad = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
        grad.addColorStop(0, rgba(m.color, m.alpha));
        grad.addColorStop(0.25, rgba(m.color, m.alpha * 0.45));
        grad.addColorStop(1, rgba(m.color, 0));

        ctx.strokeStyle = grad;
        ctx.lineWidth = m.width;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();

        ctx.fillStyle = rgba(m.color, Math.min(1, m.alpha + 0.25));
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.width * 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  };
};

/** Aceternity-inspired vertical light beams falling slowly and pulsing at the base. */
export const beamsScene: SceneFactory = (ctx, { width, height }, palette) => {
  const secondary = palette.secondary ?? palette.accent;
  const count = Math.max(8, Math.min(18, Math.round(width / 95)));
  const beams = Array.from({ length: count }, (_, idx) => ({
    x: ((idx + 0.5) / count) * width + (hash(idx, 3) - 0.5) * 40,
    y: -Math.random() * height,
    length: 110 + hash(idx, 11) * 190,
    speed: 65 + hash(idx, 19) * 110,
    width: 1.5 + hash(idx, 23) * 2.2,
    alpha: 0.2 + hash(idx, 31) * 0.4,
    color: idx % 2 === 0 ? palette.accent : secondary,
  }));
  let last = 0;

  return {
    fps: 30,
    draw: (time) => {
      const dt = last ? Math.min(0.25, (time - last) / 1000) : 0.016;
      last = time;
      ctx.clearRect(0, 0, width, height);

      for (const b of beams) {
        b.y += b.speed * dt;
        if (b.y - b.length > height + 20) {
          b.y = -30 - Math.random() * 140;
        }
        const top = b.y - b.length;
        const grad = ctx.createLinearGradient(b.x, top, b.x, b.y);
        grad.addColorStop(0, rgba(b.color, 0));
        grad.addColorStop(0.75, rgba(b.color, b.alpha * 0.65));
        grad.addColorStop(1, rgba(b.color, b.alpha));
        ctx.fillStyle = grad;
        ctx.fillRect(b.x - b.width / 2, top, b.width, b.length);
      }
    },
  };
};

/** Magic UI-inspired calm 3D deep-space star parallax field. */
export const warpStarsScene: SceneFactory = (ctx, { width, height }, palette) => {
  const secondary = palette.secondary ?? palette.accent;
  const count = Math.max(60, Math.min(130, Math.round((width * height) / 11000)));
  const cx = width / 2;
  const cy = height / 2;
  const maxDepth = Math.max(width, height);

  const stars = Array.from({ length: count }, (_, idx) => ({
    x: (Math.random() - 0.5) * width * 1.4,
    y: (Math.random() - 0.5) * height * 1.4,
    z: Math.random() * maxDepth + 1,
    color: idx % 3 === 0 ? secondary : palette.accent,
  }));
  let last = 0;

  return {
    fps: 30,
    draw: (time) => {
      const dt = last ? Math.min(0.25, (time - last) / 1000) : 0.016;
      last = time;
      ctx.clearRect(0, 0, width, height);
      const speed = 75 * dt;

      for (const s of stars) {
        const prevZ = s.z;
        s.z -= speed;
        if (s.z <= 2) {
          s.x = (Math.random() - 0.5) * width * 1.4;
          s.y = (Math.random() - 0.5) * height * 1.4;
          s.z = maxDepth;
          continue;
        }
        const scale = 280 / s.z;
        const px = cx + s.x * scale;
        const py = cy + s.y * scale;
        if (px < -10 || px > width + 10 || py < -10 || py > height + 10) {
          s.z = maxDepth;
          continue;
        }
        const prevScale = 280 / prevZ;
        const ox = cx + s.x * prevScale;
        const oy = cy + s.y * prevScale;
        const proximity = 1 - s.z / maxDepth;
        const alpha = Math.max(0.08, Math.min(0.85, proximity * 0.9));

        ctx.strokeStyle = rgba(s.color, alpha);
        ctx.lineWidth = Math.max(0.7, proximity * 2.1);
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(px, py);
        ctx.stroke();
      }
    },
  };
};

/** Flowing topographic sine ribbons inspired by shadcn / Aceternity wavy backgrounds. */
export const waveLinesScene: SceneFactory = (ctx, { width, height }, palette) => {
  const secondary = palette.secondary ?? palette.accent;
  const lines = 7;
  const step = Math.max(18, Math.round(width / 48));

  return {
    fps: 24,
    draw: (time) => {
      const t = time / 1000;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < lines; i++) {
        const ratio = i / (lines - 1);
        const baseY = height * (0.18 + ratio * 0.64);
        const amp = 16 + (i % 3) * 10;
        const freq = 0.0045 + i * 0.00055;
        const speed = 0.42 + i * 0.07;
        const color = i % 2 === 0 ? palette.accent : secondary;

        ctx.strokeStyle = rgba(color, 0.22 + (1 - Math.abs(ratio - 0.5) * 1.4) * 0.28);
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (let x = 0; x <= width + step; x += step) {
          const y = baseY
            + Math.sin(x * freq + t * speed + i) * amp
            + Math.cos(x * freq * 0.5 - t * speed * 0.6 + i * 1.7) * (amp * 0.45);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
  };
};

export const ASCII_RAMP = ' .:-=+*#%@';

/**
 * Slow-shifting density-ramp noise: each cell maps a few layered sine waves
 * onto ` .:-=+*#%@`. Only cells whose glyph changed are repainted.
 */
export const asciiFieldScene: SceneFactory = (ctx, { width, height, dpr }, palette) => {
  const cellW = 10;
  const cellH = 16;
  const cols = Math.ceil(width / cellW);
  const rows = Math.ceil(height / cellH);
  const atlas = createGlyphAtlas(ASCII_RAMP, cellW, cellH, 12, rgba(palette.accent, 1), dpr);
  const current = new Int8Array(cols * rows).fill(-1);
  const seedX = Math.random() * 1000;
  const seedY = Math.random() * 1000;
  return {
    fps: 12,
    draw: (time) => {
      const t = time / 1000;
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const x = col + seedX;
          const y = row * 1.6 + seedY;
          const v = Math.sin(x * 0.09 + t * 0.35) + Math.sin(y * 0.07 - t * 0.27) + Math.sin((x + y) * 0.045 + t * 0.18) + Math.sin(Math.hypot(x * 0.6, y) * 0.05 - t * 0.22);
          const index = Math.max(0, Math.min(ASCII_RAMP.length - 1, Math.floor(((v + 4) / 8) ** 1.6 * ASCII_RAMP.length)));
          const cellIndex = row * cols + col;
          if (current[cellIndex] === index) continue;
          current[cellIndex] = index;
          const px = col * cellW;
          const py = row * cellH;
          ctx.clearRect(px, py, cellW, cellH);
          if (index > 0) atlas.draw(ctx, index, px, py);
        }
      }
    },
  };
};

const RAIN_GLYPHS = '01<>/\\|=+*#{}[]:;';

/** Matrix-style falling columns, slow and sparse; trails fade with distance from the head. */
export const asciiRainScene: SceneFactory = (ctx, { width, height, dpr }, palette) => {
  const cellW = 14;
  const cellH = 18;
  const cols = Math.ceil(width / cellW);
  const rows = Math.ceil(height / cellH);
  const atlas = createGlyphAtlas(RAIN_GLYPHS, cellW, cellH, 13, rgba(palette.accent, 1), dpr);
  const drops = Array.from({ length: cols }, (_, col) => ({
    active: hash(col, 7) < 0.55,
    head: Math.random() * (rows + 20) - 20,
    speed: 2.5 + Math.random() * 4.5,
    trail: 8 + Math.floor(Math.random() * 14),
  }));
  let last = 0;
  return {
    fps: 24,
    draw: (time) => {
      const dt = last ? Math.min(0.25, (time - last) / 1000) : 0;
      last = time;
      const glyphShift = Math.floor(time / 900);
      ctx.clearRect(0, 0, width, height);
      for (let col = 0; col < cols; col++) {
        const drop = drops[col];
        if (!drop.active) continue;
        drop.head += drop.speed * dt;
        if (drop.head - drop.trail > rows) {
          drop.head = -Math.random() * 12;
          drop.speed = 2.5 + Math.random() * 4.5;
          drop.trail = 8 + Math.floor(Math.random() * 14);
        }
        const headRow = Math.floor(drop.head);
        for (let i = 0; i < drop.trail; i++) {
          const row = headRow - i;
          if (row < 0 || row >= rows) continue;
          ctx.globalAlpha = i === 0 ? 1 : 0.75 * (1 - i / drop.trail);
          const glyph = Math.floor(hash(col, row, glyphShift + (i === 0 ? headRow : 0)) * RAIN_GLYPHS.length);
          atlas.draw(ctx, glyph, col * cellW, row * cellH);
        }
      }
      ctx.globalAlpha = 1;
    },
  };
};

export const CANVAS_SCENES = {
  'flickering-grid': flickeringGridScene,
  particles: particlesScene,
  'meteor-shower': meteorShowerScene,
  beams: beamsScene,
  'warp-stars': warpStarsScene,
  'wave-lines': waveLinesScene,
  'ascii-field': asciiFieldScene,
  'ascii-rain': asciiRainScene,
} as const;

export type CanvasSceneId = keyof typeof CANVAS_SCENES;

/** Parses `rgb(r, g, b)` / `rgba(r, g, b, a)` / `rgb(r g b)` as returned by getComputedStyle. */
export const parseRgb = (value: string, fallback: [number, number, number] = [128, 128, 128]): [number, number, number] => {
  const match = value.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : fallback;
};
