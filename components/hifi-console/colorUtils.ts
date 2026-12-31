/**
 * Color helpers that turn Nebula's adaptive album colors into calibrated
 * Hi-Fi Console surface washes, borders, and guaranteed-contrast button ink.
 */

export interface HiFiPalette {
  accent: string;
  accentInk: string;
  accentSoft: string;
  accentBorder: string;
  washPrimary: string;
  washSecondary: string;
  ringGlow: string;
}

const DEFAULT_ACCENT = '#e59a74';

const parseHex = (hex: string): [number, number, number] | null => {
  const clean = hex.trim().replace('#', '');
  const norm =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(norm)) return null;
  return [
    parseInt(norm.slice(0, 2), 16),
    parseInt(norm.slice(2, 4), 16),
    parseInt(norm.slice(4, 6), 16),
  ];
};

const clamp = (v: number, min = 0, max = 255) => Math.max(min, Math.min(max, Math.round(v)));

const toHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((v) => clamp(v).toString(16).padStart(2, '0')).join('')}`;

const relativeLuminance = (r: number, g: number, b: number) => {
  const [rs, gs, bs] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
};

/**
 * Ensures the extracted accent is luminous enough against dark obsidian panels
 * while still preserving the album's hue. Falls back to warm studio copper when
 * the color is near-monochrome white/black.
 */
export const deriveHiFiPalette = (primary?: string, secondary?: string): HiFiPalette => {
  const parsed = primary ? parseHex(primary) : null;
  const parsedSec = secondary ? parseHex(secondary) : null;

  let rgb: [number, number, number];
  if (!parsed) {
    rgb = parseHex(DEFAULT_ACCENT)!;
  } else {
    const [r, g, b] = parsed;
    const spread = Math.max(r, g, b) - Math.min(r, g, b);
    // Pure white or dull gray default -> use refined warm studio copper
    if (spread < 14 && (r > 235 || r < 30)) {
      rgb = parseHex(DEFAULT_ACCENT)!;
    } else {
      // Lift overly dark accents so pills and active indicators pop cleanly
      const lum = relativeLuminance(r, g, b);
      if (lum < 0.24) {
        const boost = 1.45;
        rgb = [clamp(r * boost + 38), clamp(g * boost + 38), clamp(b * boost + 38)];
      } else {
        rgb = [r, g, b];
      }
    }
  }

  const [r, g, b] = rgb;
  const secRgb: [number, number, number] = parsedSec
    ? parsedSec
    : [clamp(r * 0.58), clamp(g * 0.52), clamp(b * 0.62)];

  const accent = toHex(r, g, b);
  const accentInk = relativeLuminance(r, g, b) > 0.34 ? '#120c0a' : '#f8f7f4';

  return {
    accent,
    accentInk,
    accentSoft: `rgba(${r}, ${g}, ${b}, 0.14)`,
    accentBorder: `rgba(${r}, ${g}, ${b}, 0.34)`,
    washPrimary: `rgba(${clamp(r * 0.72)}, ${clamp(g * 0.48)}, ${clamp(b * 0.52)}, 0.62)`,
    washSecondary: `rgba(${clamp(secRgb[0] * 0.55)}, ${clamp(secRgb[1] * 0.45)}, ${clamp(secRgb[2] * 0.58)}, 0.46)`,
    ringGlow: `rgba(${r}, ${g}, ${b}, 0.36)`,
  };
};

export const formatDurationClock = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

export const formatQueueRemaining = (totalSeconds: number): string => {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0m';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.max(1, Math.round((totalSeconds % 3600) / 60));
  const finish = new Date(Date.now() + totalSeconds * 1000);
  const finishStr = finish.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return hrs > 0 ? `${hrs}h ${mins}m → ${finishStr}` : `${mins}m → ${finishStr}`;
};
