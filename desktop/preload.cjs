const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('printDeskAgent', {
  isDesktop: true,
  getPrinters: () => ipcRenderer.invoke('printers:list'),
  printFile: options => ipcRenderer.invoke('print:file', options)
});
