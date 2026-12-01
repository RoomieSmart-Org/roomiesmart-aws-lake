const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('roomieConfig', {
  getConfig: () => ipcRenderer.invoke('get-server-config'),
  saveServerUrl: (url) => ipcRenderer.invoke('save-server-url', url),
  retryConnection: () => ipcRenderer.invoke('retry-connection'),
});
