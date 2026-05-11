import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { app, dialog } from 'electron';
import AdmZip from 'adm-zip';
import {
  ExchangeData,
  ImportPreviewResult,
  ImportApplyResult,
  ImportConflict,
  ImportDuplicate,
} from '@shared/types';
import { EXCHANGE_FORMAT, EXCHANGE_SCHEMA_VERSION, packagePaths } from './packageFormat';
import {
  projectFingerprint,
  mistakeFingerprint,
  knowledgeFingerprint,
} from './fingerprint';
import { getDb } from '../db';
import {
  listAllProjectsForExport,
  listAllMistakesForExport,
  listAllAttachmentsForExport,
  listAllAiSummariesForExport,
  listAllKnowledgeForExport,
  findProjectByUuid,
  findMistakeByUuid,
  findAttachmentByUuid,
  findKnowledgeByUuid,
  getAiSummary,
  createProjectFromImport,
  createMistakeFromImport,
  createAttachmentFromImport,
  createAiSummaryFromImport,
  createKnowledgeFromImport,
} from '../repositories';

interface ImportSession {
  data: ExchangeData;
  zipFilePath: string;
  createdAt: number;
}

const sessions = new Map<string, ImportSession>();
const SESSION_TTL_MS = 30 * 60 * 1000;

