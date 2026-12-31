/**
 * IPC channel names shared by the main process and the preload script.
 * Kept in a single module so both sides can never drift.
 */
export const IPC = {
  app: {
    info: 'nebula:app:info',
    openExternal: 'nebula:app:open-external',
    openSettings: 'nebula:app:open-settings',
  },
  window: {
    minimize: 'nebula:window:minimize',
    toggleMaximize: 'nebula:window:toggle-maximize',
    close: 'nebula:window:close',
    isMaximized: 'nebula:window:is-maximized',
    isFullScreen: 'nebula:window:is-full-screen',
    maximizeChanged: 'nebula:window:maximize-changed',
    visibilityChanged: 'nebula:window:visibility-changed',
  },
  settings: {
    get: 'nebula:settings:get',
    set: 'nebula:settings:set',
  },
  vault: {
    get: 'nebula:vault:get',
    set: 'nebula:vault:set',
    clear: 'nebula:vault:clear',
    getSecret: 'nebula:vault:get-secret',
    setSecret: 'nebula:vault:set-secret',
    clearSecret: 'nebula:vault:clear-secret',
  },
  http: {
    fetchJson: 'nebula:http:fetch-json',
    fetchText: 'nebula:http:fetch-text',
  },
  playback: {
    command: 'nebula:playback:command',
    snapshot: 'nebula:playback:snapshot',
    djEnergy: 'nebula:playback:dj-energy',
    djEnergyToClient: 'nebula:playback:dj-energy-to-client',
    snapshotToClient: 'nebula:playback:snapshot-to-client',
    clientCommand: 'nebula:playback:client-command',
  },
  miniPlayer: {
    toggle: 'nebula:mini-player:toggle',
    visibility: 'nebula:mini-player:visibility',
    showMain: 'nebula:mini-player:show-main',
  },
  power: {
    resumed: 'nebula:power:resumed',
  },
  updater: {
    getState: 'nebula:updater:get-state',
    check: 'nebula:updater:check',
    installAndRestart: 'nebula:updater:install-and-restart',
    openDownloadPage: 'nebula:updater:open-download-page',
    status: 'nebula:updater:status',
  },
  diagnostics: {
    getCrashReporting: 'nebula:diagnostics:get-crash-reporting',
    setCrashReporting: 'nebula:diagnostics:set-crash-reporting',
    report: 'nebula:diagnostics:report',
  },
  aiDj: {
    modelsStatus: 'nebula:aiDj:modelsStatus',
    downloadModels: 'nebula:aiDj:downloadModels',
    cancelDownload: 'nebula:aiDj:cancelDownload',
    modelsChanged: 'nebula:aiDj:modelsChanged',
    readiness: 'nebula:aiDj:readiness',
    prepare: 'nebula:aiDj:prepare',
    preview: 'nebula:aiDj:preview',
    curate: 'nebula:aiDj:curate',
    cancel: 'nebula:aiDj:cancel',
  },
} as const;

export type IpcChannel = (typeof IPC)[keyof typeof IPC][keyof (typeof IPC)[keyof typeof IPC]];
