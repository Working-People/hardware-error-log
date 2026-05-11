import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron';
import { join } from 'path';
import { initDb, seedDemoData } from './db';
import { hasApiKey, setApiKey } from './secrets';
import {
  listProjects,
  createProject,
  updateProject,
  deleteProject,
  listMistakes,
  getMistake,
  createMistake,
  updateMistake,
  deleteMistake,
  listAttachments,
  addAttachment,
  updateAttachment,
  getAttachment,
  removeAttachment,
  getSettings,
  updateSettings,
  saveAiSummary,
  getAiSummary,
  listKnowledge,
  getKnowledge,
  createKnowledgeFromMistake,
  updateKnowledge,
  deleteKnowledge,
} from './repositories';
import { generateAiSummary, testAiConnection, generateChecklist, generateProjectReview } from './ai';
import { findSimilarMistakes } from './similarity';
import { formatKnowledgeMarkdown, writeKnowledgeMarkdown } from './knowledgeExport';
import { exportAllPackages } from './exchange/exportPackage';
import { previewImportPackage, applyImportPackage } from './exchange/importPackage';
import {
  ProjectInput,
  MistakeCardInput,
  AttachmentInput,
  AttachmentUpdateInput,
  SettingsInput,
  MistakeFilters,
  KnowledgeFilters,
  KnowledgeEntryInput,
  KnowledgeExportResult,
  FullExportResult,
  ImportPreviewResult,
  ImportApplyResult,
} from '@shared/types';

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
    },
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: 'deny' };
  });

  if (process.env['NODE_ENV'] === 'development' && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL']);
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

app.whenReady().then(async () => {
  app.setName('硬件工程师像素错题本');

  app.on('browser-window-created', (_, window) => {
    void window;
  });

  await initDb();
  seedDemoData();

  setupIpc();

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

function setupIpc(): void {
  ipcMain.handle('projects:list', () => listProjects());
  ipcMain.handle('projects:create', (_event, input: ProjectInput) => createProject(input));
  ipcMain.handle('projects:update', (_event, id: number, input: ProjectInput) => updateProject(id, input));
  ipcMain.handle('projects:delete', (_event, id: number) => deleteProject(id));

  ipcMain.handle('mistakes:list', (_event, filters?: MistakeFilters) => listMistakes(filters));
  ipcMain.handle('mistakes:get', (_event, id: number) => getMistake(id));
  ipcMain.handle('mistakes:create', (_event, input: MistakeCardInput) => createMistake(input));
  ipcMain.handle('mistakes:update', (_event, id: number, input: MistakeCardInput) => updateMistake(id, input));
  ipcMain.handle('mistakes:delete', (_event, id: number) => deleteMistake(id));

  ipcMain.handle('attachments:list', (_event, mistakeId: number) => listAttachments(mistakeId));
  ipcMain.handle('attachments:add', (_event, input: AttachmentInput) => addAttachment(input));
  ipcMain.handle('attachments:update', (_event, id: number, input: AttachmentUpdateInput) => updateAttachment(id, input));
  ipcMain.handle('attachments:remove', (_event, id: number) => removeAttachment(id));

  ipcMain.handle('settings:get', () => {
    const s = getSettings();
    return { ...s, hasApiKey: hasApiKey() };
  });
  ipcMain.handle('settings:update', (_event, input: SettingsInput) => {
    if (input.clearApiKey === true) {
      setApiKey(undefined);
    } else if (input.apiKey?.trim()) {
      setApiKey(input.apiKey.trim());
    }
    const s = updateSettings(input);
    return { ...s, hasApiKey: hasApiKey() };
  });
  ipcMain.handle('settings:testAiConnection', async () => {
    return testAiConnection();
  });

  ipcMain.handle('ai:generateSummary', async (_event, mistakeId: number) => {
    const result = await generateAiSummary(mistakeId);
    saveAiSummary(mistakeId, result);
    return result;
  });
  ipcMain.handle('ai:getSummary', (_event, mistakeId: number) => {
    return getAiSummary(mistakeId);
  });
  ipcMain.handle('ai:generateChecklist', async (_event, mistakeId: number) => {
    return generateChecklist(mistakeId);
  });
  ipcMain.handle('ai:findSimilarMistakes', (_event, mistakeId: number) => {
    return findSimilarMistakes(mistakeId);
  });
  ipcMain.handle('ai:generateProjectReview', async (_event, projectId: number) => {
    return generateProjectReview(projectId);
  });

  ipcMain.handle('attachments:open', async (_event, id: number) => {
    try {
      const att = getAttachment(id);
      if (!att) return { success: false, message: '附件不存在' };
      if (!att.filePath.trim()) return { success: false, message: '附件路径为空' };
      if (att.filePath.startsWith('http://') || att.filePath.startsWith('https://')) {
        await shell.openExternal(att.filePath);
      } else {
        const result = await shell.openPath(att.filePath);
        if (result !== '') return { success: false, message: `打开失败: ${result}` };
      }
      return { success: true, message: '已打开' };
    } catch (err) {
      return { success: false, message: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('dialog:openFile', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('knowledge:list', (_event, filters?: KnowledgeFilters) => listKnowledge(filters));
  ipcMain.handle('knowledge:get', (_event, id: number) => getKnowledge(id));
  ipcMain.handle('knowledge:createFromMistake', (_event, mistakeId: number) => createKnowledgeFromMistake(mistakeId));
  ipcMain.handle('knowledge:update', (_event, id: number, input: KnowledgeEntryInput) => updateKnowledge(id, input));
  ipcMain.handle('knowledge:delete', (_event, id: number) => deleteKnowledge(id));

  ipcMain.handle('exchange:exportAll', async (): Promise<FullExportResult> => {
    return exportAllPackages();
  });

  ipcMain.handle('exchange:previewImport', async (): Promise<ImportPreviewResult> => {
    return previewImportPackage();
  });

  ipcMain.handle('exchange:applyImport', async (_event, sessionId: string): Promise<ImportApplyResult> => {
    return applyImportPackage(sessionId);
  });

  ipcMain.handle('knowledge:exportMarkdown', async (_event, filters?: KnowledgeFilters): Promise<KnowledgeExportResult> => {
    try {
      const now = new Date();
      const dateStr = now.toISOString().slice(0, 10);
      const result = await dialog.showSaveDialog({
        defaultPath: `复盘知识库-${dateStr}.md`,
        filters: [
          { name: 'Markdown', extensions: ['md'] },
          { name: 'All Files', extensions: ['*'] },
        ],
      });

      if (result.canceled || !result.filePath) {
        return { success: false, canceled: true, count: 0, message: '已取消导出' };
      }

      const entries = await listKnowledge(filters);
      if (entries.length === 0) {
        return { success: false, count: 0, message: '知识库为空，无可导出条目' };
      }

      const markdown = formatKnowledgeMarkdown(entries, now);
      writeKnowledgeMarkdown(result.filePath, markdown);

      return {
        success: true,
        filePath: result.filePath,
        count: entries.length,
        message: `已导出 ${entries.length} 条知识条目`,
      };
    } catch (err) {
      return {
        success: false,
        count: 0,
        message: err instanceof Error ? err.message : String(err),
      };
    }
  });
}
