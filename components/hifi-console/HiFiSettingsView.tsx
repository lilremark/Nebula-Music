import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Cable,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  ExternalLink,
  Headphones,
  Keyboard,
  Layout,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Unplug,
  Volume2,
  X,
} from 'lucide-react';
import { useStore } from '@/context/Store';
import { useTheme } from '@/context/ThemeContext';
import { usePlatform } from '@/platform/PlatformContext';
import { isLocalDjPlatform } from '@/platform/aiDjAvailability';
import { useCrashReporting } from '@/hooks/useCrashReporting';
import { isInsecureHttpUrl, useInsecureHttpSetting } from '@/hooks/useInsecureHttpSetting';
import { useStreamDeckBridge } from '@/context/StreamDeckBridgeContext';
import { CrashReportsDisclosure } from '@/components/CrashReportsDisclosure';
import { getUpdateAction } from '@/components/updateAction';
import { Switch } from '@/components/shadcn/switch';
import { Slider } from '@/components/shadcn/slider';
import { Input } from '@/components/shadcn/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/shadcn/dropdown-menu';
import { EQ_BAND_LABELS, EQ_PRESETS, EQ_PRESET_LABELS } from '@/constants/eqPresets';
import { getAutoEqPreampDb } from '@/services/eqPreamp';
import {
  AutoEqIndexEntry,
  fetchAutoEqIndex,
  fetchAutoEqProfile,
  getCachedAutoEqIndexInfo,
  searchAutoEqProfiles,
} from '@/services/autoEqService';
import {
  BACKGROUND_OPTIONS,
  FONT_OPTIONS,
  THEME_PRESETS,
  getBackgroundOption,
  getFontOption,
  getFontPreviewStylesheetUrl,
  getThemePreset,
} from '@/constants/appearance';
import { ensureStylesheet } from '@/theme/applyAppearance';
import { STREAM_DECK_DEFAULT_PORT } from '@/services/streamDeckProtocol';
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
} from '@/services/listenBrainzService';
import type { UpdaterState } from '@/electron/updater';
import type { DjLocalSettings } from '@/playback/djTypes';
import type { ReplayGainSettings } from '@/types';

type SettingsTabId =
  | 'connection'
  | 'sound'
  | 'appearance'
  | 'shortcuts'
  | 'integrations'
  | 'ai-dj'
  | 'desktop';

const TAB_DOM_IDS: Record<SettingsTabId, string> = {
  connection: 'settings-server-connection-tab',
  sound: 'settings-equalizer-tab',
  appearance: 'settings-appearance-tab',
  shortcuts: 'settings-shortcuts-tab',
  integrations: 'settings-stream-deck-tab',
  'ai-dj': 'settings-ai-dj-tab',
  desktop: 'settings-desktop-integration-tab',
};

const EQ_BAND_KEYS = ['32', '64', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'] as const;

const SHORTCUT_KEY_NAMES: Record<string, string> = {
  ' ': 'Space',
  Spacebar: 'Space',
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Escape: 'Esc',
  Enter: 'Enter',
  Backspace: '⌫',
  Delete: 'Del',
  Tab: 'Tab',
};

const formatShortcutKey = (key: string) => {
  if (SHORTCUT_KEY_NAMES[key]) return SHORTCUT_KEY_NAMES[key];
  if (key.length === 1) return key.toUpperCase();
  return key.replace(/([a-z])([A-Z0-9])/g, '$1 $2');
};

const sentenceCase = (val: string) =>
  val.charAt(0).toUpperCase() + val.slice(1).toLowerCase();

/* -------------------------------------------------------------------------- */
/* Reusable Hi-Fi Settings Primitives                                         */
/* -------------------------------------------------------------------------- */

const SectionCard: React.FC<{
  icon: React.ElementType;
  title: string;
  description?: string;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}> = ({ icon: Icon, title, description, badge, action, children }) => (
  <section className="hifi-well overflow-hidden rounded-2xl">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hf-border)] px-5 py-4">
      <div className="flex min-w-0 items-center gap-3">
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
          style={{
            background: 'var(--hf-accent-soft)',
            borderColor: 'var(--hf-accent-border)',
            color: 'var(--hf-accent)',
          }}
        >
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[14.5px] font-bold tracking-[-0.015em] text-[var(--hf-text)]">
              {title}
            </h2>
            {badge}
          </div>
          {description && (
            <p className="mt-0.5 text-[12px] text-[var(--hf-text-muted)]">{description}</p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
    <div className="divide-y divide-[var(--hf-border)]">{children}</div>
  </section>
);

const SettingRow: React.FC<{
  label: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
}> = ({ label, description, children }) => (
  <div className="flex flex-col justify-between gap-3 px-5 py-3.5 sm:flex-row sm:items-center">
    <div className="min-w-0 flex-1 pr-2">
      <div className="text-[13px] font-semibold text-[var(--hf-text)]">{label}</div>
      {description && (
        <div className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--hf-text-muted)]">
          {description}
        </div>
      )}
    </div>
    <div className="flex shrink-0 items-center gap-2">{children}</div>
  </div>
);

const SegmentedPill: React.FC<{
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  options: { value: string; label: string; icon?: React.ElementType }[];
}> = ({ value, onChange, disabled, options }) => (
  <div
    className={`inline-flex items-center rounded-lg border border-[var(--hf-border)] bg-[var(--hf-stage)] p-0.5 ${
      disabled ? 'pointer-events-none opacity-45' : ''
    }`}
  >
    {options.map((opt) => {
      const Icon = opt.icon;
      const active = value === opt.value;
      return (
        <button
          key={opt.value}
          type="button"
          disabled={disabled}
          onClick={() => onChange(opt.value)}
          className={`inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-[12px] font-semibold transition-colors ${
            active
              ? 'bg-[var(--hf-accent)] text-[var(--hf-accent-ink)] shadow-xs'
              : 'text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]'
          }`}
        >
          {Icon && <Icon className="h-3.5 w-3.5" />}
          {opt.label}
        </button>
      );
    })}
  </div>
);

