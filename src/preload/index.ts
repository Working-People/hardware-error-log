import { contextBridge, ipcRenderer } from 'electron';
import { PreloadAPI } from '@shared/types';

const api: PreloadAPI = {
  projects: {
    list: () => ipcRenderer.invoke('projects:list'),
    create: (input) => ipcRenderer.invoke('projects:create', input),
    update: (id, input) => ipcRenderer.invoke('projects:update', id, input),
    delete: (id) => ipcRenderer.invoke('projects:delete', id),
  },
  mistakes: {
    list: (filters) => ipcRenderer.invoke('mistakes:list', filters),
    get: (id) => ipcRenderer.invoke('mistakes:get', id),
    create: (input) => ipcRenderer.invoke('mistakes:create', input),
    update: (id, input) => ipcRenderer.invoke('mistakes:update', id, input),
    delete: (id) => ipcRenderer.invoke('mistakes:delete', id),
  },
  attachments: {
    list: (mistakeId) => ipcRenderer.invoke('attachments:list', mistakeId),
    add: (input) => ipcRenderer.invoke('attachments:add', input),
    update: (id, input) => ipcRenderer.invoke('attachments:update', id, input),
    remove: (id) => ipcRenderer.invoke('attachments:remove', id),
    open: (id) => ipcRenderer.invoke('attachments:open', id),
  },
  dialog: {
    openFile: () => ipcRenderer.invoke('dialog:openFile'),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (input) => ipcRenderer.invoke('settings:update', input),
    testAiConnection: () => ipcRenderer.invoke('settings:testAiConnection'),
  },
  ai: {
    generateSummary: (mistakeId) => ipcRenderer.invoke('ai:generateSummary', mistakeId),
    getSummary: (mistakeId) => ipcRenderer.invoke('ai:getSummary', mistakeId),
    generateChecklist: (mistakeId) => ipcRenderer.invoke('ai:generateChecklist', mistakeId),
    findSimilarMistakes: (mistakeId) => ipcRenderer.invoke('ai:findSimilarMistakes', mistakeId),
    generateProjectReview: (projectId) => ipcRenderer.invoke('ai:generateProjectReview', projectId),
  },
  knowledge: {
    list: (filters) => ipcRenderer.invoke('knowledge:list', filters),
    get: (id) => ipcRenderer.invoke('knowledge:get', id),
    createFromMistake: (mistakeId) => ipcRenderer.invoke('knowledge:createFromMistake', mistakeId),
    update: (id, input) => ipcRenderer.invoke('knowledge:update', id, input),
    delete: (id) => ipcRenderer.invoke('knowledge:delete', id),
    exportMarkdown: (filters?: import('@shared/types').KnowledgeFilters) => ipcRenderer.invoke('knowledge:exportMarkdown', filters),
  },
  exchange: {
    exportAll: () => ipcRenderer.invoke('exchange:exportAll'),
    previewImport: () => ipcRenderer.invoke('exchange:previewImport'),
    applyImport: (sessionId: string) => ipcRenderer.invoke('exchange:applyImport', sessionId),
  },
};

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electronAPI', api);
  } catch (error) {
    console.error(error);
  }
} else {
  // @ts-ignore
  window.electronAPI = api;
}
