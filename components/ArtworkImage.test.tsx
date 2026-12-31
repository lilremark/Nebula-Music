/** @vitest-environment jsdom */

import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ArtworkImage } from './ArtworkImage';

const mockProxy = vi.fn((url: string) => `app://nebula/proxy?u=${encodeURIComponent(url)}`);
let currentPlatform: { proxyImageUrl?: (url: string) => string } | null = null;

vi.mock('../platform/PlatformContext', () => ({
  usePlatform: () => currentPlatform,
}));

describe('ArtworkImage', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('renders a direct img with no-referrer and retries through desktop proxy on error', async () => {
    currentPlatform = { proxyImageUrl: mockProxy };
    await act(async () => {
      root.render(<ArtworkImage src="https://music.example/cover.jpg" alt="Album Cover" />);
    });

    const img = container.querySelector('img') as HTMLImageElement;
    expect(img).not.toBeNull();
    expect(img.getAttribute('src')).toBe('https://music.example/cover.jpg');
    expect(img.getAttribute('referrerpolicy')).toBe('no-referrer');

    await act(async () => {
      img.dispatchEvent(new Event('error'));
    });

    expect(img.getAttribute('src')).toBe(
      `app://nebula/proxy?u=${encodeURIComponent('https://music.example/cover.jpg')}`,
    );
  });

  it('walks fallbackSrc and shows fallback icon when all candidates fail', async () => {
    currentPlatform = null;
    const onFinalError = vi.fn();
    await act(async () => {
      root.render(
        <ArtworkImage
          src="https://music.example/missing-artist.jpg"
          fallbackSrc="https://music.example/album-fallback.jpg"
          fallbackIcon="artist"
          onFinalError={onFinalError}
        />,
      );
    });

    const img = container.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('https://music.example/missing-artist.jpg');

    await act(async () => {
      img.dispatchEvent(new Event('error'));
    });
    expect(img.getAttribute('src')).toBe('https://music.example/album-fallback.jpg');

    await act(async () => {
      img.dispatchEvent(new Event('error'));
    });
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[data-nebula-artwork-fallback]')).not.toBeNull();
    expect(onFinalError).toHaveBeenCalledTimes(1);
  });

  it('renders fallback immediately when src is empty', async () => {
    currentPlatform = null;
    await act(async () => {
      root.render(<ArtworkImage src="" fallbackIcon="playlist" />);
    });
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[data-nebula-artwork-fallback]')).not.toBeNull();
  });
});