const HiFiSelect: React.FC<{
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  options: { value: string; label: string; fontFamily?: string }[];
  className?: string;
}> = ({ value, onChange, disabled, options, className = 'min-w-[170px]' }) => {
  const current = options.find((o) => o.value === value) ?? options[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <button
          type="button"
          disabled={disabled}
          className={`inline-flex h-9 items-center justify-between gap-2 rounded-lg border border-[var(--hf-border)] bg-[var(--hf-stage)] px-3 text-[12.5px] font-medium text-[var(--hf-text)] transition-colors hover:border-[var(--hf-border-strong)] disabled:opacity-45 ${className}`}
        >
          <span className="truncate" style={current?.fontFamily ? { fontFamily: current.fontFamily } : undefined}>
            {current?.label}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--hf-text-muted)]" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="hifi-popover max-h-64 min-w-[190px] overflow-y-auto rounded-xl p-1 shadow-xl"
      >
        {options.map((opt) => {
          const selected = opt.value === value;
          return (
            <DropdownMenuItem
              key={opt.value}
              onClick={() => onChange(opt.value)}
              className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[12.5px] focus:bg-[var(--hf-hover)]"
              style={opt.fontFamily ? { fontFamily: opt.fontFamily } : undefined}
            >
              <span className="truncate">{opt.label}</span>
              {selected && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--hf-accent)' }} />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/* -------------------------------------------------------------------------- */
/* ListenBrainz Native Panel                                                  */
/* -------------------------------------------------------------------------- */

const HiFiListenBrainzCard: React.FC = () => {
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
    void loadListenBrainzToken(platform).then((saved) => {
      if (cancelled) return;
      setHasSavedToken(Boolean(saved));
      if (saved && lb.username) {
        setStatus('connected');
        void getListenCount(lb.username, lb.serverUrl).then((count) => {
          if (!cancelled) setListenCount(count);
        });
      }
    });
    setPendingCount(loadPendingListens().length);
    return () => {
      cancelled = true;
    };
  }, [platform, lb.username, lb.serverUrl]);

  const patch = (next: Partial<typeof lb>) => {
    updateSettings({ listenBrainz: { ...lb, ...next } });
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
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
    patch({ enabled: true, username: result.userName, serverUrl: cleanedServer });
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
    <SectionCard
      icon={Radio}
      title="ListenBrainz"
      badge={
        hasSavedToken && lb.username ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-3 w-3" />
            {lb.username}
            {listenCount !== null ? ` · ${listenCount.toLocaleString()}` : ''}
          </span>
        ) : undefined
      }
      action={
        <button
          type="button"
          onClick={openTokenPage}
          className="hifi-cta-secondary h-8 px-3 text-[12px]"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Get Token
        </button>
      }
    >
      <SettingRow
        label="Enable scrobbling"
        description={isDemoMode ? 'Disabled in Demo Mode.' : undefined}
      >
        <Switch
          checked={lb.enabled}
          disabled={isDemoMode || !hasSavedToken}
          onCheckedChange={(enabled) => patch({ enabled })}
          aria-label="Enable ListenBrainz scrobbling"
        />
      </SettingRow>

      <form onSubmit={handleConnect} className="space-y-4 px-5 py-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[11.5px] font-semibold text-[var(--hf-text-muted)]">
              User Token
            </label>
            <Input
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder={hasSavedToken ? 'Saved — paste to replace' : 'Paste ListenBrainz token'}
              autoComplete="off"
              className="h-9 rounded-lg border-[var(--hf-border)] bg-[var(--hf-stage)] text-[13px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[11.5px] font-semibold text-[var(--hf-text-muted)]">
              API Server URL
            </label>
            <Input
              type="url"
              value={serverInput}
              onChange={(e) => setServerInput(e.target.value)}
              placeholder={DEFAULT_LISTENBRAINZ_URL}
              className="h-9 rounded-lg border-[var(--hf-border)] bg-[var(--hf-stage)] text-[13px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`text-[12px] font-medium ${
              status === 'error'
                ? 'text-red-500'
                : status === 'connected'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-[var(--hf-text-muted)]'
            }`}
          >
            {statusMessage}
          </span>
          <div className="flex items-center gap-2">
            {hasSavedToken && (
              <button
                type="button"
                onClick={() => void handleDisconnect()}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-3.5 text-[12px] font-semibold text-red-500 transition-colors hover:bg-red-500/20"
              >
                <Unplug className="h-3.5 w-3.5" />
                Disconnect
              </button>
            )}
            <button
              type="submit"
              disabled={status === 'verifying'}
              className="hifi-cta-primary h-8 px-4 text-[12px]"
            >
              {status === 'verifying' && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              {hasSavedToken ? 'Verify & Update' : 'Verify & Connect'}
            </button>
          </div>
        </div>
      </form>

      <SettingRow label="Submit Now Playing">
        <Switch
          checked={lb.scrobbleNowPlaying}
          disabled={!lb.enabled || !hasSavedToken}
          onCheckedChange={(scrobbleNowPlaying) => patch({ scrobbleNowPlaying })}
        />
      </SettingRow>

      <SettingRow label="Show ListenBrainz Mixes in Browse">
        <Switch
          checked={lb.useRecommendations}
          disabled={!lb.enabled || !hasSavedToken}
          onCheckedChange={(useRecommendations) => patch({ useRecommendations })}
        />
      </SettingRow>

      {pendingCount > 0 && (
        <SettingRow
          label="Offline Scrobble Queue"
          description={`${pendingCount} ${pendingCount === 1 ? 'listen' : 'listens'} waiting to sync.`}
        >
          <button
            type="button"
            disabled={syncing || !hasSavedToken}
            onClick={() => void handleSyncQueue()}
            className="hifi-cta-secondary h-8 px-3.5 text-[12px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            Sync Now
          </button>
        </SettingRow>
      )}
    </SectionCard>
  );
};

/* -------------------------------------------------------------------------- */
/* AI DJ Native Panel                                                         */
/* -------------------------------------------------------------------------- */

const HiFiAiDjSettingsCard: React.FC = () => {
  const { dj } = useStore();
  const platform = usePlatform();
  const { readiness, modelStatus } = dj;
  const desktopAvailable = Boolean(platform?.aiDj);
  const downloading = modelStatus?.phase === 'downloading' || modelStatus?.phase === 'installing';
  const preferencesDisabled = !desktopAvailable || dj.state.active;

  const [error, setError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const save = (patch: Partial<DjLocalSettings>) => {
    setError('');
    void dj.saveConfig(patch).catch((err) => setError(String(err)));
  };

  const progressPct =
    downloading && modelStatus?.total
      ? Math.round(((modelStatus.received || 0) / modelStatus.total) * 100)
      : 0;

  return (
    <SectionCard
      icon={Sparkles}
      title="AI DJ Engine"
      badge={
        readiness?.ready ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
            Ready
          </span>
        ) : undefined
      }
      action={
        desktopAvailable ? (
          <button
            type="button"
            disabled={!downloading && dj.state.active}
            onClick={() => {
              setError('');
              void (downloading
                ? platform!.aiDj!.cancelDownload()
                : platform!.aiDj!.downloadModels()
              ).catch((err) => setError(String(err)));
            }}
            className={downloading ? 'hifi-cta-secondary h-8 px-3.5 text-[12px]' : 'hifi-cta-primary h-8 px-4 text-[12px]'}
          >
            {!downloading && <Download className="h-3.5 w-3.5" />}
            {downloading
              ? 'Cancel Download'
              : readiness?.ready
                ? 'Repair Models'
                : modelStatus?.phase === 'error'
                  ? 'Retry Download'
                  : 'Download Models'}
          </button>
        ) : undefined
      }
    >
      <div className="px-5 py-4">
        <div className="rounded-xl border border-[var(--hf-border)] bg-[var(--hf-stage)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[13px] font-semibold text-[var(--hf-text)]">
                SmolLM3-3B + Kokoro Voices · 2.01 GB
              </div>
              <p className="mt-0.5 text-[11.5px] text-[var(--hf-text-muted)]">
                {!desktopAvailable
                  ? 'AI DJ requires the Windows desktop app.'
                  : !readiness
                    ? 'Checking local models…'
                    : readiness.ready
                      ? 'Runs 100% locally on your machine — no API key required.'
                      : readiness.error}
              </p>
            </div>
          </div>

          {downloading && (
            <div className="mt-3">
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--hf-hover)]">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${progressPct}%`, background: 'var(--hf-accent)' }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--hf-text-muted)]">
                <span>
                  {modelStatus?.phase === 'installing'
                    ? 'Installing and verifying…'
                    : `${progressPct}% downloaded`}
                </span>
                <span className="hifi-font-mono truncate max-w-[240px]">{modelStatus?.file}</span>
              </div>
            </div>
          )}

          <p className="mt-2.5 text-[11px] text-[var(--hf-text-faint)]">
            Windows x64 · 16 GB RAM recommended · CPU supported · Allow 5 GB free disk space.
          </p>
        </div>
      </div>

      <SettingRow label="Show DJ Transcription">
        <Switch
          checked={dj.config.showTranscript}
          disabled={!desktopAvailable}
          onCheckedChange={(showTranscript) => save({ showTranscript })}
        />
      </SettingRow>

      <SettingRow label="Local AI Discovery Curation">
        <Switch
          checked={dj.config.curateDiscovery !== false}
          disabled={!desktopAvailable}
          onCheckedChange={(curateDiscovery) => save({ curateDiscovery })}
        />
      </SettingRow>

      <SettingRow label="Tracks Between Interludes">
        <SegmentedPill
          value={String(dj.config.interval)}
          disabled={preferencesDisabled}
          onChange={(v) => save({ interval: Number(v) as 4 | 5 })}
          options={[
            { value: '4', label: '4 tracks' },
            { value: '5', label: '5 tracks' },
          ]}
        />
      </SettingRow>

      <SettingRow label="Interlude Style">
        <SegmentedPill
          value={dj.config.style}
          disabled={preferencesDisabled}
          onChange={(v) => save({ style: v as DjLocalSettings['style'] })}
          options={[
            { value: 'standalone', label: 'Between sets' },
            { value: 'over-music', label: 'Over music' },
          ]}
        />
      </SettingRow>

      <SettingRow label="Discovery Balance">
        <SegmentedPill
          value={dj.config.discovery}
          disabled={preferencesDisabled}
          onChange={(v) => save({ discovery: v as DjLocalSettings['discovery'] })}
          options={[
            { value: 'familiar', label: 'Familiar' },
            { value: 'balanced', label: 'Balanced' },
            { value: 'discover', label: 'Discover' },
          ]}
        />
      </SettingRow>

      <SettingRow label="DJ Voice">
        <HiFiSelect
          value={dj.config.voice}
          disabled={preferencesDisabled}
          onChange={(v) => save({ voice: v as DjLocalSettings['voice'] })}
          options={[
            { value: 'Michael', label: 'Michael · US English' },
            { value: 'Heart', label: 'Heart · US English' },
          ]}
        />
      </SettingRow>

      <SettingRow
        label="Voice Level"
        description={`${Math.round(dj.config.voiceLevel * 100)}% relative volume`}
      >
        <div className="hifi-slider w-44">
          <Slider
            value={[Math.round(dj.config.voiceLevel * 100)]}
            min={0}
            max={100}
            step={5}
            disabled={!desktopAvailable}
            onValueChange={(vals) => save({ voiceLevel: (vals[0] ?? 80) / 100 })}
            aria-label="DJ voice level"
          />
        </div>
      </SettingRow>

      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={
              dj.state.active ||
              dj.state.phase === 'preparing' ||
              dj.state.phase === 'speaking' ||
              !readiness?.ready
            }
            onClick={() => void dj.preview()}
            className="hifi-cta-secondary h-8 px-3.5 text-[12px] disabled:opacity-40"
          >
            <Volume2 className="h-3.5 w-3.5" />
            Preview Voice
          </button>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="hifi-cta-secondary h-8 px-3.5 text-[12px]"
            >
              Reset DJ Learning
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="hifi-cta-secondary h-8 px-3 text-[12px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  void dj.resetLearning().catch((err) => setError(String(err)));
                }}
                className="inline-flex h-8 items-center rounded-full border border-red-500/30 bg-red-500/15 px-3.5 text-[12px] font-semibold text-red-500 hover:bg-red-500/25"
              >
                Confirm Reset
              </button>
            </div>
          )}
        </div>
        {error && <span className="text-[12px] text-red-500">{error}</span>}
      </div>
    </SectionCard>
  );
};

