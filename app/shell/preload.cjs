// The few things her page may ask of the window around it. Nothing else of the PC is reachable from here.
const { contextBridge, ipcRenderer } = require('electron');
if (process.isMainFrame) contextBridge.exposeInMainWorld('shell', { idle: () => ipcRenderer.invoke('idle'),
  desk: (on) => ipcRenderer.send('desk', !!on), spot: (x, y, w, h) => ipcRenderer.send('spot', +x, +y, +w, +h), through: (on) => ipcRenderer.send('through', !!on), focus: (on) => ipcRenderer.send('focus', !!on), main: (how) => ipcRenderer.send('main', String(how)), hot: (k) => ipcRenderer.invoke('hot', String(k)),
  perch: (l) => ipcRenderer.send('perch', String(l)), pick: (id, sound) => ipcRenderer.send('pick', String(id), !!sound), hide: (on) => ipcRenderer.send('veil', !!on), mini: () => ipcRenderer.send('mini'), first: () => ipcRenderer.send('first'), health: () => ipcRenderer.invoke('health'), screens: () => ipcRenderer.invoke('screens'),
  on: (f) => { for (const k of ['cursor', 'screens', 'perch', 'quick', 'mute', 'call', 'sources', 'deskgone', 'miniclose', 'clock', 'sceneVisible']) ipcRenderer.on(k, (e, d) => f(k, d)); },
});
