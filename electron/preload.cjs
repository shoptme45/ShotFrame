'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('shotframeDesktop', {
  isElectron: true,
  versions: {
    electron: process.versions.electron || '',
    node: process.versions.node || '',
  },
  getInfo: () => ipcRenderer.invoke('shotframe:get-info'),
  selectWorkspace: () => ipcRenderer.invoke('shotframe:select-workspace'),
  resetToBundled: () => ipcRenderer.invoke('shotframe:reset-bundled'),
  openWorkspaceFolder: () => ipcRenderer.invoke('shotframe:open-workspace-folder'),
  revealPath: (targetPath) => ipcRenderer.invoke('shotframe:reveal-path', targetPath),
  openExternal: (url) => ipcRenderer.invoke('shotframe:open-external', url),
  restartBackend: () => ipcRenderer.invoke('shotframe:restart-backend'),
});