function generateSessionId(): string {
  return `session-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function cleanupSessions(): void {
  const now = Date.now();
  for (const [id, session] of sessions) {
    if (now - session.createdAt > SESSION_TTL_MS) {
      sessions.delete(id);
    }
  }
}

function getManagedAttachmentsDir(): string {
  return join(app.getPath('userData'), 'managed-attachments');
}

function safeWriteBuffer(destPath: string, buffer: Buffer): boolean {
  try {
    mkdirSync(join(destPath, '..'), { recursive: true });
    writeFileSync(destPath, buffer);
    return true;
  } catch {
    return false;
  }
}

export async function previewImportPackage(): Promise<ImportPreviewResult> {
  cleanupSessions();

  const result = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [
      { name: 'HELX Exchange Package', extensions: ['helx.zip', 'zip'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });

  if (result.canceled || result.filePaths.length === 0) {
    return { success: false, canceled: true, message: '已取消导入', summary: { newProjects: 0, newMistakes: 0, newAttachments: 0, newAiSummaries: 0, newKnowledgeEntries: 0, skipped: 0, conflicts: 0, missingAttachments: 0 }, conflicts: [], duplicates: [], missingAttachments: [] };
  }

  const zipFilePath = result.filePaths[0];

  try {
    const zip = new AdmZip(zipFilePath);
    const manifestEntry = zip.getEntry(packagePaths.manifest);
    if (!manifestEntry) {
      return { success: false, message: '无效的交换包：缺少 manifest.json', summary: { newProjects: 0, newMistakes: 0, newAttachments: 0, newAiSummaries: 0, newKnowledgeEntries: 0, skipped: 0, conflicts: 0, missingAttachments: 0 }, conflicts: [], duplicates: [], missingAttachments: [] };
    }

    const manifest = JSON.parse(manifestEntry.getData().toString('utf-8'));
    if (manifest.format !== EXCHANGE_FORMAT || manifest.schemaVersion !== EXCHANGE_SCHEMA_VERSION) {
      return { success: false, message: `不支持的交换包格式: ${manifest.format} v${manifest.schemaVersion}`, summary: { newProjects: 0, newMistakes: 0, newAttachments: 0, newAiSummaries: 0, newKnowledgeEntries: 0, skipped: 0, conflicts: 0, missingAttachments: 0 }, conflicts: [], duplicates: [], missingAttachments: [] };
    }

    const dataEntry = zip.getEntry(packagePaths.data);
    if (!dataEntry) {
      return { success: false, message: '无效的交换包：缺少 data.json', summary: { newProjects: 0, newMistakes: 0, newAttachments: 0, newAiSummaries: 0, newKnowledgeEntries: 0, skipped: 0, conflicts: 0, missingAttachments: 0 }, conflicts: [], duplicates: [], missingAttachments: [] };
    }

    const data: ExchangeData = JSON.parse(dataEntry.getData().toString('utf-8'));

    // Load local data for comparison
    const [localProjects, localMistakes, localAttachments, localAiSummaries, localKnowledge] = await Promise.all([
      listAllProjectsForExport(),
      listAllMistakesForExport(),
      listAllAttachmentsForExport(),
      listAllAiSummariesForExport(),
      listAllKnowledgeForExport(),
    ]);

    const localProjectUuids = new Set(localProjects.map((p) => p.uuid).filter(Boolean));
    const localMistakeUuids = new Set(localMistakes.map((m) => m.uuid).filter(Boolean));
    const localAttachmentUuids = new Set(localAttachments.map((a) => a.uuid).filter(Boolean));
    const localAiSummaryUuids = new Set(localAiSummaries.map((s) => s.uuid).filter(Boolean));
    const localKnowledgeUuids = new Set(localKnowledge.map((k) => k.uuid).filter(Boolean));

    const localProjectFingerprints = new Set(localProjects.map((p) => projectFingerprint(p.name, p.description)));
    const localMistakeFingerprints = new Set(localMistakes.map((m) => mistakeFingerprint(m.title, m.stage, m.symptom, m.rootCause, m.fix, m.lesson, m.prevention)));
    const localKnowledgeFingerprints = new Set(localKnowledge.map((k) => knowledgeFingerprint(k.title, k.problemPattern, k.rootCausePattern, k.lesson, k.checklist)));

    let newProjects = 0, newMistakes = 0, newAttachments = 0, newAiSummaries = 0, newKnowledgeEntries = 0;
    let skipped = 0, conflictsCount = 0, missingAttachments = 0;
    const conflicts: ImportConflict[] = [];
    const duplicates: ImportDuplicate[] = [];
    const missingAtts: { uuid: string; label: string; reason: string }[] = [];

    for (const p of data.projects) {
      if (localProjectUuids.has(p.uuid)) {
        const local = findProjectByUuid(p.uuid);
        if (local && projectFingerprint(local.name, local.description) !== projectFingerprint(p.name, p.description)) {
          conflicts.push({ type: 'project', uuid: p.uuid, reason: 'UUID 相同但内容不同' });
          conflictsCount++;
        } else {
          skipped++;
        }
      } else if (localProjectFingerprints.has(projectFingerprint(p.name, p.description))) {
        duplicates.push({ type: 'project', uuid: p.uuid, reason: '内容指纹相同，视为重复' });
        skipped++;
      } else {
        newProjects++;
      }
    }

    for (const m of data.mistakes) {
      if (localMistakeUuids.has(m.uuid)) {
        const local = findMistakeByUuid(m.uuid);
        if (local && mistakeFingerprint(local.title, local.stage, local.symptom, local.rootCause, local.fix, local.lesson, local.prevention) !== mistakeFingerprint(m.title, m.stage, m.symptom, m.rootCause, m.fix, m.lesson, m.prevention)) {
          conflicts.push({ type: 'mistake', uuid: m.uuid, reason: 'UUID 相同但内容不同' });
          conflictsCount++;
        } else {
          skipped++;
        }
      } else if (localMistakeFingerprints.has(mistakeFingerprint(m.title, m.stage, m.symptom, m.rootCause, m.fix, m.lesson, m.prevention))) {
        duplicates.push({ type: 'mistake', uuid: m.uuid, reason: '内容指纹相同，视为重复' });
        skipped++;
      } else {
        newMistakes++;
      }
    }

    for (const a of data.attachments) {
      if (localAttachmentUuids.has(a.uuid)) {
        skipped++;
      } else {
        newAttachments++;
        if (!a.packagePath) {
          missingAttachments++;
          missingAtts.push({ uuid: a.uuid, label: a.label, reason: '导出包中未包含原文件' });
        }
      }
    }

    for (const s of data.aiSummaries) {
      if (localAiSummaryUuids.has(s.uuid)) {
        skipped++;
      } else {
        newAiSummaries++;
      }
    }

    for (const k of data.knowledgeEntries) {
      if (localKnowledgeUuids.has(k.uuid)) {
        const local = findKnowledgeByUuid(k.uuid);
        if (local && knowledgeFingerprint(local.title, local.problemPattern, local.rootCausePattern, local.lesson, local.checklist) !== knowledgeFingerprint(k.title, k.problemPattern, k.rootCausePattern, k.lesson, k.checklist)) {
          conflicts.push({ type: 'knowledgeEntry', uuid: k.uuid, reason: 'UUID 相同但内容不同' });
          conflictsCount++;
        } else {
          skipped++;
        }
      } else if (localKnowledgeFingerprints.has(knowledgeFingerprint(k.title, k.problemPattern, k.rootCausePattern, k.lesson, k.checklist))) {
        duplicates.push({ type: 'knowledgeEntry', uuid: k.uuid, reason: '内容指纹相同，视为重复' });
        skipped++;
      } else {
        newKnowledgeEntries++;
      }
    }

    // Simulate project/mistake mapping for preview consistency
    const previewProjectMap = new Map<string, boolean>();
    for (const p of data.projects) {
      if (localProjectUuids.has(p.uuid) || localProjectFingerprints.has(projectFingerprint(p.name, p.description))) {
        previewProjectMap.set(p.uuid, true);
      } else {
        previewProjectMap.set(p.uuid, true); // will be newly created
      }
    }

    const previewMistakeMap = new Map<string, boolean>();
    for (const m of data.mistakes) {
      if (localMistakeUuids.has(m.uuid) || localMistakeFingerprints.has(mistakeFingerprint(m.title, m.stage, m.symptom, m.rootCause, m.fix, m.lesson, m.prevention))) {
        previewMistakeMap.set(m.uuid, true);
      } else if (previewProjectMap.has(m.projectUuid)) {
        previewMistakeMap.set(m.uuid, true); // will be newly created (project exists)
      } else {
        previewMistakeMap.set(m.uuid, false); // orphaned: no project mapping
      }
    }

    // Recount mistakes/attachments/aiSummaries/knowledge with parent mapping awareness
    let orphanedMistakes = 0;
    for (const m of data.mistakes) {
      if (previewMistakeMap.get(m.uuid) === false) {
        if (!localMistakeUuids.has(m.uuid) && !localMistakeFingerprints.has(mistakeFingerprint(m.title, m.stage, m.symptom, m.rootCause, m.fix, m.lesson, m.prevention))) {
          orphanedMistakes++;
          newMistakes--;
          skipped++;
        }
      }
    }

    for (const a of data.attachments) {
      if (localAttachmentUuids.has(a.uuid)) continue;
      if (!previewMistakeMap.get(a.mistakeUuid)) {
        newAttachments--;
        skipped++;
        missingAtts.push({ uuid: a.uuid, label: a.label, reason: '父级错题无映射' });
      }
    }

    for (const s of data.aiSummaries) {
      if (localAiSummaryUuids.has(s.uuid)) continue;
      if (!previewMistakeMap.get(s.mistakeUuid)) {
        newAiSummaries--;
        skipped++;
      }
    }

    for (const k of data.knowledgeEntries) {
      if (localKnowledgeUuids.has(k.uuid)) continue;
      if (localKnowledgeFingerprints.has(knowledgeFingerprint(k.title, k.problemPattern, k.rootCausePattern, k.lesson, k.checklist))) continue;
      if (!previewMistakeMap.get(k.mistakeUuid)) {
        newKnowledgeEntries--;
        skipped++;
      }
    }

    const sessionId = generateSessionId();
    sessions.set(sessionId, { data, zipFilePath, createdAt: Date.now() });

    return {
      success: true,
      sessionId,
      message: '预览完成',
      summary: {
        newProjects,
        newMistakes: Math.max(0, newMistakes),
        newAttachments: Math.max(0, newAttachments),
        newAiSummaries: Math.max(0, newAiSummaries),
        newKnowledgeEntries: Math.max(0, newKnowledgeEntries),
        skipped,
        conflicts: conflictsCount,
        missingAttachments: missingAtts.length,
      },
      conflicts,
      duplicates,
      missingAttachments: missingAtts,
    };
  } catch (err) {
    return { success: false, message: err instanceof Error ? err.message : String(err), summary: { newProjects: 0, newMistakes: 0, newAttachments: 0, newAiSummaries: 0, newKnowledgeEntries: 0, skipped: 0, conflicts: 0, missingAttachments: 0 }, conflicts: [], duplicates: [], missingAttachments: [] };
  }
}

export async function applyImportPackage(sessionId: string): Promise<ImportApplyResult> {
  cleanupSessions();

  const session = sessions.get(sessionId);
  if (!session) {
    return { success: false, message: '导入会话已过期或不存在', created: { projects: 0, mistakes: 0, attachments: 0, aiSummaries: 0, knowledgeEntries: 0 }, skipped: 0, conflicts: 0, missingAttachments: 0 };
  }

  const { data, zipFilePath } = session;
  let createdProjects = 0, createdMistakes = 0, createdAttachments = 0, createdAiSummaries = 0, createdKnowledge = 0;
  let skipped = 0, conflicts = 0, missingAttachments = 0;
  const skippedDetails: { type: string; uuid: string; reason: string }[] = [];

  const projectUuidMap = new Map<string, number>();
  const mistakeUuidMap = new Map<string, number>();

  // Recompute local fingerprints for apply-phase dedup
  const localProjects = listAllProjectsForExport();
  const localMistakes = listAllMistakesForExport();
  const localKnowledge = listAllKnowledgeForExport();
  const localProjectFingerprints = new Set(localProjects.map((p) => projectFingerprint(p.name, p.description)));
  const localMistakeFingerprints = new Set(localMistakes.map((m) => mistakeFingerprint(m.title, m.stage, m.symptom, m.rootCause, m.fix, m.lesson, m.prevention)));
  const localKnowledgeFingerprints = new Set(localKnowledge.map((k) => knowledgeFingerprint(k.title, k.problemPattern, k.rootCausePattern, k.lesson, k.checklist)));

  // Fingerprint -> local ID maps for dedup cross-referencing
  const localProjectFpToId = new Map(localProjects.map((p) => [projectFingerprint(p.name, p.description), p.id]));
  const localMistakeFpToId = new Map(localMistakes.map((m) => [mistakeFingerprint(m.title, m.stage, m.symptom, m.rootCause, m.fix, m.lesson, m.prevention), m.id]));

  try {
    const db = getDb();
    db.prepare('BEGIN').run();

    // Import projects
    for (const p of data.projects) {
      const existing = findProjectByUuid(p.uuid);
      if (existing) {
        if (projectFingerprint(existing.name, existing.description) !== projectFingerprint(p.name, p.description)) {
          conflicts++;
          skippedDetails.push({ type: 'project', uuid: p.uuid, reason: 'UUID 相同但内容不同（冲突）' });
        } else {
          skipped++;
          skippedDetails.push({ type: 'project', uuid: p.uuid, reason: '已存在' });
        }
        projectUuidMap.set(p.uuid, existing.id);
      } else if (localProjectFingerprints.has(projectFingerprint(p.name, p.description))) {
        skipped++;
        skippedDetails.push({ type: 'project', uuid: p.uuid, reason: '内容指纹相同，视为重复' });
        const localId = localProjectFpToId.get(projectFingerprint(p.name, p.description));
        if (localId !== undefined) {
          projectUuidMap.set(p.uuid, localId);
        }
      } else {
        const created = createProjectFromImport({
          uuid: p.uuid,
          name: p.name,
          description: p.description,
          color: p.color,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
        });
        projectUuidMap.set(p.uuid, created.id);
        createdProjects++;
      }
    }

    // Import mistakes
    for (const m of data.mistakes) {
      const existing = findMistakeByUuid(m.uuid);
      if (existing) {
        if (mistakeFingerprint(existing.title, existing.stage, existing.symptom, existing.rootCause, existing.fix, existing.lesson, existing.prevention) !== mistakeFingerprint(m.title, m.stage, m.symptom, m.rootCause, m.fix, m.lesson, m.prevention)) {
          conflicts++;
          skippedDetails.push({ type: 'mistake', uuid: m.uuid, reason: 'UUID 相同但内容不同（冲突）' });
        } else {
          skipped++;
          skippedDetails.push({ type: 'mistake', uuid: m.uuid, reason: '已存在' });
        }
        mistakeUuidMap.set(m.uuid, existing.id);
      } else if (localMistakeFingerprints.has(mistakeFingerprint(m.title, m.stage, m.symptom, m.rootCause, m.fix, m.lesson, m.prevention))) {
        skipped++;
        skippedDetails.push({ type: 'mistake', uuid: m.uuid, reason: '内容指纹相同，视为重复' });
        const localId = localMistakeFpToId.get(mistakeFingerprint(m.title, m.stage, m.symptom, m.rootCause, m.fix, m.lesson, m.prevention));
        if (localId !== undefined) {
          mistakeUuidMap.set(m.uuid, localId);
        }
      } else {
        const projectId = projectUuidMap.get(m.projectUuid);
        if (!projectId) {
          skipped++;
          skippedDetails.push({ type: 'mistake', uuid: m.uuid, reason: '父级项目无映射' });
          continue;
        }
        const created = createMistakeFromImport({
          uuid: m.uuid,
          projectId,
          title: m.title,
          stage: m.stage,
          severity: m.severity,
          symptom: m.symptom,
          reproduction: m.reproduction,
          rootCause: m.rootCause,
          fix: m.fix,
          lesson: m.lesson,
          prevention: m.prevention,
          tags: m.tags,
          status: m.status,
          createdAt: m.createdAt,
          updatedAt: m.updatedAt,
        });
        mistakeUuidMap.set(m.uuid, created.id);
        createdMistakes++;
      }
    }

    // Import attachments from ZIP package
    const zip = new AdmZip(zipFilePath);
    const managedDir = getManagedAttachmentsDir();
    for (const a of data.attachments) {
      const existing = findAttachmentByUuid(a.uuid);
      if (existing) {
        skipped++;
        skippedDetails.push({ type: 'attachment', uuid: a.uuid, reason: '已存在' });
        continue;
      }
      const mistakeId = mistakeUuidMap.get(a.mistakeUuid);
      if (!mistakeId) {
        skipped++;
        skippedDetails.push({ type: 'attachment', uuid: a.uuid, reason: '父级错题无映射' });
        continue;
      }

      let filePath = a.originalPath;
      if (a.packagePath) {
        const entry = zip.getEntry(`${packagePaths.attachmentsDir}${a.packagePath}`);
        if (entry) {
          const destPath = join(managedDir, a.packagePath);
          const written = safeWriteBuffer(destPath, entry.getData());
          if (written) {
            filePath = destPath;
          } else {
            missingAttachments++;
          }
        } else {
          missingAttachments++;
        }
      }

      createAttachmentFromImport({
        uuid: a.uuid,
        mistakeId,
        filePath,
        label: a.label,
        kind: a.kind,
        note: a.note,
        instrument: a.instrument,
        setup: a.setup,
        environment: a.environment,
        expected: a.expected,
        actual: a.actual,
        createdAt: a.createdAt,
      });
      createdAttachments++;
    }

    // Import AI summaries
    for (const s of data.aiSummaries) {
      const localMistakeId = mistakeUuidMap.get(s.mistakeUuid);
      if (!localMistakeId) {
        skipped++;
        skippedDetails.push({ type: 'aiSummary', uuid: s.uuid, reason: '父级错题无映射' });
        continue;
      }
      const localSummary = getAiSummary(localMistakeId);
      if (localSummary) {
        skipped++;
        skippedDetails.push({ type: 'aiSummary', uuid: s.uuid, reason: '该错题已存在 AI 总结' });
        continue;
      }
      createAiSummaryFromImport({
        uuid: s.uuid,
        mistakeId: localMistakeId,
        summary: s.summary,
        lesson: s.lesson,
        preventionChecklist: JSON.stringify(s.preventionChecklist),
        riskTags: JSON.stringify(s.riskTags),
        createdAt: s.createdAt,
      });
      createdAiSummaries++;
    }

    // Import knowledge entries
    for (const k of data.knowledgeEntries) {
      const existing = findKnowledgeByUuid(k.uuid);
      if (existing) {
        if (knowledgeFingerprint(existing.title, existing.problemPattern, existing.rootCausePattern, existing.lesson, existing.checklist) !== knowledgeFingerprint(k.title, k.problemPattern, k.rootCausePattern, k.lesson, k.checklist)) {
          conflicts++;
          skippedDetails.push({ type: 'knowledgeEntry', uuid: k.uuid, reason: 'UUID 相同但内容不同（冲突）' });
        } else {
          skipped++;
          skippedDetails.push({ type: 'knowledgeEntry', uuid: k.uuid, reason: '已存在' });
        }
        continue;
      }
      if (localKnowledgeFingerprints.has(knowledgeFingerprint(k.title, k.problemPattern, k.rootCausePattern, k.lesson, k.checklist))) {
        skipped++;
        skippedDetails.push({ type: 'knowledgeEntry', uuid: k.uuid, reason: '内容指纹相同，视为重复' });
        continue;
      }
      const mistakeId = mistakeUuidMap.get(k.mistakeUuid);
      if (!mistakeId) {
        skipped++;
        skippedDetails.push({ type: 'knowledgeEntry', uuid: k.uuid, reason: '父级错题无映射' });
        continue;
      }
      createKnowledgeFromImport({
        uuid: k.uuid,
        mistakeId,
        title: k.title,
        problemPattern: k.problemPattern,
        rootCausePattern: k.rootCausePattern,
        lesson: k.lesson,
        checklist: JSON.stringify(k.checklist),
        tags: k.tags,
        stage: k.stage,
        createdAt: k.createdAt,
        updatedAt: k.updatedAt,
      });
      createdKnowledge++;
    }

    try {
      db.prepare('COMMIT').run();
    } catch (commitErr) {
      const msg = commitErr instanceof Error ? commitErr.message : String(commitErr);
      if (!msg.toLowerCase().includes('no transaction is active')) {
        throw commitErr;
      }
    }
    sessions.delete(sessionId);

    return {
      success: true,
      message: '导入完成',
      created: {
        projects: createdProjects,
        mistakes: createdMistakes,
        attachments: createdAttachments,
        aiSummaries: createdAiSummaries,
        knowledgeEntries: createdKnowledge,
      },
      skipped,
      conflicts,
      missingAttachments,
      skippedDetails: skippedDetails.slice(0, 20),
    };
  } catch (err) {
    try {
      const db = getDb();
      db.prepare('ROLLBACK').run();
    } catch {
      // ignore rollback error
    }
    return {
      success: false,
      message: err instanceof Error ? err.message : String(err),
      created: { projects: createdProjects, mistakes: createdMistakes, attachments: createdAttachments, aiSummaries: createdAiSummaries, knowledgeEntries: createdKnowledge },
      skipped,
      conflicts,
      missingAttachments,
      skippedDetails: skippedDetails.slice(0, 20),
    };
  }
}