/* -------------------------------------------------------------------------- */
/* Desktop Integration, Updates & Crash Reports                               */
/* -------------------------------------------------------------------------- */

const HiFiDesktopTab: React.FC = () => {
  const platform = usePlatform();
  const { state: crashState, setEnabled: setCrashEnabled } = useCrashReporting();
  const [desktopVals, setDesktopVals] = useState<Record<string, boolean>>({});
  const [loaded, setLoaded] = useState(false);
  const [channel, setChannel] = useState('stable');
  const [updateState, setUpdateState] = useState<UpdaterState | null>(null);
  const [savingCrash, setSavingCrash] = useState(false);

  const isWindows = platform?.info.os === 'win32';
  const isMac = platform?.info.os === 'darwin';

  useEffect(() => {
    if (!platform || platform.info.kind !== 'desktop') return;
    let cancelled = false;
    Promise.all([
      platform.settings.get('trayOnClose'),
      platform.settings.get('minimizeToTray'),
      platform.settings.get('mediaKeysEnabled'),
      platform.settings.get('taskbarProgressEnabled'),
      platform.settings.get('updateChannel'),
      platform.updater.getState(),
    ])
      .then(([trayOnClose, minimizeToTray, mediaKeysEnabled, taskbarProgressEnabled, storedChannel, state]) => {
        if (cancelled) return;
        setDesktopVals({
          trayOnClose: trayOnClose !== false,
          minimizeToTray: minimizeToTray === true,
          mediaKeysEnabled: mediaKeysEnabled !== false,
          taskbarProgressEnabled: taskbarProgressEnabled !== false,
        });
        setChannel(typeof storedChannel === 'string' ? storedChannel : 'stable');
        setUpdateState(state);
        setLoaded(true);
      })
      .catch(() => {});

    const unsub = platform.updater.onStatus((st) => setUpdateState(st));
    return () => {
      cancelled = true;
      unsub();
    };
  }, [platform]);

  if (!platform || platform.info.kind !== 'desktop') return null;

  const setDesk = async (key: string, value: boolean) => {
    setDesktopVals((prev) => ({ ...prev, [key]: value }));
    try {
      await platform.settings.set(key, value);
    } catch {
      setDesktopVals((prev) => ({ ...prev, [key]: !value }));
    }
  };

  const changeChannel = async (next: string) => {
    const prev = channel;
    setChannel(next);
    try {
      await platform.settings.set('updateChannel', next);
    } catch {
      setChannel(prev);
    }
  };

  const phase = updateState?.phase ?? 'idle';
  const updaterEnabled = updateState?.enabled ?? false;
  const busy = phase === 'checking' || phase === 'downloading';
  const currentVersion = updateState?.currentVersion ?? platform.info.appVersion;
  const action = updateState
    ? getUpdateAction(updateState)
    : { kind: 'none' as const, label: 'Loading status…' };

  return (
    <div className="space-y-5">
      <SectionCard icon={Monitor} title="Desktop Integration">
        <SettingRow label="Close to Tray">
          <Switch
            checked={loaded ? desktopVals.trayOnClose ?? true : true}
            onCheckedChange={(v) => void setDesk('trayOnClose', v)}
          />
        </SettingRow>
        <SettingRow label="Minimize to Tray">
          <Switch
            checked={loaded ? desktopVals.minimizeToTray ?? false : false}
            onCheckedChange={(v) => void setDesk('minimizeToTray', v)}
          />
        </SettingRow>
        {isWindows && (
          <>
            <SettingRow label="Global Media Keys">
              <Switch
                checked={loaded ? desktopVals.mediaKeysEnabled ?? true : true}
                onCheckedChange={(v) => void setDesk('mediaKeysEnabled', v)}
              />
            </SettingRow>
            <SettingRow label="Taskbar Progress">
              <Switch
                checked={loaded ? desktopVals.taskbarProgressEnabled ?? true : true}
                onCheckedChange={(v) => void setDesk('taskbarProgressEnabled', v)}
              />
            </SettingRow>
          </>
        )}
      </SectionCard>

      <SectionCard
        icon={Download}
        title="Software Updates"
        badge={
          <span className="hifi-font-mono rounded-full border border-[var(--hf-border)] bg-[var(--hf-stage)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--hf-text-muted)]">
            {currentVersion ? `v${currentVersion}` : 'Desktop'}
          </span>
        }
      >
        <SettingRow
          label={
            phase === 'available' || phase === 'downloaded'
              ? `Version ${updateState?.newVersion || ''} available`
              : phase === 'not-available'
                ? 'Up to date'
                : 'Check for updates'
          }
          description={
            phase === 'downloading'
              ? `Downloading (${Math.round(updateState?.progress ?? 0)}%)…`
              : updateState?.message
          }
        >
          <button
            type="button"
            disabled={action.kind === 'none'}
            onClick={() => {
              if (action.kind === 'check') void platform.updater.check();
              if (action.kind === 'download') void platform.updater.openDownloadPage();
              if (action.kind === 'install') void platform.updater.installAndRestart();
            }}
            className="hifi-cta-primary h-8 px-4 text-[12px] disabled:opacity-45"
          >
            {action.kind === 'download' || action.kind === 'install' ? (
              <Download className="h-3.5 w-3.5" />
            ) : (
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            )}
            {action.label}
          </button>
        </SettingRow>

        <SettingRow label="Release Channel">
          <SegmentedPill
            value={channel}
            disabled={!updaterEnabled}
            onChange={(v) => void changeChannel(v)}
            options={[
              { value: 'stable', label: 'Stable' },
              { value: 'beta', label: 'Beta' },
            ]}
          />
        </SettingRow>
      </SectionCard>

      {crashState?.available && (
        <SectionCard icon={ShieldCheck} title="Crash Reports">
          <SettingRow label="Share Anonymous Crash Reports">
            <Switch
              checked={crashState.consent === 'enabled'}
              disabled={savingCrash}
              onCheckedChange={(v) => {
                setSavingCrash(true);
                void setCrashEnabled(v).finally(() => setSavingCrash(false));
              }}
            />
          </SettingRow>
          <div className="px-5 py-3.5 text-[12px] text-[var(--hf-text-muted)]">
            <CrashReportsDisclosure />
          </div>
        </SectionCard>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Main Native Hi-Fi Settings View                                            */
/* -------------------------------------------------------------------------- */

export const HiFiSettingsView: React.FC = () => {
  const platform = usePlatform();
  const {
    settings,
    updateSettings,
    connectToSubsonic,
    isDemoMode,
    credentials,
    disconnect,
    viewData,
  } = useStore();
  const { mode, setTheme } = useTheme();
  const streamDeckBridge = useStreamDeckBridge();
  const httpSetting = useInsecureHttpSetting();
  const reducedMotion = useReducedMotion();

  const activePreset = getThemePreset(settings.theme.preset);
  const djAvailable = isLocalDjPlatform(platform?.info);
  const desktopAvailable = platform?.info.kind === 'desktop';

  const tabs = useMemo(
    () =>
      (
        [
          { id: 'connection', label: 'Connection', icon: Server },
          { id: 'sound', label: 'Sound', icon: SlidersHorizontal },
          { id: 'appearance', label: 'Appearance', icon: Palette },
          { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard },
          { id: 'integrations', label: 'Integrations', icon: Cable },
          ...(djAvailable ? [{ id: 'ai-dj' as const, label: 'AI DJ', icon: Sparkles }] : []),
          ...(desktopAvailable ? [{ id: 'desktop' as const, label: 'Desktop', icon: Monitor }] : []),
        ] as { id: SettingsTabId; label: string; icon: React.ElementType }[]
      ),
    [djAvailable, desktopAvailable]
  );

  const [activeTab, setActiveTab] = useState<SettingsTabId>(() =>
    djAvailable && viewData === 'settings-ai-dj' ? 'ai-dj' : 'connection'
  );

  useEffect(() => {
    if (djAvailable && viewData === 'settings-ai-dj') setActiveTab('ai-dj');
  }, [djAvailable, viewData]);

  // Load Google font preview subset once when Appearance tab is opened
  useEffect(() => {
    if (activeTab === 'appearance') {
      ensureStylesheet('font-previews', getFontPreviewStylesheetUrl());
    }
  }, [activeTab]);

  // Connection state
  const [url, setUrl] = useState(credentials?.serverUrl || '');
  const [user, setUser] = useState(credentials?.username || '');
  const [pass, setPass] = useState('');
  const [authMode, setAuthMode] = useState<'password' | 'apiKey'>(
    credentials?.authType === 'apiKey' ? 'apiKey' : 'password'
  );
  const [connStatus, setConnStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const isInsecure = isInsecureHttpUrl(url);

  // Shortcuts binder state
  const [editingKey, setEditingKey] = useState<string | null>(null);

  // AutoEq state
  const [autoEqQuery, setAutoEqQuery] = useState('');
  const [autoEqResults, setAutoEqResults] = useState<AutoEqIndexEntry[]>([]);
  const [autoEqStatus, setAutoEqStatus] = useState<'idle' | 'loading' | 'applying' | 'error'>('idle');
  const [autoEqError, setAutoEqError] = useState('');
  const [autoEqLastFetchedAt, setAutoEqLastFetchedAt] = useState<number | null>(
    () => settings.eq.autoEqIndexFetchedAt || getCachedAutoEqIndexInfo()?.fetchedAt || null
  );

  // Stream Deck pairing
  const [pairingCode, setPairingCode] = useState('');
  const [pairingError, setPairingError] = useState('');

  useEffect(() => {
    if (!editingKey) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key !== 'Escape') {
        updateSettings({ shortcuts: { ...settings.shortcuts, [editingKey]: e.key } });
      }
      setEditingKey(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingKey, settings.shortcuts, updateSettings]);

  // AutoEq debounced search
  useEffect(() => {
    const query = autoEqQuery.trim();
    if (query.length < 2) {
      setAutoEqResults([]);
      setAutoEqError('');
      if (autoEqStatus === 'loading') setAutoEqStatus('idle');
      return;
    }

    let cancelled = false;
    setAutoEqStatus('loading');
    const t = window.setTimeout(async () => {
      try {
        const res = await searchAutoEqProfiles(query);
        if (cancelled) return;
        setAutoEqResults(res);
        setAutoEqError(res.length === 0 ? 'No AutoEq profiles matched that search.' : '');
        setAutoEqStatus('idle');
        const fetchedAt = getCachedAutoEqIndexInfo()?.fetchedAt || Date.now();
        setAutoEqLastFetchedAt(fetchedAt);
      } catch (err) {
        if (cancelled) return;
        setAutoEqResults([]);
        setAutoEqError(err instanceof Error ? err.message : 'AutoEq search failed.');
        setAutoEqStatus('error');
      }
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [autoEqQuery]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!httpSetting.canConnect(url)) return;
    setConnStatus('loading');
    const ok = await connectToSubsonic(url, user, pass, authMode);
    setConnStatus(ok ? 'success' : 'error');
  };

  const setEqBand = (freq: string, newVal: number) => {
    updateSettings({
      eq: {
        ...settings.eq,
        preset: 'custom',
        bands: { ...settings.eq.bands, [freq]: newVal },
      },
    });
  };

  const refreshAutoEqIndex = async () => {
    setAutoEqStatus('loading');
    setAutoEqError('');
    try {
      await fetchAutoEqIndex(true);
      const fetchedAt = getCachedAutoEqIndexInfo()?.fetchedAt || Date.now();
      setAutoEqLastFetchedAt(fetchedAt);
      if (autoEqQuery.trim().length >= 2) {
        setAutoEqResults(await searchAutoEqProfiles(autoEqQuery));
      }
      setAutoEqStatus('idle');
    } catch (err) {
      setAutoEqError(err instanceof Error ? err.message : 'AutoEq refresh failed.');
      setAutoEqStatus('error');
    }
  };

  const applyAutoEqProfile = async (entry: AutoEqIndexEntry) => {
    setAutoEqStatus('applying');
    setAutoEqError('');
    try {
      const profile = await fetchAutoEqProfile(entry);
      updateSettings({
        eq: {
          ...settings.eq,
          enabled: true,
          preset: 'custom',
          autoEq: {
            name: entry.name,
            source: entry.source,
            path: entry.path,
            preamp: profile.preamp,
            appliedAt: Date.now(),
          },
          bands: { ...settings.eq.bands, ...profile.bands },
        },
      });
      setAutoEqStatus('idle');
    } catch (err) {
      setAutoEqError(err instanceof Error ? err.message : 'Unable to apply AutoEq profile.');
      setAutoEqStatus('error');
    }
  };

  // Compute smooth SVG curve for the 10-band EQ preview
  const eqCurve = useMemo(() => {
    const w = 600;
    const h = 92;
    const mid = h / 2;
    const pts = EQ_BAND_KEYS.map((key, i) => {
      const db = settings.eq.enabled ? settings.eq.bands[key] ?? 0 : 0;
      const x = (i / (EQ_BAND_KEYS.length - 1)) * w;
      const y = mid - (Math.max(-12, Math.min(12, db)) / 12) * (mid - 10);
      return [x, y] as const;
    });

    let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const cx = (x0 + x1) / 2;
      d += ` C ${cx.toFixed(1)} ${y0.toFixed(1)}, ${cx.toFixed(1)} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
    return { stroke: d, fill: `${d} L ${w} ${h} L 0 ${h} Z`, pts };
  }, [settings.eq.bands, settings.eq.enabled]);

  return (
    <div className="mx-auto max-w-[940px] px-7 pb-36 pt-5">
      {/* Header */}
      <div className="mb-5">
        <h1 className="hifi-font-display text-[30px] font-bold leading-tight text-[var(--hf-text)]">
          Settings
        </h1>
      </div>

      {/* Animated Pill Tab Bar */}
      <div
        className="hifi-well mb-6 flex flex-wrap items-center gap-1 rounded-xl p-1"
        role="tablist"
        aria-label="Settings sections"
      >
        {tabs.map((tab, idx) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={TAB_DOM_IDS[tab.id]}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onKeyDown={(e) => {
                const next =
                  e.key === 'ArrowRight'
                    ? (idx + 1) % tabs.length
                    : e.key === 'ArrowLeft'
                      ? (idx - 1 + tabs.length) % tabs.length
                      : e.key === 'Home'
                        ? 0
                        : e.key === 'End'
                          ? tabs.length - 1
                          : -1;
                if (next < 0) return;
                e.preventDefault();
                setActiveTab(tabs[next].id);
                setEditingKey(null);
                document.getElementById(TAB_DOM_IDS[tabs[next].id])?.focus();
              }}
              onClick={() => {
                setActiveTab(tab.id);
                setEditingKey(null);
              }}
              className={`relative inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-[12.5px] font-semibold transition-colors ${
                active ? 'text-[var(--hf-text)]' : 'text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="hifi-settings-tab"
                  className="absolute inset-0 rounded-lg border border-[var(--hf-border)] bg-[var(--hf-stage)] shadow-xs"
                  transition={
                    reducedMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 460, damping: 34 }
                  }
                />
              )}
              <Icon className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeTab}
          initial={reducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={{ duration: 0.16 }}
          className="space-y-5"
        >
          {/* CONNECTION */}
          {activeTab === 'connection' && (
            <SectionCard
              icon={Server}
              title="Server Connection"
              badge={
                isDemoMode ? (
                  <span className="rounded-full border border-[var(--hf-border)] bg-[var(--hf-stage)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--hf-text-muted)]">
                    Demo Mode
                  </span>
                ) : credentials ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" />
                    Connected
                  </span>
                ) : undefined
              }
            >
              <SettingRow label="Authentication Method">
                <SegmentedPill
                  value={authMode}
                  onChange={(v) => {
                    setAuthMode(v as 'password' | 'apiKey');
                    setPass('');
                    setConnStatus('idle');
                  }}
                  options={[
                    { value: 'password', label: 'Password' },
                    { value: 'apiKey', label: 'API Key' },
                  ]}
                />
              </SettingRow>

              <form onSubmit={handleConnect} className="space-y-4 px-5 py-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="hf-server-url"
                      className="mb-1.5 block text-[11.5px] font-semibold text-[var(--hf-text-muted)]"
                    >
                      Server URL
                    </label>
                    <Input
                      id="hf-server-url"
                      type="text"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="https://music.example.com"
                      className="h-10 rounded-xl border-[var(--hf-border)] bg-[var(--hf-stage)] text-[13px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
                    />
                    {isInsecure && (
                      <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11.5px] font-medium text-amber-500">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        HTTPS is strongly recommended for remote servers.
                      </p>
                    )}
                  </div>

                  {authMode === 'password' && (
                    <div>
                      <label
                        htmlFor="hf-server-user"
                        className="mb-1.5 block text-[11.5px] font-semibold text-[var(--hf-text-muted)]"
                      >
                        Username
                      </label>
                      <Input
                        id="hf-server-user"
                        type="text"
                        value={user}
                        onChange={(e) => setUser(e.target.value)}
                        placeholder="admin"
                        className="h-10 rounded-xl border-[var(--hf-border)] bg-[var(--hf-stage)] text-[13px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
                      />
                    </div>
                  )}

                  <div className={authMode === 'apiKey' ? 'sm:col-span-2' : ''}>
                    <label
                      htmlFor="hf-server-pass"
                      className="mb-1.5 block text-[11.5px] font-semibold text-[var(--hf-text-muted)]"
                    >
                      {authMode === 'apiKey' ? 'API Key' : 'Password'}
                    </label>
                    <Input
                      id="hf-server-pass"
                      type="password"
                      value={pass}
                      onChange={(e) => setPass(e.target.value)}
                      placeholder={authMode === 'apiKey' ? 'Enter API key' : 'Enter password'}
                      className="h-10 rounded-xl border-[var(--hf-border)] bg-[var(--hf-stage)] text-[13px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
                    />
                  </div>
                </div>

                {httpSetting.isDesktop && (
                  <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--hf-border)] bg-[var(--hf-stage)] px-4 py-3">
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-[var(--hf-text)]">
                        Allow HTTP connections
                      </div>
                      {httpSetting.error && (
                        <p className="mt-1 text-[11.5px] text-red-500">{httpSetting.error}</p>
                      )}
                    </div>
                    <Switch
                      checked={httpSetting.allowed}
                      disabled={!httpSetting.ready || httpSetting.saving}
                      onCheckedChange={(v) => void httpSetting.change(v)}
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="text-[12px] font-medium" aria-live="polite">
                    {connStatus === 'success' && (
                      <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-4 w-4" />
                        Connected successfully
                      </span>
                    )}
                    {connStatus === 'error' && (
                      <span className="inline-flex items-center gap-1.5 text-red-500">
                        <AlertCircle className="h-4 w-4" />
                        Connection failed — check URL and credentials
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {isDemoMode && (
                      <button
                        type="button"
                        onClick={disconnect}
                        className="hifi-cta-secondary h-9 px-4 text-[12.5px]"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Exit Demo Mode
                      </button>
                    )}
                    {credentials && !isDemoMode && (
                      <button
                        type="button"
                        onClick={disconnect}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-4 text-[12.5px] font-semibold text-red-500 transition-colors hover:bg-red-500/20"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Disconnect
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={connStatus === 'loading' || !httpSetting.canConnect(url)}
                      className="hifi-cta-primary h-9 px-5 text-[12.5px] disabled:opacity-45"
                    >
                      {connStatus === 'loading' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {connStatus === 'loading' ? 'Connecting…' : 'Save & Connect'}
                    </button>
                  </div>
                </div>
              </form>
            </SectionCard>
          )}

          {/* SOUND & EQ */}
          {activeTab === 'sound' && (
            <>
              <SectionCard
                icon={SlidersHorizontal}
                title="10-Band Equalizer"
                action={
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({
                          eq: {
                            ...settings.eq,
                            preset: 'flat',
                            autoEq: null,
                            bands: { ...settings.eq.bands, ...EQ_PRESETS.flat },
                          },
                        })
                      }
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--hf-border)] bg-[var(--hf-stage)] px-2.5 text-[11.5px] font-medium text-[var(--hf-text-muted)] transition-colors hover:text-[var(--hf-text)]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Flat
                    </button>
                    <Switch
                      checked={settings.eq.enabled}
                      onCheckedChange={(enabled) =>
                        updateSettings({ eq: { ...settings.eq, enabled } })
                      }
                      aria-label="Enable Equalizer"
                    />
                  </div>
                }
              >
                <SettingRow label="Preset">
                  <HiFiSelect
                    value={settings.eq.preset}
                    disabled={!settings.eq.enabled}
                    onChange={(next) => {
                      const typed = next as typeof settings.eq.preset;
                      const bands =
                        typed === 'custom' ? settings.eq.bands : { ...EQ_PRESETS[typed] };
                      updateSettings({
                        eq: {
                          ...settings.eq,
                          preset: typed,
                          autoEq: typed === 'custom' ? settings.eq.autoEq : null,
                          bands: { ...settings.eq.bands, ...bands },
                        },
                      });
                    }}
                    options={Object.entries(EQ_PRESET_LABELS).map(([value, label]) => ({
                      value,
                      label,
                    }))}
                  />
                </SettingRow>

                {/* Live Curve + Clean Modern 10-Band Controls */}
                <div className="space-y-4 px-5 py-4">
                  <div
                    className={`rounded-xl border border-[var(--hf-border)] bg-[var(--hf-stage)] p-4 transition-opacity ${
                      settings.eq.enabled ? 'opacity-100' : 'pointer-events-none opacity-45'
                    }`}
                  >
                    {/* Response Curve */}
                    <svg viewBox="0 0 600 92" className="mb-4 h-24 w-full overflow-visible">
                      <line
                        x1="0"
                        y1="46"
                        x2="600"
                        y2="46"
                        stroke="var(--hf-border-strong)"
                        strokeDasharray="4 4"
                      />
                      <path
                        d={eqCurve.fill}
                        fill="var(--hf-accent)"
                        fillOpacity={settings.eq.enabled ? 0.14 : 0.04}
                      />
                      <path
                        d={eqCurve.stroke}
                        fill="none"
                        stroke={settings.eq.enabled ? 'var(--hf-accent)' : 'var(--hf-text-faint)'}
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      {eqCurve.pts.map(([x, y], i) => (
                        <circle
                          key={i}
                          cx={x}
                          cy={y}
                          r="3.5"
                          fill={settings.eq.enabled ? 'var(--hf-accent)' : 'var(--hf-text-faint)'}
                        />
                      ))}
                    </svg>

                    {/* 10 Clean Band Sliders */}
                    <div className="grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-5">
                      {Object.entries(EQ_BAND_LABELS).map(([freq, label]) => {
                        const val = settings.eq.bands[freq as keyof typeof settings.eq.bands] || 0;
                        return (
                          <div
                            key={freq}
                            className="rounded-lg border border-[var(--hf-border)] bg-[var(--hf-well)] px-2.5 py-2"
                          >
                            <div className="mb-1.5 flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-[var(--hf-text-muted)]">
                                {label}
                              </span>
                              <span
                                className="hifi-font-mono font-semibold"
                                style={{
                                  color: val !== 0 ? 'var(--hf-accent)' : 'var(--hf-text-faint)',
                                }}
                              >
                                {val > 0 ? '+' : ''}
                                {val} dB
                              </span>
                            </div>
                            <div className="hifi-slider">
                              <Slider
                                value={[val]}
                                min={-12}
                                max={12}
                                step={1}
                                onValueChange={(vals) => setEqBand(freq, vals[0] ?? 0)}
                                aria-label={`${label} equalizer gain`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* AutoEq Headphone Calibration */}
                  <div className="rounded-xl border border-[var(--hf-border)] bg-[var(--hf-stage)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--hf-text)]">
                        <Headphones className="h-4 w-4" style={{ color: 'var(--hf-accent)' }} />
                        AutoEq Profiles
                      </div>
                      <button
                        type="button"
                        onClick={() => void refreshAutoEqIndex()}
                        disabled={autoEqStatus === 'loading' || autoEqStatus === 'applying'}
                        className="hifi-cta-secondary h-8 px-3 text-[12px]"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${autoEqStatus === 'loading' ? 'animate-spin' : ''}`}
                        />
                        Refresh Index
                      </button>
                    </div>

                    {settings.eq.autoEq && (
                      <div
                        className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-[12px]"
                        style={{
                          background: 'var(--hf-accent-soft)',
                          borderColor: 'var(--hf-accent-border)',
                          color: 'var(--hf-text)',
                        }}
                      >
                        <span className="font-bold" style={{ color: 'var(--hf-accent)' }}>
                          Active:
                        </span>
                        <span className="font-semibold">{settings.eq.autoEq.name}</span>
                        <span className="text-[var(--hf-text-muted)]">
                          {settings.eq.autoEq.source} · Preamp{' '}
                          {getAutoEqPreampDb(settings.eq).toFixed(1)} dB
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateSettings({
                              eq: { ...settings.eq, preset: 'custom', autoEq: null },
                            })
                          }
                          className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-semibold text-[var(--hf-text-muted)] hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
                        >
                          <X className="h-3 w-3" />
                          Clear
                        </button>
                      </div>
                    )}

                    <div className="relative mt-3">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hf-text-faint)]" />
                      <Input
                        type="search"
                        value={autoEqQuery}
                        onChange={(e) => setAutoEqQuery(e.target.value)}
                        placeholder="Search Sony WH-1000XM5, Sennheiser HD 650, AirPods Pro…"
                        className="h-9 rounded-xl border-[var(--hf-border)] bg-[var(--hf-well)] pl-9 pr-9 text-[13px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
                      />
                      {(autoEqStatus === 'loading' || autoEqStatus === 'applying') && (
                        <Loader2
                          className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin"
                          style={{ color: 'var(--hf-accent)' }}
                        />
                      )}
                    </div>

                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--hf-text-faint)]">
                      <span>
                        Index cache:{' '}
                        {autoEqLastFetchedAt
                          ? new Date(autoEqLastFetchedAt).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })
                          : 'Not cached'}
                      </span>
                    </div>

                    {autoEqError && (
                      <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-500">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {autoEqError}
                      </div>
                    )}

                    {autoEqResults.length > 0 && (
                      <div className="mt-3 max-h-56 divide-y divide-[var(--hf-border)] overflow-y-auto rounded-xl border border-[var(--hf-border)] bg-[var(--hf-well)]">
                        {autoEqResults.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-[12.5px] font-semibold text-[var(--hf-text)]">
                                {entry.name}
                              </div>
                              <div className="truncate text-[11px] text-[var(--hf-text-muted)]">
                                {entry.source}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={autoEqStatus === 'applying'}
                              onClick={() => void applyAutoEqProfile(entry)}
                              className="hifi-cta-secondary h-7 shrink-0 px-3 text-[11.5px]"
                            >
                              Apply
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </SectionCard>

              <SectionCard icon={Headphones} title="Playback & ReplayGain">
                <SettingRow label="Magic Crossfade">
                  <Switch
                    checked={settings.magicCrossfade}
                    onCheckedChange={(magicCrossfade) => updateSettings({ magicCrossfade })}
                  />
                </SettingRow>

                <SettingRow label="ReplayGain Mode">
                  <SegmentedPill
                    value={settings.replayGain.mode}
                    onChange={(v) =>
                      updateSettings({
                        replayGain: {
                          ...settings.replayGain,
                          mode: v as ReplayGainSettings['mode'],
                        },
                      })
                    }
                    options={[
                      { value: 'off', label: 'Off' },
                      { value: 'track', label: 'Track' },
                      { value: 'album', label: 'Album' },
                    ]}
                  />
                </SettingRow>

                <SettingRow
                  label="ReplayGain Preamp"
                  description={`${settings.replayGain.preampDb > 0 ? '+' : ''}${settings.replayGain.preampDb} dB`}
                >
                  <div className="hifi-slider w-44">
                    <Slider
                      value={[settings.replayGain.preampDb]}
                      min={-12}
                      max={12}
                      step={0.5}
                      disabled={settings.replayGain.mode === 'off'}
                      onValueChange={(vals) =>
                        updateSettings({
                          replayGain: { ...settings.replayGain, preampDb: vals[0] ?? 0 },
                        })
                      }
                      aria-label="ReplayGain preamp"
                    />
                  </div>
                </SettingRow>

                <SettingRow label="Prevent Clipping">
                  <Switch
                    checked={settings.replayGain.preventClipping}
                    disabled={settings.replayGain.mode === 'off'}
                    onCheckedChange={(preventClipping) =>
                      updateSettings({
                        replayGain: { ...settings.replayGain, preventClipping },
                      })
                    }
                  />
                </SettingRow>
              </SectionCard>
            </>
          )}

          {/* APPEARANCE */}
          {activeTab === 'appearance' && (
            <>
              <SectionCard icon={Palette} title="Theme & Color">
                <SettingRow label="Color Mode">
                  <SegmentedPill
                    value={mode}
                    onChange={(v) => setTheme(v as 'light' | 'dark')}
                    options={[
                      { value: 'dark', label: 'Dark', icon: Moon },
                      { value: 'light', label: 'Light', icon: Sun },
                    ]}
                  />
                </SettingRow>

                {/* Theme Presets Swatch Grid */}
                <div className="px-5 py-4">
                  <div className="mb-3 text-[13px] font-semibold text-[var(--hf-text)]">
                    Theme Preset
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                    {THEME_PRESETS.map((preset) => {
                      const selected = activePreset.id === preset.id;
                      const chips =
                        preset.id === 'default'
                          ? [...preset.swatches[mode], settings.theme.primaryColor]
                          : preset.swatches[mode];
                      const tag =
                        preset.kind === 'animated'
                          ? 'Live'
                          : preset.kind === 'ascii'
                            ? 'CRT'
                            : null;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            updateSettings({ theme: { ...settings.theme, preset: preset.id } })
                          }
                          className={`group flex flex-col gap-2 rounded-xl border p-2.5 text-left transition-all ${
                            selected
                              ? 'border-[var(--hf-accent)] bg-[var(--hf-accent-soft)]'
                              : 'border-[var(--hf-border)] bg-[var(--hf-stage)] hover:border-[var(--hf-border-strong)]'
                          }`}
                        >
                          <div className="flex h-6 w-full overflow-hidden rounded-md border border-black/10">
                            {chips.map((c, idx) => (
                              <span key={idx} className="flex-1" style={{ background: c }} />
                            ))}
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-[12px] font-semibold text-[var(--hf-text)]">
                              {preset.name}
                            </span>
                            {selected ? (
                              <Check
                                className="h-3.5 w-3.5 shrink-0"
                                style={{ color: 'var(--hf-accent)' }}
                              />
                            ) : tag ? (
                              <span className="rounded bg-[var(--hf-hover)] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase text-[var(--hf-text-faint)]">
                                {tag}
                              </span>
                            ) : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Font Selection */}
                <SettingRow
                  label="Interface Font"
                  description={
                    activePreset.kind === 'ascii'
                      ? `${activePreset.name} uses JetBrains Mono.`
                      : undefined
                  }
                >
                  <HiFiSelect
                    value={getFontOption(settings.theme.font).id}
                    onChange={(font) =>
                      updateSettings({
                        theme: { ...settings.theme, font: getFontOption(font).id },
                      })
                    }
                    options={FONT_OPTIONS.map((f) => ({
                      value: f.id,
                      label: f.name,
                      fontFamily: f.stack,
                    }))}
                  />
                </SettingRow>

                {/* Custom Accents when on Default Nebula Theme */}
                {activePreset.id === 'default' ? (
                  <>
                    {(
                      [
                        ['Primary Accent', 'primaryColor'],
                        ['Secondary Accent', 'secondaryColor'],
                        ['Background Tint', 'backgroundColor'],
                      ] as const
                    ).map(([label, key]) => (
                      <SettingRow key={key} label={label}>
                        <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--hf-border)] bg-[var(--hf-stage)] px-3 py-1.5 transition-colors hover:border-[var(--hf-border-strong)]">
                          <span className="hifi-font-mono text-[11.5px] text-[var(--hf-text-muted)]">
                            {settings.theme[key].toUpperCase()}
                          </span>
                          <span
                            className="h-5 w-5 rounded-md border border-black/15"
                            style={{ backgroundColor: settings.theme[key] }}
                          />
                          <input
                            type="color"
                            value={settings.theme[key]}
                            onChange={(e) =>
                              updateSettings({
                                theme: { ...settings.theme, [key]: e.target.value },
                              })
                            }
                            className="sr-only"
                            aria-label={label}
                          />
                        </label>
                      </SettingRow>
                    ))}
                  </>
                ) : (
                  <SettingRow
                    label="Custom Accent Colors"
                    description={`${activePreset.name} provides its own palette. Switch to Nebula theme to customize colors.`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({ theme: { ...settings.theme, preset: 'default' } })
                      }
                      className="hifi-cta-secondary h-8 px-3.5 text-[12px]"
                    >
                      Use Nebula Theme
                    </button>
                  </SettingRow>
                )}

                {/* Animated Stage Backdrop */}
                <SettingRow label="Ambient Stage Backdrop">
                  <HiFiSelect
                    value={getBackgroundOption(settings.theme.background).id}
                    onChange={(bg) =>
                      updateSettings({
                        theme: {
                          ...settings.theme,
                          background: getBackgroundOption(bg).id,
                        },
                      })
                    }
                    options={BACKGROUND_OPTIONS.map((b) => ({
                      value: b.id,
                      label: b.name,
                    }))}
                  />
                </SettingRow>
              </SectionCard>

              <SectionCard icon={Layout} title="Player & Navigation">
                <SettingRow label="Progress Scrubber">
                  <SegmentedPill
                    value={settings.progressVisualization}
                    onChange={(v) =>
                      updateSettings({ progressVisualization: v as 'waveform' | 'bar' })
                    }
                    options={[
                      { value: 'waveform', label: 'Waveform' },
                      { value: 'bar', label: 'Linear Bar' },
                    ]}
                  />
                </SettingRow>

                {(
                  [
                    ['showHome', 'Show Home'],
                    ['showBrowse', 'Show Browse'],
                    ['showRadio', 'Show Internet Radio'],
                    ['showArtists', 'Show Artists'],
                    ['showAlbums', 'Show Albums'],
                    ['showSongs', 'Show Songs'],
                    ['showPlaylists', 'Show Playlists'],
                  ] as const
                ).map(([key, label]) => (
                  <SettingRow key={key} label={label}>
                    <Switch
                      checked={settings.sidebar[key]}
                      onCheckedChange={(checked) =>
                        updateSettings({
                          sidebar: { ...settings.sidebar, [key]: checked },
                        })
                      }
                    />
                  </SettingRow>
                ))}
              </SectionCard>
            </>
          )}

          {/* SHORTCUTS */}
          {activeTab === 'shortcuts' && (
            <SectionCard
              icon={Keyboard}
              title="Keyboard Shortcuts"
              description="Click a keycap to rebind · Esc to cancel."
            >
              {(
                [
                  ['playPause', 'Play / Pause'],
                  ['prev', 'Previous Track'],
                  ['next', 'Next Track'],
                  ['loop', 'Cycle Repeat Mode'],
                  ['zen', 'Toggle Zen Mode'],
                  ['visualizer', 'Cycle Visualizer'],
                ] as const
              ).map(([id, label]) => {
                const isEditing = editingKey === id;
                const val = settings.shortcuts[id];
                return (
                  <SettingRow key={id} label={label}>
                    <button
                      type="button"
                      onClick={() => setEditingKey(isEditing ? null : id)}
                      className={`hifi-font-mono inline-flex h-8 min-w-[84px] items-center justify-center rounded-lg border px-3 text-[12px] font-semibold transition-all ${
                        isEditing
                          ? 'border-[var(--hf-accent)] bg-[var(--hf-accent-soft)] text-[var(--hf-accent)]'
                          : 'border-[var(--hf-border)] bg-[var(--hf-stage)] text-[var(--hf-text)] hover:border-[var(--hf-border-strong)]'
                      }`}
                    >
                      {isEditing ? 'Press key…' : formatShortcutKey(val)}
                    </button>
                  </SettingRow>
                );
              })}
            </SectionCard>
          )}

          {/* INTEGRATIONS */}
          {activeTab === 'integrations' && (
            <>
              <SectionCard
                icon={Cable}
                title="Stream Deck"
                badge={
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      streamDeckBridge.status.state === 'connected'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : streamDeckBridge.status.state === 'disabled'
                          ? 'bg-[var(--hf-hover)] text-[var(--hf-text-muted)]'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {sentenceCase(streamDeckBridge.status.state.replace('-', ' '))}
                  </span>
                }
              >
                <SettingRow label="Enable Stream Deck Bridge">
                  <Switch
                    checked={settings.streamDeck?.enabled ?? false}
                    onCheckedChange={(enabled) =>
                      updateSettings({
                        streamDeck: {
                          enabled,
                          port: settings.streamDeck?.port ?? STREAM_DECK_DEFAULT_PORT,
                        },
                      })
                    }
                  />
                </SettingRow>

                <SettingRow label="Local Port">
                  <Input
                    type="number"
                    min={1024}
                    max={65535}
                    disabled={settings.streamDeck?.enabled}
                    value={settings.streamDeck?.port ?? STREAM_DECK_DEFAULT_PORT}
                    onChange={(e) => {
                      const port = Number(e.target.value);
                      if (Number.isInteger(port) && port >= 1024 && port <= 65535) {
                        updateSettings({
                          streamDeck: {
                            enabled: settings.streamDeck?.enabled ?? false,
                            port,
                          },
                        });
                      }
                    }}
                    className="hifi-font-mono h-9 w-28 rounded-lg border-[var(--hf-border)] bg-[var(--hf-stage)] text-center text-[13px] text-[var(--hf-text)]"
                  />
                </SettingRow>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setPairingError('');
                    try {
                      await streamDeckBridge.pair(pairingCode);
                      setPairingCode('');
                    } catch (err) {
                      setPairingError(err instanceof Error ? err.message : 'Pairing failed.');
                    }
                  }}
                >
                  <SettingRow
                    label="Pairing Code"
                    description={
                      pairingError ? (
                        <span className="text-red-500">{pairingError}</span>
                      ) : (
                        'Enter the 6-digit code shown in Stream Deck.'
                      )
                    }
                  >
                    <Input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={pairingCode}
                      onChange={(e) => setPairingCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="hifi-font-mono h-9 w-28 rounded-lg border-[var(--hf-border)] bg-[var(--hf-stage)] text-center text-[13px] tracking-widest text-[var(--hf-text)]"
                    />
                    <button
                      type="submit"
                      disabled={pairingCode.length !== 6 || !settings.streamDeck?.enabled}
                      className="hifi-cta-primary h-9 px-4 text-[12px] disabled:opacity-45"
                    >
                      Pair
                    </button>
                  </SettingRow>
                </form>

                <div className="flex items-center justify-end gap-2 px-5 py-3.5">
                  <button
                    type="button"
                    onClick={async () => {
                      setPairingError('');
                      try {
                        await streamDeckBridge.unpair();
                      } catch (err) {
                        setPairingError(
                          err instanceof Error ? err.message : 'Unable to revoke pairing.'
                        );
                      }
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-3.5 text-[12px] font-semibold text-red-500 hover:bg-red-500/20"
                  >
                    <Unplug className="h-3.5 w-3.5" />
                    Revoke Pairing
                  </button>
                  <button
                    type="button"
                    disabled={!settings.streamDeck?.enabled}
                    onClick={streamDeckBridge.reconnect}
                    className="hifi-cta-secondary h-8 px-3.5 text-[12px] disabled:opacity-40"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Reconnect
                  </button>
                </div>
              </SectionCard>

              <HiFiListenBrainzCard />
            </>
          )}

          {/* AI DJ */}
          {activeTab === 'ai-dj' && djAvailable && <HiFiAiDjSettingsCard />}

          {/* DESKTOP */}
          {activeTab === 'desktop' && desktopAvailable && <HiFiDesktopTab />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
