const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('xp', {
  send: (channel) => {
    if (['next', 'prev', 'blank', 'close-projector', 'projector-ready'].includes(channel)) ipcRenderer.send(channel);
  },
  openProjector: (id) => ipcRenderer.send('open-projector', id),
  on: (channel, fn) => {
    if (['state', 'displays', 'slide'].includes(channel)) ipcRenderer.on(channel, (_e, data) => fn(data));
  }
});
