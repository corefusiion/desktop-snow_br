const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('snow', {
  on: (channel, fn) => {
    if (['state', 'cursor', 'settings', 'clear', 'status', 'event', 'spawn-digger'].includes(channel)) {
      ipcRenderer.on(channel, (_e, data) => fn(data));
    }
  },
  set: patch => ipcRenderer.send('set', patch),
  clear: () => ipcRenderer.send('clear'),
  quit: () => ipcRenderer.send('quit'),
  hidePanel: () => ipcRenderer.send('hide-panel'),
  status: text => ipcRenderer.send('status', text),
  mouse: want => ipcRenderer.send('mouse', !!want),
  panelHeight: h => ipcRenderer.send('panel-height', h),
  triggerEvent: kind => ipcRenderer.send('trigger-event', kind),
  spawnDigger: () => ipcRenderer.send('spawn-digger'),
});
