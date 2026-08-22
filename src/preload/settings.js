// preload/settings.js pont reglages main

'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const petListeners = [];
ipcRenderer.on('pet:state', (event, state) => petListeners.forEach((fn) => fn(state)));

contextBridge.exposeInMainWorld('settingsApi', {
  get: () => ipcRenderer.invoke('settings:get'),
  save: (patch) => ipcRenderer.invoke('settings:save', patch),
  testKey: (apiKey) => ipcRenderer.invoke('settings:test-key', { apiKey }),
  listModels: () => ipcRenderer.invoke('settings:list-models'),
  usage: () => ipcRenderer.invoke('settings:usage'),
  testCapture: () => ipcRenderer.invoke('settings:test-capture'),
  voiceInfo: () => ipcRenderer.invoke('settings:voice-info'),
  voiceTest: () => ipcRenderer.invoke('settings:voice-test'),
  resetPet: () => ipcRenderer.invoke('settings:reset-pet'),
  clearHistory: () => ipcRenderer.invoke('settings:clear-history'),
  openConfigFolder: () => ipcRenderer.send('settings:open-config-folder'),
  openExternal: (url) => ipcRenderer.send('settings:open-external', url),
  close: () => ipcRenderer.send('settings:close'),
  minimize: () => ipcRenderer.send('settings:minimize'),
  recenterPet: () => ipcRenderer.send('settings:recenter-pet'),
  quitApp: () => ipcRenderer.send('app:quit'),
  onPetState: (fn) => petListeners.push(fn)
});
