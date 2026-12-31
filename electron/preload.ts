import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from './ipc';
import type { DesktopBridge } from '../platform/desktopBridge';
import type { UpdaterState } from './updater';

const info = ipcRenderer.sendSync(IPC.app.info) as DesktopBridge['info'];

// Cached from load so a late subscriber (the desktop platform module loads
// asynchronously) still learns the current window visibility.
let windowVisible = true;
const windowVisibilityHandlers = new Set<(visible: boolean) => void>();
ipcRenderer.on(IPC.window.visibilityChanged, (_event, visible: unknown) => {
  windowVisible = visible !== false;
  for (const handler of windowVisibilityHandlers) handler(windowVisible);
});

const bridge: DesktopBridge = {
  info,
  app: {
    onOpenSettings: (handler: () => void) => {
      const listener = (): void => handler();
      ipcRenderer.on(IPC.app.openSettings, listener);
      return () => {
        ipcRenderer.removeListener(IPC.app.openSettings, listener);
      };
    },
  },
  window: {
    minimize: async () => {
      ipcRenderer.send(IPC.window.minimize);
    },
    toggleMaximize: async () => {
      ipcRenderer.send(IPC.window.toggleMaximize);
    },
    close: async () => {
      ipcRenderer.send(IPC.window.close);
    },
    isMaximized: () => ipcRenderer.invoke(IPC.window.isMaximized),
    isFullScreen: () => ipcRenderer.invoke(IPC.window.isFullScreen),
    onVisibilityChanged: (handler) => {
      windowVisibilityHandlers.add(handler);
      handler(windowVisible);
      return () => {
        windowVisibilityHandlers.delete(handler);
      };
    },
    onMaximizeChanged: (handler) => {
      const listener = (_event: Electron.IpcRendererEvent, maximized: unknown) => {
        handler(Boolean(maximized));
      };
      ipcRenderer.on(IPC.window.maximizeChanged, listener);
      return () => {
        ipcRenderer.removeListener(IPC.window.maximizeChanged, listener);
      };
    },
  },
  openExternal: (url: string) => ipcRenderer.invoke(IPC.app.openExternal, url),
  settings: {
    get: (key: string) => ipcRenderer.invoke(IPC.settings.get, key),
    set: (key: string, value: unknown) => ipcRenderer.invoke(IPC.settings.set, key, value),
  },
  vault: {
    get: (serverUrl: string) => ipcRenderer.invoke(IPC.vault.get, serverUrl),
    set: (credentials) => ipcRenderer.invoke(IPC.vault.set, credentials),
    clear: (serverUrl: string) => ipcRenderer.invoke(IPC.vault.clear, serverUrl),
    getSecret: (key: string) => ipcRenderer.invoke(IPC.vault.getSecret, key),
    setSecret: (key: string, value: string) =>
      ipcRenderer.invoke(IPC.vault.setSecret, key, value),
    clearSecret: (key: string) => ipcRenderer.invoke(IPC.vault.clearSecret, key),
  },
  http: {
    fetchJson: (url: string) => ipcRenderer.invoke(IPC.http.fetchJson, url),
    fetchText: (url: string) => ipcRenderer.invoke(IPC.http.fetchText, url),
    proxyUrl: (url: string) => `app://nebula/proxy?u=${encodeURIComponent(url)}`,
  },
  playback: {
    onCommand: (handler) => {
      const listener = (_event: Electron.IpcRendererEvent, envelope: unknown) => {
        handler(envelope as Parameters<typeof handler>[0]);
      };
      ipcRenderer.on(IPC.playback.command, listener);
      return () => {
        ipcRenderer.removeListener(IPC.playback.command, listener);
      };
    },
    publishDjEnergy: (energy) => ipcRenderer.send(IPC.playback.djEnergy, energy),
    onDjEnergy: (handler) => {
      const listener = (_event: Electron.IpcRendererEvent, energy: number) => handler(energy);
      ipcRenderer.on(IPC.playback.djEnergyToClient, listener);
      return () => ipcRenderer.removeListener(IPC.playback.djEnergyToClient, listener);
    },
    publishSnapshot: (snapshot) => ipcRenderer.send(IPC.playback.snapshot, snapshot),
    onSnapshot: (handler) => {
      const listener = (_event: Electron.IpcRendererEvent, snapshot: unknown) => {
        handler(snapshot as Parameters<typeof handler>[0]);
      };
      ipcRenderer.on(IPC.playback.snapshotToClient, listener);
      return () => {
        ipcRenderer.removeListener(IPC.playback.snapshotToClient, listener);
      };
    },
    sendCommand: (envelope) => ipcRenderer.send(IPC.playback.clientCommand, envelope),
  },
  miniPlayer: {
    toggle: () => ipcRenderer.invoke(IPC.miniPlayer.toggle),
    onVisibility: (handler) => {
      const listener = (_event: Electron.IpcRendererEvent, visible: boolean) => handler(visible);
      ipcRenderer.on(IPC.miniPlayer.visibility, listener);
      return () => ipcRenderer.removeListener(IPC.miniPlayer.visibility, listener);
    },
    showMain: () => ipcRenderer.invoke(IPC.miniPlayer.showMain),
  },
  power: {
    onResumed: (handler: () => void) => {
      const listener = (): void => handler();
      ipcRenderer.on(IPC.power.resumed, listener);
      return () => {
        ipcRenderer.removeListener(IPC.power.resumed, listener);
      };
    },
  },
  updater: {
    getState: () => ipcRenderer.invoke(IPC.updater.getState) as Promise<UpdaterState>,
    check: () => ipcRenderer.invoke(IPC.updater.check) as Promise<boolean>,
    installAndRestart: () => ipcRenderer.invoke(IPC.updater.installAndRestart),
    openDownloadPage: () =>
      ipcRenderer.invoke(IPC.updater.openDownloadPage) as Promise<boolean>,
    onStatus: (handler: (state: UpdaterState) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: unknown) => {
        handler(state as UpdaterState);
      };
      ipcRenderer.on(IPC.updater.status, listener);
      return () => {
        ipcRenderer.removeListener(IPC.updater.status, listener);
      };
    },
  },
  diagnostics: {
    getCrashReporting: () => ipcRenderer.invoke(IPC.diagnostics.getCrashReporting),
    setCrashReporting: (enabled: boolean) => ipcRenderer.invoke(IPC.diagnostics.setCrashReporting, enabled),
    report: (report) => ipcRenderer.send(IPC.diagnostics.report, report),
  },
  aiDj: info.os === 'win32' ? {
    modelsStatus: () => ipcRenderer.invoke(IPC.aiDj.modelsStatus),
    downloadModels: () => ipcRenderer.invoke(IPC.aiDj.downloadModels),
    cancelDownload: () => ipcRenderer.invoke(IPC.aiDj.cancelDownload),
    onModelsStatus: (handler) => {
      const listener = (_event: Electron.IpcRendererEvent, state: import('./aiDj/localProtocol').DjModelStatus) => handler(state);
      ipcRenderer.on(IPC.aiDj.modelsChanged, listener);
      return () => { ipcRenderer.removeListener(IPC.aiDj.modelsChanged, listener); };
    },
    readiness: () => ipcRenderer.invoke(IPC.aiDj.readiness),
    prepare: (request) => ipcRenderer.invoke(IPC.aiDj.prepare, request),
    preview: (voice) => ipcRenderer.invoke(IPC.aiDj.preview, voice),
    curate: (request) => ipcRenderer.invoke(IPC.aiDj.curate, request),
    cancel: () => ipcRenderer.invoke(IPC.aiDj.cancel),
  } : undefined,
};

contextBridge.exposeInMainWorld('desktop', bridge);
