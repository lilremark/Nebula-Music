import type { DesktopCommandEnvelope, DesktopSnapshot } from '../playback/desktopProtocol';
import type { SubsonicCredentials } from '../types';
import type { UpdaterState } from '../electron/updater';
import type { CrashReportingState, RendererErrorReport } from '../electron/crashProtocol';

/**
 * The shape of the `window.desktop` bridge exposed by the Electron preload
 * script. This is the *only* place the renderer references a host global.
 * The web build never imports this module and never sees `window.desktop`.
 */
export interface DesktopBridge {
  info: {
    os: string;
    appName: string;
    appVersion: string;
  };
  app: {
    onOpenSettings(handler: () => void): () => void;
  };
  window: {
    minimize(): Promise<void>;
    toggleMaximize(): Promise<void>;
    close(): Promise<void>;
    isMaximized(): Promise<boolean>;
    isFullScreen(): Promise<boolean>;
    onMaximizeChanged(handler: (maximized: boolean) => void): () => void;
    /** Whether the window is on screen (not hidden to the tray or minimized). Calls back immediately. */
    onVisibilityChanged(handler: (visible: boolean) => void): () => void;
  };
  openExternal(url: string): Promise<boolean>;
  settings: {
    get(key: string): Promise<unknown>;
    set(key: string, value: unknown): Promise<void>;
  };
  vault: {
    get(serverUrl: string): Promise<SubsonicCredentials | null>;
    set(credentials: SubsonicCredentials): Promise<void>;
    clear(serverUrl: string): Promise<void>;
    getSecret(key: string): Promise<string | null>;
    setSecret(key: string, value: string): Promise<void>;
    clearSecret(key: string): Promise<void>;
  };
  http: {
    fetchJson(url: string): Promise<{ status: number; statusText: string; ok: boolean; body: unknown }>;
    fetchText?(url: string): Promise<{ ok: boolean; status: number; finalUrl: string; text: string; error?: string }>;
    proxyUrl(url: string): string;
  };
  playback: {
    onCommand(handler: (envelope: DesktopCommandEnvelope) => void): () => void;
    publishSnapshot(snapshot: DesktopSnapshot): void;
    publishDjEnergy?(energy: number): void;
    onDjEnergy?(handler: (energy: number) => void): () => void;
    onSnapshot(handler: (snapshot: DesktopSnapshot) => void): () => void;
    sendCommand(envelope: DesktopCommandEnvelope): void;
  };
  miniPlayer: {
    toggle(): Promise<void>;
    showMain(): Promise<void>;
    onVisibility?(handler: (visible: boolean) => void): () => void;
  };
  power: {
    onResumed(handler: () => void): () => void;
  };
  updater: {
    getState(): Promise<UpdaterState>;
    check(): Promise<boolean>;
    installAndRestart(): Promise<void>;
    openDownloadPage(): Promise<boolean>;
    onStatus(handler: (state: UpdaterState) => void): () => void;
  };
  diagnostics: {
    getCrashReporting(): Promise<CrashReportingState>;
    setCrashReporting(enabled: boolean): Promise<CrashReportingState>;
    /** Fire-and-forget; the main process drops it unless the user opted in. */
    report(report: RendererErrorReport): void;
  };
  aiDj?: import('./types').AiDjApi;
}

declare global {
  interface Window {
    desktop?: DesktopBridge;
  }
}
