import { basename } from 'node:path';
import { existsSync } from 'node:fs';
import { dialog } from 'electron';
import AdmZip from 'adm-zip';
import {
  listAllProjectsForExport,
  listAllMistakesForExport,
  listAllAttachmentsForExport,
  listAllAiSummariesForExport,
  listAllKnowledgeForExport,
} from '../repositories';
import {
  FullExportResult,
  ExchangeData,
  ExchangeProject,
  ExchangeMistake,
  ExchangeAttachment,
  ExchangeAiSummary,
  ExchangeKnowledgeEntry,
} from '@shared/types';
import { EXCHANGE_FORMAT, EXCHANGE_SCHEMA_VERSION, packagePaths } from './packageFormat';
import { sha256File } from './fingerprint';
import { generateReadme, generateProjectsDoc, generateMistakesDoc, generateKnowledgeDoc } from './markdownDocs';

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9\u4e00-\u9fa5._-]/g, '_').slice(0, 100);
}

export async function exportAllPackages(): Promise<FullExportResult> {
  const result = await dialog.showSaveDialog({
    defaultPath: `硬件错题本完整导出-${new Date().toISOString().slice(0, 10)}.helx.zip`,
    filters: [
      { name: 'HELX Exchange Package', extensions: ['helx.zip'] },
      { name: 'ZIP Archive', extensions: ['zip'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });

  if (result.canceled || !result.filePath) {
    return { success: false, canceled: true, message: '已取消导出', counts: { projects: 0, mistakes: 0, attachments: 0, aiSummaries: 0, knowledgeEntries: 0, missingAttachments: 0 } };
  }

  try {
    const [projects, mistakes, attachments, aiSummaries, knowledgeEntries] = await Promise.all([
      listAllProjectsForExport(),
      listAllMistakesForExport(),
      listAllAttachmentsForExport(),
      listAllAiSummariesForExport(),
      listAllKnowledgeForExport(),
    ]);

    const projectMap = new Map(projects.map((p) => [p.id, p]));
    const mistakeMap = new Map(mistakes.map((m) => [m.id, m]));

    const exchangeProjects: ExchangeProject[] = projects.map((p) => ({
      uuid: p.uuid || '',
      name: p.name,
      description: p.description,
      color: p.color,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    }));

    const exchangeMistakes: ExchangeMistake[] = mistakes.map((m) => ({
      uuid: m.uuid || '',
      projectUuid: projectMap.get(m.projectId)?.uuid || '',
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
    }));

    let missingAttachments = 0;
    const exchangeAttachments: ExchangeAttachment[] = [];
    const attachmentPackagePaths: Map<string, string> = new Map();

    for (const att of attachments) {
      const mistake = mistakeMap.get(att.mistakeId);
      const safeName = sanitizeFilename(basename(att.filePath) || att.label || 'file');
      const packagePath = `${att.uuid || 'no-uuid'}-${safeName}`;
      const exists = existsSync(att.filePath);
      if (!exists) {
        missingAttachments++;
      }
      exchangeAttachments.push({
        uuid: att.uuid || '',
        mistakeUuid: mistake?.uuid || '',
        filePath: att.filePath,
        label: att.label,
        kind: att.kind,
        note: att.note,
        instrument: att.instrument,
        setup: att.setup,
        environment: att.environment,
        expected: att.expected,
        actual: att.actual,
        createdAt: att.createdAt,
        fileSha256: exists ? (sha256File(att.filePath) || undefined) : undefined,
        originalPath: att.filePath,
        packagePath: exists ? packagePath : undefined,
      });
      if (exists) {
        attachmentPackagePaths.set(att.uuid || '', packagePath);
      }
    }

    const exchangeAiSummaries: ExchangeAiSummary[] = aiSummaries.map((s) => {
      const mistake = mistakeMap.get(s.mistakeId);
      return {
        uuid: s.uuid || '',
        mistakeUuid: mistake?.uuid || '',
        summary: s.summary,
        lesson: s.lesson,
        preventionChecklist: s.preventionChecklist,
        riskTags: s.riskTags,
        createdAt: s.createdAt,
      };
    });

    const exchangeKnowledge: ExchangeKnowledgeEntry[] = knowledgeEntries.map((k) => {
      const mistake = mistakeMap.get(k.mistakeId);
      return {
        uuid: k.uuid || '',
        mistakeUuid: mistake?.uuid || '',
        title: k.title,
        problemPattern: k.problemPattern,
        rootCausePattern: k.rootCausePattern,
        lesson: k.lesson,
        checklist: k.checklist,
        tags: k.tags,
        stage: k.stage,
        createdAt: k.createdAt,
        updatedAt: k.updatedAt,
      };
    });

    const data: ExchangeData = {
      manifest: {
        format: EXCHANGE_FORMAT,
        schemaVersion: EXCHANGE_SCHEMA_VERSION,
        appName: '硬件工程师像素错题本',
        appVersion: '1.5.0',
        exportedAt: new Date().toISOString(),
        counts: {
          projects: exchangeProjects.length,
          mistakes: exchangeMistakes.length,
          attachments: exchangeAttachments.length,
          aiSummaries: exchangeAiSummaries.length,
          knowledgeEntries: exchangeKnowledge.length,
        },
      },
      projects: exchangeProjects,
      mistakes: exchangeMistakes,
      attachments: exchangeAttachments,
      aiSummaries: exchangeAiSummaries,
      knowledgeEntries: exchangeKnowledge,
    };

    // Build ZIP
    const zip = new AdmZip();
    zip.addFile(packagePaths.manifest, Buffer.from(JSON.stringify(data.manifest, null, 2), 'utf-8'));
    zip.addFile(packagePaths.data, Buffer.from(JSON.stringify(data, null, 2), 'utf-8'));
    zip.addFile(packagePaths.docsReadme, Buffer.from(generateReadme(data), 'utf-8'));
    zip.addFile(packagePaths.docsProjects, Buffer.from(generateProjectsDoc(data), 'utf-8'));
    zip.addFile(packagePaths.docsMistakes, Buffer.from(generateMistakesDoc(data), 'utf-8'));
    zip.addFile(packagePaths.docsKnowledge, Buffer.from(generateKnowledgeDoc(data), 'utf-8'));

    for (const att of attachments) {
      const packagePath = attachmentPackagePaths.get(att.uuid || '');
      if (packagePath && existsSync(att.filePath)) {
        zip.addLocalFile(att.filePath, packagePaths.attachmentsDir, packagePath);
      }
    }

    zip.writeZip(result.filePath);

    return {
      success: true,
      filePath: result.filePath,
      message: '导出成功',
      counts: {
        projects: data.projects.length,
        mistakes: data.mistakes.length,
        attachments: data.attachments.length,
        aiSummaries: data.aiSummaries.length,
        knowledgeEntries: data.knowledgeEntries.length,
        missingAttachments,
      },
    };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : String(err),
      counts: { projects: 0, mistakes: 0, attachments: 0, aiSummaries: 0, knowledgeEntries: 0, missingAttachments: 0 },
    };
  }
}
