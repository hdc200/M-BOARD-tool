// 업무도구 화면에 ERP 연결 기능만 열어 줌 (window.MBERP)
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('MBERP', {
  status: () => ipcRenderer.invoke('erp:status'),
  login: (email, password, remember) => ipcRenderer.invoke('erp:login', email, password, remember),
  logout: () => ipcRenderer.invoke('erp:logout'),
  webLogin: () => ipcRenderer.invoke('erp:webLogin'),
  get: (p) => ipcRenderer.invoke('erp:get', p),
  cal: (method, p, body) => ipcRenderer.invoke('erp:cal', method, p, body),
  openFill: (o) => ipcRenderer.invoke('erp:openFill', o),
  openUpload: (o) => ipcRenderer.invoke('erp:openUpload', o),
  open: (p) => ipcRenderer.invoke('erp:open', p),
  pdf: (html) => ipcRenderer.invoke('pdf:make', html)
});
