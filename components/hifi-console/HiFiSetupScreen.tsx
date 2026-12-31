import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Minus,
  Moon,
  Server,
  ShieldAlert,
  Sparkles,
  Square,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useStore } from '@/context/Store';
import { useTheme } from '@/context/ThemeContext';
import { usePlatform } from '@/platform/PlatformContext';
import { isInsecureHttpUrl, useInsecureHttpSetting } from '@/hooks/useInsecureHttpSetting';
import { Input } from '@/components/shadcn/input';
import { Switch } from '@/components/shadcn/switch';
import logo from '@/logo.svg';
import './HiFiConsole.css';

const Nebula = lazy(() => import('@/components/nebula'));

/** Resolve any CSS color string (including hex, rgb(), color-mix(), etc.) into #rrggbb for Three.js */
const cssColorToHex = (input: string, fallback: string): string => {
  if (!input) return fallback;
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  const rgbMatch = trimmed.match(/rgba?\(\s*(\d+)\s*[,\s]\s*(\d+)\s*[,\s]\s*(\d+)/);
  if (rgbMatch) {
    const [r, g, b] = [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
    return `#${[r, g, b].map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0')).join('')}`;
  }
  const tripletMatch = trimmed.match(/^(\d+)\s+(\d+)\s+(\d+)$/);
  if (tripletMatch) {
    const [r, g, b] = [Number(tripletMatch[1]), Number(tripletMatch[2]), Number(tripletMatch[3])];
    return `#${[r, g, b].map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0')).join('')}`;
  }
  try {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const ctx = probe.getContext('2d');
    if (ctx) {
      ctx.fillStyle = trimmed;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      return `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
    }
  } catch {
    // fallback below
  }
  return fallback;
};

const mixHex = (a: string, b: string, ratio: number): string => {
  const parse = (hex: string) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
  const [ar, ag, ab] = parse(a);
  const [br, bg, bb] = parse(b);
  const t = Math.max(0, Math.min(1, ratio));
  const out = [
    Math.round(ar + (br - ar) * t),
    Math.round(ag + (bg - ag) * t),
    Math.round(ab + (bb - ab) * t),
  ];
  return `#${out.map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0')).join('')}`;
};

export const HiFiSetupScreen: React.FC = () => {
  const { connectToSubsonic, enableDemoMode, settings } = useStore();
  const { mode, setTheme } = useTheme();
  const platform = usePlatform();
  const reducedMotion = useReducedMotion();

  const shellRef = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState('');
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [authMode, setAuthMode] = useState<'password' | 'apiKey'>('password');
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [isMaximized, setIsMaximized] = useState(false);
  const [nebulaPalette, setNebulaPalette] = useState({
    color1: '#a5b4fc',
    color2: '#6366f1',
    color3: '#0d0d11',
  });
  const httpSetting = useInsecureHttpSetting();

  const isWindows = platform?.info.os === 'win32';
  const isInsecure = useMemo(() => isInsecureHttpUrl(url), [url]);

  useEffect(() => {
    if (!isWindows || !platform) return;
    void platform.window.isMaximized().then(setIsMaximized);
    return platform.window.onMaximizeChanged(setIsMaximized);
  }, [platform, isWindows]);

  // Live-sync Nebula shader colors to the active UI theme, color preset, and Light/Dark mode
  useEffect(() => {
    const syncPalette = () => {
      const el = shellRef.current;
      if (!el) return;
      const styles = getComputedStyle(el);
      const rootStyles = getComputedStyle(document.documentElement);

      const stageHex = cssColorToHex(
        styles.getPropertyValue('--hf-stage') || styles.getPropertyValue('--next-surface'),
        mode === 'dark' ? '#0d0d11' : '#ffffff'
      );
      const primaryHex = cssColorToHex(
        styles.getPropertyValue('--hf-accent') || rootStyles.getPropertyValue('--color-primary'),
        settings.theme.primaryColor || '#6366f1'
      );
      const secondaryRaw = rootStyles.getPropertyValue('--color-secondary');
      const secondaryHex = cssColorToHex(
        secondaryRaw,
        settings.theme.secondaryColor || primaryHex
      );

      if (mode === 'light') {
        setNebulaPalette({
          color1: mixHex(primaryHex, '#ffffff', 0.38),
          color2: mixHex(secondaryHex, primaryHex, 0.45),
          color3: mixHex(primaryHex, stageHex, 0.72),
        });
      } else {
        setNebulaPalette({
          color1: mixHex(primaryHex, '#ffffff', 0.28),
          color2: mixHex(secondaryHex, primaryHex, 0.5),
          color3: mixHex(stageHex, primaryHex, 0.14),
        });
      }
    };

    // Wait a tick so html.dark / data-nebula-theme CSS variables have resolved
    const raf = window.requestAnimationFrame(syncPalette);
    return () => window.cancelAnimationFrame(raf);
  }, [
    mode,
    settings.theme.preset,
    settings.theme.primaryColor,
    settings.theme.secondaryColor,
    settings.theme.backgroundColor,
  ]);

  const resetError = () => {
    if (status === 'error') setStatus('idle');
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!httpSetting.canConnect(url)) return;
    setStatus('loading');
    const success = await connectToSubsonic(url, user, pass, authMode);
    if (!success) {
      setStatus('error');
      return;
    }
    setStatus('idle');
  };

  return (
    <div
      ref={shellRef}
      className="nebula-next hifi-shell fixed inset-0 flex flex-col overflow-hidden"
    >
      {/* Frameless Desktop Top Bar */}
      <header className="hifi-drag relative z-30 flex h-11 shrink-0 items-center justify-between px-4">
        <div className="hifi-no-drag flex items-center gap-2.5">
          <img src={logo} alt="Nebula" className="h-5 w-5" />
          <span className="hifi-font-display text-[14.5px] font-bold tracking-tight text-[var(--hf-text)]">
            Nebula
          </span>
        </div>

        <div className="hifi-no-drag flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTheme(mode === 'dark' ? 'light' : 'dark')}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--hf-text-muted)] transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
            aria-label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={mode === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            {mode === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          {isWindows && platform && (
            <div className="ml-1 flex items-center gap-0.5 text-[var(--hf-text-muted)]">
              <button
                type="button"
                onClick={() => void platform.window.minimize()}
                className="flex h-7 w-8 items-center justify-center rounded-md transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
                aria-label="Minimize window"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void platform.window.toggleMaximize()}
                className="flex h-7 w-8 items-center justify-center rounded-md transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
                aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
              >
                {isMaximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={() => void platform.window.close()}
                className="flex h-7 w-8 items-center justify-center rounded-md transition-colors hover:bg-red-500/85 hover:text-white"
                aria-label="Close window"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Unified Framed Desktop Stage — Nebula smoothly gradients directly into the Sign-In Modal */}
      <div className="min-h-0 flex-1 px-3 pb-3 flex">
        <section className="hifi-stage relative flex flex-1 overflow-hidden">
          {/* Full-bleed UI-Color-Matched shadcn WebGL Nebula Shader */}
          <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
            <Suspense fallback={null}>
              <Nebula
                speed={reducedMotion ? 0 : 1.05}
                color1={nebulaPalette.color1}
                color2={nebulaPalette.color2}
                color3={nebulaPalette.color3}
                className={mode === 'light' ? 'opacity-65 saturate-[1.08]' : 'opacity-92'}
              />
            </Suspense>

            {/* Smooth vertical gradient dissolving the Nebula downward into the stage */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, transparent 0%, color-mix(in srgb, var(--hf-stage) 18%, transparent) 28%, color-mix(in srgb, var(--hf-stage) 68%, transparent) 58%, color-mix(in srgb, var(--hf-stage) 95%, transparent) 84%, var(--hf-stage) 100%)',
              }}
            />
          </div>

          {/* Centered Sign-In Modal over the Vertical Nebula Gradient */}
          <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-6 py-8">
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-[396px] rounded-2xl border border-[var(--hf-border-strong)] p-7 shadow-[0_24px_64px_rgba(0,0,0,0.28)] backdrop-blur-2xl"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--hf-stage) 82%, transparent)',
              }}
            >
              {/* Brand Header */}
              <div className="mb-6 flex flex-col items-center text-center">
                <div className="mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--hf-border-strong)] bg-[var(--hf-well)] shadow-lg">
                  <img src={logo} alt="" className="h-9 w-9" />
                </div>
                <h1 className="hifi-font-display text-[25px] font-bold leading-tight text-[var(--hf-text)]">
                  Sign in to Nebula
                </h1>
              </div>

              {/* Animated Auth Method Switcher */}
              <div
                role="tablist"
                aria-label="Sign-in method"
                className="hifi-well mb-5 grid grid-cols-2 gap-1 rounded-xl p-1"
              >
                {(
                  [
                    ['password', 'Password'],
                    ['apiKey', 'API Key'],
                  ] as const
                ).map(([id, label]) => {
                  const active = authMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        if (authMode === id) return;
                        setAuthMode(id);
                        setPass('');
                        setShowSecret(false);
                        resetError();
                      }}
                      className={`relative flex h-8 items-center justify-center rounded-lg text-[12.5px] font-semibold transition-colors ${
                        active
                          ? 'text-[var(--hf-text)]'
                          : 'text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="hifi-setup-auth-tab"
                          className="absolute inset-0 rounded-lg border border-[var(--hf-border)] bg-[var(--hf-stage)] shadow-xs"
                          transition={
                            reducedMotion
                              ? { duration: 0 }
                              : { type: 'spring', stiffness: 460, damping: 34 }
                          }
                        />
                      )}
                      <span className="relative z-10">{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Stable-Height Form Wrapper so toggling Password <-> API Key never bounces */}
              <form onSubmit={handleConnect} className="min-h-[346px]">
                {/* Server URL */}
                <div>
                  <label
                    htmlFor="setup-server-url"
                    className="mb-1.5 block text-[12px] font-semibold text-[var(--hf-text-muted)]"
                  >
                    Server URL
                  </label>
                  <div className="relative">
                    <Server className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hf-text-faint)]" />
                    <Input
                      id="setup-server-url"
                      required
                      type="text"
                      value={url}
                      onChange={(e) => {
                        setUrl(e.target.value);
                        resetError();
                      }}
                      placeholder="https://music.example.com"
                      autoComplete="url"
                      className={`h-10 rounded-xl border bg-[var(--hf-well)] pl-9 text-[13px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)] ${
                        isInsecure ? 'border-amber-500/50' : 'border-[var(--hf-border)]'
                      }`}
                    />
                  </div>
                </div>

                {/* Smoothly Collapsible Username Row for Password Mode */}
                <AnimatePresence initial={false}>
                  {authMode === 'password' && (
                    <motion.div
                      key="setup-username-field"
                      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      animate={reducedMotion ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
                      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="-mx-1.5 -mb-1.5 overflow-hidden px-1.5 pb-1.5"
                    >
                      <div className="pt-3.5">
                        <label
                          htmlFor="setup-username"
                          className="mb-1.5 block text-[12px] font-semibold text-[var(--hf-text-muted)]"
                        >
                          Username
                        </label>
                        <div className="relative">
                          <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hf-text-faint)]" />
                          <Input
                            id="setup-username"
                            required={authMode === 'password'}
                            type="text"
                            value={user}
                            onChange={(e) => {
                              setUser(e.target.value);
                              resetError();
                            }}
                            placeholder="Username"
                            autoComplete="username"
                            className="h-10 rounded-xl border-[var(--hf-border)] bg-[var(--hf-well)] pl-9 text-[13px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Password / API Key Field */}
                <div className="pt-3.5">
                  <label
                    htmlFor="setup-password"
                    className="mb-1.5 block text-[12px] font-semibold text-[var(--hf-text-muted)]"
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={authMode}
                        initial={reducedMotion ? false : { opacity: 0, y: 3 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -3 }}
                        transition={{ duration: 0.14 }}
                        className="inline-block"
                      >
                        {authMode === 'apiKey' ? 'API Key' : 'Password'}
                      </motion.span>
                    </AnimatePresence>
                  </label>
                  <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hf-text-faint)]" />
                    <Input
                      id="setup-password"
                      required
                      type={showSecret ? 'text' : 'password'}
                      value={pass}
                      onChange={(e) => {
                        setPass(e.target.value);
                        resetError();
                      }}
                      placeholder={authMode === 'apiKey' ? 'Enter API key' : 'Enter password'}
                      autoComplete={authMode === 'apiKey' ? 'off' : 'current-password'}
                      className="h-10 rounded-xl border-[var(--hf-border)] bg-[var(--hf-well)] pl-9 pr-9 text-[13px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret((s) => !s)}
                      className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[var(--hf-text-faint)] hover:text-[var(--hf-text)]"
                      aria-label={showSecret ? 'Hide password' : 'Show password'}
                    >
                      {showSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {isInsecure && (
                  <div className="space-y-2.5 pt-3.5">
                    <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12px] font-medium text-amber-600 dark:text-amber-400">
                      <ShieldAlert className="h-4 w-4 shrink-0" />
                      <span>HTTPS recommended</span>
                    </div>

                    {httpSetting.isDesktop && (
                      <div className="hifi-well flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <span className="text-[12px] font-medium text-[var(--hf-text)]">
                          Allow HTTP connections
                        </span>
                        <Switch
                          checked={httpSetting.allowed}
                          disabled={!httpSetting.ready || httpSetting.saving}
                          onCheckedChange={(v) => void httpSetting.change(v)}
                          aria-label="Allow HTTP connections"
                        />
                      </div>
                    )}
                    {httpSetting.error && (
                      <p role="alert" className="text-[11.5px] text-red-500">
                        {httpSetting.error}
                      </p>
                    )}
                  </div>
                )}

                {status === 'error' && (
                  <div
                    role="alert"
                    className="mt-3.5 flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-[12.5px] font-medium text-red-600 dark:text-red-400"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>Connection failed. Check your credentials.</span>
                  </div>
                )}

                <div className="space-y-2.5 pt-5">
                  <button
                    type="submit"
                    disabled={status === 'loading' || !httpSetting.canConnect(url)}
                    className="hifi-cta-primary h-10 w-full text-[13px] disabled:opacity-45"
                  >
                    {status === 'loading' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <span>Connect Server</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={enableDemoMode}
                    className="hifi-cta-secondary h-10 w-full text-[13px]"
                  >
                    <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--hf-accent)' }} />
                    <span>Try Demo Mode</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        </section>
      </div>
    </div>
  );
};
