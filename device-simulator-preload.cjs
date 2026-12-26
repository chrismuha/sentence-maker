const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nativeDevicePreview', {
  navigate: (id,url)=>ipcRenderer.invoke('device-preview:navigate',{id,url}),
  activate: state=>ipcRenderer.invoke('device-preview:activate',state),
  close: id=>ipcRenderer.invoke('device-preview:close',id),
  onState: callback=>{ const listener=(_event,state)=>callback(state); ipcRenderer.on('device-preview:state',listener); return ()=>ipcRenderer.removeListener('device-preview:state',listener); },
});
