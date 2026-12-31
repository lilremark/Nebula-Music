/** @vitest-environment jsdom */

import { describe, expect, it, vi } from 'vitest';
import { BACKGROUND_OPTIONS } from '../../constants/appearance';
import { CANVAS_SCENES, parseRgb } from './canvasScenes';

const makeMockCtx = () => {
  const gradient = { addColorStop: vi.fn() };
  return {
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    arc: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    drawImage: vi.fn(),
    scale: vi.fn(),
    fillText: vi.fn(),
    createLinearGradient: vi.fn(() => gradient),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  } as unknown as CanvasRenderingContext2D;
};

describe('CANVAS_SCENES', () => {
  it('matches every canvas-flagged background option in appearance registry', () => {
    const registryCanvasIds = BACKGROUND_OPTIONS.filter(b => b.canvas).map(b => b.id).sort();
    expect(Object.keys(CANVAS_SCENES).sort()).toEqual(registryCanvasIds);
  });

  it('builds and renders multiple frames without throwing for every scene', () => {
    const palette = {
      accent: [120, 180, 255] as [number, number, number],
      ink: [230, 230, 230] as [number, number, number],
      secondary: [240, 120, 200] as [number, number, number],
    };
    const size = { width: 640, height: 360, dpr: 1 };

    for (const [id, factory] of Object.entries(CANVAS_SCENES)) {
      const ctx = makeMockCtx();
      const scene = factory(ctx, size, palette);
      expect(scene.fps, id).toBeGreaterThan(0);
      expect(scene.fps, id).toBeLessThanOrEqual(30);
      expect(() => {
        scene.draw(0);
        scene.draw(500);
        scene.draw(1250);
      }).not.toThrow();
    }
  });

  it('parses rgb and rgba strings with fallback', () => {
    expect(parseRgb('rgb(10, 20, 30)')).toEqual([10, 20, 30]);
    expect(parseRgb('rgba(10, 20, 30, 0.5)')).toEqual([10, 20, 30]);
    expect(parseRgb('invalid', [1, 2, 3])).toEqual([1, 2, 3]);
  });
});
