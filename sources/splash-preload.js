const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('splashApi', { onStatus: cb => ipcRenderer.on('splash:status', (_, t) => cb(t)) });
