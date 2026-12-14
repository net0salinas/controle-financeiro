// Ponte segura entre a interface (Next exportado) e o processo principal.
// A janela usa contextIsolation + sandbox; aqui só expomos o necessário.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('valdasDesktop', {
  versao: () => ipcRenderer.invoke('valdas:versao'),
  buscarAtualizacao: () => ipcRenderer.invoke('valdas:buscar-atualizacao')
});
