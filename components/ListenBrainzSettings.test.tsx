/** @vitest-environment jsdom */

import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ListenBrainzSettings } from './ListenBrainzSettings';
import { DEFAULT_LISTENBRAINZ_SETTINGS } from '../services/listenBrainzService';

const mockUpdateSettings = vi.fn();
const mockGetSecret = vi.fn(async () => null as string | null);
const mockSetSecret = vi.fn(async () => {});
const mockClearSecret = vi.fn(async () => {});

vi.mock('../context/Store', () => ({
  useStore: () => ({
    settings: { listenBrainz: { ...DEFAULT_LISTENBRAINZ_SETTINGS } },
    updateSettings: mockUpdateSettings,
    isDemoMode: false,
  }),
}));

vi.mock('../platform/PlatformContext', () => ({
  usePlatform: () => ({
    info: { kind: 'desktop', os: 'win32', appName: 'Nebula', appVersion: '3.0.2' },
    vault: {
      getSecret: mockGetSecret,
      setSecret: mockSetSecret,
      clearSecret: mockClearSecret,
    },
    openExternal: vi.fn(async () => true),
  }),
}));

describe('ListenBrainzSettings', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mockUpdateSettings.mockReset();
    mockGetSecret.mockResolvedValue(null);
    mockSetSecret.mockReset();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.unstubAllGlobals();
  });

  it('validates and saves token to OS vault and updates ListenBrainz settings', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ valid: true, user_name: 'alice' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ payload: { count: 420 } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => {
      root.render(<ListenBrainzSettings />);
    });

    const tokenInput = container.querySelector('input[type="password"]') as HTMLInputElement;
    const form = container.querySelector('form') as HTMLFormElement;
    expect(tokenInput).not.toBeNull();

    await act(async () => {
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
      nativeSetter.call(tokenInput, 'lb-token-xyz');
      tokenInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(mockSetSecret).toHaveBeenCalledWith('listenbrainz_user_token', 'lb-token-xyz');
    expect(mockUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({
      listenBrainz: expect.objectContaining({
        enabled: true,
        username: 'alice',
      }),
    }));
  });
});
