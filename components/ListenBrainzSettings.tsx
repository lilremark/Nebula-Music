import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Radio, RefreshCw, Unplug } from 'lucide-react';
import { useStore } from '../context/Store';
import { usePlatform } from '../platform/PlatformContext';
import { SettingPanel, ToggleRow } from './ui';
import {
  clearListenBrainzToken,
  DEFAULT_LISTENBRAINZ_SETTINGS,
  DEFAULT_LISTENBRAINZ_URL,
  flushPendingListens,
  getListenCount,
  loadListenBrainzToken,
  loadPendingListens,
  normalizeListenBrainzServerUrl,
  saveListenBrainzToken,
  validateListenBrainzToken,
} from '../services/listenBrainzService';

export const ListenBrainzSettings: React.FC = () => {
  const { settings, updateSettings, isDemoMode } = useStore();
  const platform = usePlatform();
  const lb = settings.listenBrainz ?? DEFAULT_LISTENBRAINZ_SETTINGS;

  const [tokenInput, setTokenInput] = useState('');
  const [hasSavedToken, setHasSavedToken] = useState(false);
  const [serverInput, setServerInput] = useState(lb.serverUrl || DEFAULT_LISTENBRAINZ_URL);
  const [status, setStatus] = useState<'idle' | 'verifying' | 'connected' | 'error'>('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [listenCount, setListenCount] = useState<number | null>(null);
  const [pendingCount, setPendingCount] = useState<number>(() => loadPendingListens().length);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setServerInput(lb.serverUrl || DEFAULT_LISTENBRAINZ_URL);
    void loadListenBrainzToken(platform).then(saved => {
      if (cancelled) return;
      setHasSavedToken(Boolean(saved));
      if (saved && lb.username) {
        setStatus('connected');
        void getListenCount(lb.username, lb.serverUrl).then(count => {
          if (!cancelled) setListenCount(count);
        });
      }
    });
    setPendingCount(loadPendingListens().length);
    return () => { cancelled = true; };
  }, [platform, lb.username, lb.serverUrl]);

  const patch = (next: Partial<typeof lb>) => {
    updateSettings({ listenBrainz: { ...lb, ...next } });
  };

  const handleConnect = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanedServer = normalizeListenBrainzServerUrl(serverInput);
    const candidateToken = tokenInput.trim() || (await loadListenBrainzToken(platform)) || '';
    if (!candidateToken) {
      setStatus('error');
      setStatusMessage('Paste your ListenBrainz user token to connect.');
      return;
    }

    setStatus('verifying');
    setStatusMessage('Verifying token with ListenBrainz…');
    const result = await validateListenBrainzToken(candidateToken, cleanedServer);
    if (!result.valid || !result.userName) {
      setStatus('error');
      setStatusMessage(result.message || 'Token validation failed.');
      return;
    }

    await saveListenBrainzToken(platform, candidateToken);
    setHasSavedToken(true);
    setTokenInput('');
    patch({
      enabled: true,
      username: result.userName,
      serverUrl: cleanedServer,
    });
    setStatus('connected');
    setStatusMessage(`Connected as ${result.userName}.`);
    const count = await getListenCount(result.userName, cleanedServer);
    setListenCount(count);
  };

  const handleDisconnect = async () => {
    await clearListenBrainzToken(platform);
    setHasSavedToken(false);
    setTokenInput('');
    setListenCount(null);
    setStatus('idle');
    setStatusMessage('Disconnected from ListenBrainz.');
    patch({ enabled: false, username: '' });
  };

  const handleSyncQueue = async () => {
    const token = await loadListenBrainzToken(platform);
    if (!token) return;
    setSyncing(true);
    const res = await flushPendingListens(token, lb.serverUrl);
    setPendingCount(res.remaining);
    setSyncing(false);
    if (res.flushed > 0) {
      setStatusMessage(`Synced ${res.flushed} queued ${res.flushed === 1 ? 'listen' : 'listens'}.`);
    } else if (res.error) {
      setStatusMessage(res.error);
    }
  };

  const openTokenPage = () => {
    const url = 'https://listenbrainz.org/settings/';
    if (platform?.openExternal) void platform.openExternal(url);
    else window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <SettingPanel
      icon={Radio}
      title="ListenBrainz"
      description="Native scrobbling, Now Playing updates, and Weekly Exploration mixes from ListenBrainz."
    >
      <ToggleRow
        label="Enable ListenBrainz scrobbling"
        description={isDemoMode ? 'Disabled while Demo Mode is active.' : 'Submit completed listens automatically and queue them offline when disconnected.'}
        checked={lb.enabled}
        disabled={isDemoMode || !hasSavedToken}
        onChange={enabled => patch({ enabled })}
      />

      <form onSubmit={handleConnect} className="nebula-setting-block space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="nebula-setting-label flex flex-wrap items-center gap-2">
              Account & Token
              {hasSavedToken && lb.username && (
                <span className="nebula-setting-badge bg-emerald-700 text-white inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                  {lb.username}
                  {listenCount !== null ? ` · ${listenCount.toLocaleString()} listens` : ''}
                </span>
              )}
            </span>
            <p className="nebula-setting-desc">
              {platform?.info.kind === 'desktop'
                ? 'Stored in your OS encrypted vault.'
                : 'Stored locally in this browser.'}
            </p>
          </div>
          <button type="button" onClick={openTokenPage} className="nebula-control-button" data-variant="quiet">
            <ExternalLink aria-hidden="true" />
            Get token
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5 text-xs">
            <span className="text-neutral-600 dark:text-white/65 font-medium">User token</span>
            <input
              type="password"
              value={tokenInput}
              onChange={e => setTokenInput(e.target.value)}
              placeholder={hasSavedToken ? '•••••••••••••••• (saved — paste to replace)' : 'Paste your ListenBrainz user token'}
              className="nebula-control-input"
              autoComplete="off"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs">
            <span className="text-neutral-600 dark:text-white/65 font-medium">API server URL</span>
            <input
              type="url"
              value={serverInput}
              onChange={e => setServerInput(e.target.value)}
              placeholder={DEFAULT_LISTENBRAINZ_URL}
              className="nebula-control-input"
            />
          </label>
        </div>

        <div className="nebula-setting-actions">
          <button
            type="submit"
            disabled={status === 'verifying'}
            className="nebula-control-button"
            data-variant="primary"
          >
            {status === 'verifying' ? <RefreshCw className="animate-spin" aria-hidden="true" /> : null}
            {hasSavedToken ? 'Verify & Update' : 'Verify & Connect'}
          </button>
          {hasSavedToken && (
            <button
              type="button"
              onClick={() => void handleDisconnect()}
              className="nebula-control-button"
              data-variant="danger"
            >
              <Unplug aria-hidden="true" />
              Disconnect
            </button>
          )}
        </div>

        {statusMessage && (
          <p
            role="status"
            className="nebula-setting-hint"
            data-tone={status === 'error' ? 'error' : undefined}
          >
            {statusMessage}
          </p>
        )}
      </form>

      <ToggleRow
        label="Submit Now Playing"
        description="Publish the active track to your ListenBrainz profile as soon as playback starts."
        checked={lb.scrobbleNowPlaying}
        disabled={!lb.enabled || !hasSavedToken}
        onChange={scrobbleNowPlaying => patch({ scrobbleNowPlaying })}
      />

      <ToggleRow
        label="Show ListenBrainz mixes in Browse"
        description="Pull Weekly Exploration and Created-For playlists and match them to songs on your music server."
        checked={lb.useRecommendations}
        disabled={!lb.enabled || !hasSavedToken}
        onChange={useRecommendations => patch({ useRecommendations })}
      />

      {pendingCount > 0 && (
        <div className="nebula-setting-row">
          <span className="nebula-setting-copy">
            <span className="nebula-setting-label">Offline scrobble queue</span>
            <span className="nebula-setting-desc">
              {pendingCount} {pendingCount === 1 ? 'listen is' : 'listens are'} waiting to sync to ListenBrainz.
            </span>
          </span>
          <div className="nebula-setting-control">
            <button
              type="button"
              disabled={syncing || !hasSavedToken}
              onClick={() => void handleSyncQueue()}
              className="nebula-control-button"
            >
              <RefreshCw className={syncing ? 'animate-spin' : ''} aria-hidden="true" />
              Sync now
            </button>
          </div>
        </div>
      )}
    </SettingPanel>
  );
};
