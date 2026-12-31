/** @vitest-environment jsdom */

import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ISong } from '../types';
import { PlaylistImportModal } from './PlaylistImportModal';

const mockSongs: ISong[] = [
  { id: 'song-1', title: 'Instant Crush', artist: 'Daft Punk', album: 'Random Access Memories', duration: 337 },
  { id: 'song-2', title: 'Midnight City', artist: 'M83', album: "Hurry Up, We're Dreaming", duration: 243 },
];

const mockImportPlaylist = vi.fn(async (name: string, songs: ISong[]) => ({
  id: 'pl-imported',
  name,
  songCount: songs.length,
  duration: 580,
  created: new Date().toISOString(),
  songs,
}));
const mockSetView = vi.fn();
const mockSearchSongs = vi.fn(async (query: string) => {
  const q = query.toLowerCase();
  return mockSongs.filter(s =>
    s.title.toLowerCase().includes(q)
    || s.artist.toLowerCase().includes(q)
    || `${s.title} ${s.artist}`.toLowerCase().includes(q),
  );
});

vi.mock('../context/Store', () => ({
  useStore: () => ({
    service: {
      searchSongs: mockSearchSongs,
      getCoverArtUrl: () => '',
    },
    importPlaylist: mockImportPlaylist,
    setView: mockSetView,
    credentials: { serverUrl: 'https://music.example', username: 'u', token: 't', salt: 's' },
    isDemoMode: false,
  }),
}));

vi.mock('../platform/PlatformContext', () => ({
  usePlatform: () => ({
    info: { kind: 'web', os: 'web', appName: null, appVersion: null },
  }),
}));

describe('PlaylistImportModal', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mockImportPlaylist.mockClear();
    mockSetView.mockClear();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('matches pasted tracks against local library and imports them', async () => {
    const onClose = vi.fn();
    await act(async () => {
      root.render(<PlaylistImportModal onClose={onClose} />);
    });

    // Switch to Paste List tab
    const pasteTab = Array.from(document.querySelectorAll('[role="tab"]')).find(b => b.textContent?.includes('Paste List')) as HTMLButtonElement;
    expect(pasteTab).toBeTruthy();
    await act(async () => {
      pasteTab.click();
    });

    const textarea = document.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')!.set!;
      setter.call(textarea, 'Daft Punk - Instant Crush\nM83 - Midnight City');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const form = textarea.closest('form') as HTMLFormElement;
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    // Wait a microtask tick for async matching to settle
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20));
    });

    const importBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Import 2 tracks')) as HTMLButtonElement;
    expect(importBtn).toBeTruthy();

    await act(async () => {
      importBtn.click();
    });

    expect(mockImportPlaylist).toHaveBeenCalledWith(
      'Imported Playlist',
      expect.arrayContaining([
        expect.objectContaining({ id: 'song-1' }),
        expect.objectContaining({ id: 'song-2' }),
      ]),
      true,
    );
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockSetView).toHaveBeenCalledWith('PLAYLIST_DETAIL', 'pl-imported');
  });
});
