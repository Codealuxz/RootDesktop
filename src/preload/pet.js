// preload/pet.js pont overlay main

'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const EVENTS = {
  onPetState: 'pet:state',
  onConfig: 'config:changed',
  onSystem: 'system:event',
  onSay: 'root:say',
  onCommand: 'root:command',
  onWindows: 'windows:list',
  onCursor: 'cursor:move'
};

const api = {
  bootstrap: () => ipcRenderer.invoke('app:bootstrap'),
  setInteractive: (value) => ipcRenderer.send('overlay:interactive', Boolean(value)),
  getState: () => ipcRenderer.invoke('pet:state'),
  action: (type, payload) => ipcRenderer.invoke('pet:action', Object.assign({ type }, payload || {})),
  debugState: (patch) => ipcRenderer.invoke('pet:debug', patch),
  chat: (text) => ipcRenderer.invoke('chat:send', { text }),
  look: (options) => ipcRenderer.invoke('vision:look', options || {}),
  spontaneous: (context) => ipcRenderer.invoke('root:spontaneous', { context }),
  openSettings: () => ipcRenderer.send('settings:open'),
  speak: (text, cachedOnly) => ipcRenderer.invoke('voice:speak', { text, cachedOnly }),
  lines: () => ipcRenderer.sendSync('lines:read'),
  windowAction: (command, id) => ipcRenderer.send('windows:action', { command, id }),
  windowMove: (id, x, y) => ipcRenderer.send('windows:move', { id, x, y })
};

for (const [name, channel] of Object.entries(EVENTS)) {
  const listeners = [];
  ipcRenderer.on(channel, (event, payload) => listeners.forEach((fn) => fn(payload)));
  api[name] = (fn) => listeners.push(fn);
}

contextBridge.exposeInMainWorld('root', api);
