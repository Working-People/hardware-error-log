import { randomUUID } from 'node:crypto';
import { getDb } from './db';
import {
  Project,
  ProjectInput,
  MistakeCard,
  MistakeCardInput,
  Attachment,
  AttachmentInput,
  AttachmentUpdateInput,
  Settings,
  SettingsInput,
  MistakeFilters,
  AiSummary,
  AiSummaryResult,
  KnowledgeEntry,
  KnowledgeEntryInput,
  KnowledgeFilters,
} from '@shared/types';

export function listProjects(): Project[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM projects ORDER BY updated_at DESC').all() as Record<string, unknown>[];
  return rows.map(fromDbProject);
}

export function createProject(input: ProjectInput): Project {
  const db = getDb();
  if (!input.name.trim()) throw new Error('项目名称不能为空');
  const row = db
    .prepare('INSERT INTO projects (uuid, name, description, color) VALUES (?, ?, ?, ?) RETURNING *')
    .get(randomUUID(), input.name.trim(), input.description || '', input.color || '#3b82f6') as Record<string, unknown>;
  return fromDbProject(row);
}

export function updateProject(id: number, input: ProjectInput): Project {
  const db = getDb();
  if (!input.name.trim()) throw new Error('项目名称不能为空');
  const row = db
    .prepare('UPDATE projects SET name = ?, description = ?, color = ?, updated_at = datetime("now") WHERE id = ? RETURNING *')
    .get(input.name.trim(), input.description || '', input.color || '#3b82f6', id) as Record<string, unknown> | undefined;
  if (!row) throw new Error('项目不存在');
  return fromDbProject(row);
}

export function deleteProject(id: number): void {
  const db = getDb();
  db.prepare('DELETE FROM projects WHERE id = ?').run(id);
}

export function listMistakes(filters?: MistakeFilters): MistakeCard[] {
  const db = getDb();
  let sql = 'SELECT * FROM mistake_cards WHERE 1=1';
  const params: (string | number)[] = [];

  if (filters?.projectId) {
    sql += ' AND project_id = ?';
    params.push(filters.projectId);
  }
  if (filters?.stage) {
    sql += ' AND stage = ?';
    params.push(filters.stage);
  }
  if (filters?.severity) {
    sql += ' AND severity = ?';
    params.push(filters.severity);
  }
  if (filters?.status) {
    sql += ' AND status = ?';
    params.push(filters.status);
  }
  if (filters?.tag) {
    sql += ' AND tags LIKE ?';
    params.push(`%${filters.tag}%`);
  }
  if (filters?.keyword) {
    sql += ' AND (title LIKE ? OR symptom LIKE ? OR root_cause LIKE ? OR fix LIKE ?)';
    const kw = `%${filters.keyword}%`;
    params.push(kw, kw, kw, kw);
  }

  sql += ' ORDER BY updated_at DESC';
  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map(fromDbMistake);
}

export function getMistake(id: number): MistakeCard | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM mistake_cards WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return row ? fromDbMistake(row) : null;
}

export function createMistake(input: MistakeCardInput): MistakeCard {
  const db = getDb();
  if (!input.title.trim()) throw new Error('错误标题不能为空');
  if (!input.projectId) throw new Error('必须选择项目');
  const row = db
    .prepare(
      `INSERT INTO mistake_cards
       (uuid, project_id, title, stage, severity, symptom, reproduction, root_cause, fix, lesson, prevention, tags, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
    )
    .get(
      randomUUID(),
      input.projectId,
      input.title.trim(),
      input.stage,
      input.severity,
      input.symptom || '',
      input.reproduction || '',
      input.rootCause || '',
      input.fix || '',
      input.lesson || '',
      input.prevention || '',
      input.tags || '',
      input.status
    ) as Record<string, unknown>;
  return fromDbMistake(row);
}

export function updateMistake(id: number, input: MistakeCardInput): MistakeCard {
  const db = getDb();
  if (!input.title.trim()) throw new Error('错误标题不能为空');
  if (!input.projectId) throw new Error('必须选择项目');
  const row = db
    .prepare(
      `UPDATE mistake_cards SET
       project_id = ?, title = ?, stage = ?, severity = ?, symptom = ?, reproduction = ?,
       root_cause = ?, fix = ?, lesson = ?, prevention = ?, tags = ?, status = ?,
       updated_at = datetime('now')
       WHERE id = ? RETURNING *`
    )
    .get(
      input.projectId,
      input.title.trim(),
      input.stage,
      input.severity,
      input.symptom || '',
      input.reproduction || '',
      input.rootCause || '',
      input.fix || '',
      input.lesson || '',
      input.prevention || '',
      input.tags || '',
      input.status,
      id
    ) as Record<string, unknown> | undefined;
  if (!row) throw new Error('错误记录不存在');
  return fromDbMistake(row);
}

export function deleteMistake(id: number): void {
  const db = getDb();
  db.prepare('DELETE FROM mistake_cards WHERE id = ?').run(id);
}

export function listAttachments(mistakeId: number): Attachment[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM attachments WHERE mistake_id = ? ORDER BY created_at DESC').all(mistakeId) as Record<string, unknown>[];
  return rows.map(fromDbAttachment);
}

export function addAttachment(input: AttachmentInput): Attachment {
  const db = getDb();
  const row = db
    .prepare(
      `INSERT INTO attachments
       (uuid, mistake_id, file_path, label, kind, note, instrument, setup, environment, expected, actual)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
    )
    .get(
      randomUUID(),
      input.mistakeId,
      input.filePath,
      input.label,
      input.kind || 'other',
      input.note || '',
      input.instrument || '',
      input.setup || '',
      input.environment || '',
      input.expected || '',
      input.actual || ''
    ) as Record<string, unknown>;
  return fromDbAttachment(row);
}

export function getAttachment(id: number): Attachment | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM attachments WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return row ? fromDbAttachment(row) : null;
}

export function updateAttachment(id: number, input: AttachmentUpdateInput): Attachment {
  const db = getDb();
  const existing = getAttachment(id);
  if (!existing) throw new Error('附件不存在');
  const row = db
    .prepare(
      `UPDATE attachments SET
       label = ?, kind = ?, note = ?, instrument = ?, setup = ?, environment = ?, expected = ?, actual = ?
       WHERE id = ? RETURNING *`
    )
    .get(
      input.label ?? existing.label,
      input.kind ?? existing.kind,
      input.note ?? existing.note,
      input.instrument ?? existing.instrument,
      input.setup ?? existing.setup,
      input.environment ?? existing.environment,
      input.expected ?? existing.expected,
      input.actual ?? existing.actual,
      id
    ) as Record<string, unknown>;
  return fromDbAttachment(row);
}

export function removeAttachment(id: number): void {
  const db = getDb();
  db.prepare('DELETE FROM attachments WHERE id = ?').run(id);
}

export function getSettings(): Settings {
  const db = getDb();
  const row = db.prepare('SELECT * FROM settings WHERE id = 1').get() as Record<string, unknown> | undefined;
  if (!row) {
    return { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', temperature: 0.7, hasApiKey: false };
  }
  return {
    baseUrl: String(row.base_url),
    model: String(row.model),
    temperature: Number(row.temperature),
    hasApiKey: false,
  };
}

export function updateSettings(input: SettingsInput): Settings {
  const db = getDb();
  db.prepare('UPDATE settings SET base_url = ?, model = ?, temperature = ? WHERE id = 1')
    .run(input.baseUrl, input.model, input.temperature);
  return getSettings();
}

export function getAiSummary(mistakeId: number): AiSummary | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM ai_summaries WHERE mistake_id = ?').get(mistakeId) as Record<string, unknown> | undefined;
  return row ? fromDbAiSummary(row) : null;
}

export function saveAiSummary(mistakeId: number, data: AiSummaryResult): AiSummary {
  const db = getDb();
  const checklist = JSON.stringify(data.preventionChecklist);
  const tags = JSON.stringify(data.riskTags);
  const row = db
    .prepare(
      `INSERT INTO ai_summaries (uuid, mistake_id, summary, lesson, prevention_checklist, risk_tags)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(mistake_id) DO UPDATE SET
         summary = excluded.summary,
         lesson = excluded.lesson,
         prevention_checklist = excluded.prevention_checklist,
         risk_tags = excluded.risk_tags,
         created_at = datetime('now')
       RETURNING *`
    )
    .get(randomUUID(), mistakeId, data.summary, data.lesson, checklist, tags) as Record<string, unknown>;
  return fromDbAiSummary(row);
}

export function listKnowledge(filters?: KnowledgeFilters): KnowledgeEntry[] {
  const db = getDb();
  let sql = 'SELECT * FROM knowledge_entries WHERE 1=1';
  const params: (string | number)[] = [];

  if (filters?.stage) {
    sql += ' AND stage = ?';
    params.push(filters.stage);
  }
  if (filters?.tag) {
    sql += ' AND tags LIKE ?';
    params.push(`%${filters.tag}%`);
  }
  if (filters?.keyword) {
    sql += ' AND (title LIKE ? OR problem_pattern LIKE ? OR root_cause_pattern LIKE ? OR lesson LIKE ?)';
    const kw = `%${filters.keyword}%`;
    params.push(kw, kw, kw, kw);
  }

  sql += ' ORDER BY updated_at DESC';
  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map(fromDbKnowledge);
}

export function getKnowledge(id: number): KnowledgeEntry | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM knowledge_entries WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return row ? fromDbKnowledge(row) : null;
}

export function createKnowledgeFromMistake(mistakeId: number): KnowledgeEntry {
  const db = getDb();
  const m = getMistake(mistakeId);
  if (!m) throw new Error('错题不存在');

  const checklist = m.prevention
    .split(/\n/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const row = db
    .prepare(
      `INSERT INTO knowledge_entries
       (uuid, mistake_id, title, problem_pattern, root_cause_pattern, lesson, checklist, tags, stage)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(mistake_id) DO UPDATE SET
         title = excluded.title,
         problem_pattern = excluded.problem_pattern,
         root_cause_pattern = excluded.root_cause_pattern,
         lesson = excluded.lesson,
         checklist = excluded.checklist,
         tags = excluded.tags,
         stage = excluded.stage,
         updated_at = datetime('now')
       RETURNING *`
    )
    .get(
      randomUUID(),
      mistakeId,
      m.title,
      m.symptom,
      m.rootCause,
      m.lesson,
      JSON.stringify(checklist),
      m.tags,
      m.stage
    ) as Record<string, unknown>;
  return fromDbKnowledge(row);
}

export function updateKnowledge(id: number, input: KnowledgeEntryInput): KnowledgeEntry {
  const db = getDb();
  const row = db
    .prepare(
      `UPDATE knowledge_entries SET
       title = ?, problem_pattern = ?, root_cause_pattern = ?, lesson = ?, checklist = ?, tags = ?, stage = ?, updated_at = datetime('now')
       WHERE id = ? RETURNING *`
    )
    .get(
      input.title,
      input.problemPattern,
      input.rootCausePattern,
      input.lesson,
      JSON.stringify(input.checklist),
      input.tags,
      input.stage,
      id
    ) as Record<string, unknown> | undefined;
  if (!row) throw new Error('知识条目不存在');
  return fromDbKnowledge(row);
}

export function deleteKnowledge(id: number): void {
  const db = getDb();
  db.prepare('DELETE FROM knowledge_entries WHERE id = ?').run(id);
}

function fromDbProject(row: Record<string, unknown>): Project {
  return {
    id: Number(row.id),
    uuid: row.uuid ? String(row.uuid) : undefined,
    name: String(row.name),
    description: String(row.description),
    color: String(row.color),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function fromDbMistake(row: Record<string, unknown>): MistakeCard {
  return {
    id: Number(row.id),
    uuid: row.uuid ? String(row.uuid) : undefined,
    projectId: Number(row.project_id),
    title: String(row.title),
    stage: String(row.stage) as MistakeCard['stage'],
    severity: String(row.severity) as MistakeCard['severity'],
    symptom: String(row.symptom),
    reproduction: String(row.reproduction),
    rootCause: String(row.root_cause),
    fix: String(row.fix),
    lesson: String(row.lesson),
    prevention: String(row.prevention),
    tags: String(row.tags),
    status: String(row.status) as MistakeCard['status'],
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function fromDbAttachment(row: Record<string, unknown>): Attachment {
  return {
    id: Number(row.id),
    uuid: row.uuid ? String(row.uuid) : undefined,
    mistakeId: Number(row.mistake_id),
    filePath: String(row.file_path),
    label: String(row.label),
    kind: String(row.kind) || 'other',
    note: String(row.note || ''),
    instrument: String(row.instrument || ''),
    setup: String(row.setup || ''),
    environment: String(row.environment || ''),
    expected: String(row.expected || ''),
    actual: String(row.actual || ''),
    createdAt: String(row.created_at),
  };
}

function fromDbAiSummary(row: Record<string, unknown>): AiSummary {
  return {
    id: Number(row.id),
    uuid: row.uuid ? String(row.uuid) : undefined,
    mistakeId: Number(row.mistake_id),
    summary: String(row.summary),
    lesson: String(row.lesson),
    preventionChecklist: parseJsonArray(row.prevention_checklist),
    riskTags: parseJsonArray(row.risk_tags),
    createdAt: String(row.created_at),
  };
}

function fromDbKnowledge(row: Record<string, unknown>): KnowledgeEntry {
  return {
    id: Number(row.id),
    uuid: row.uuid ? String(row.uuid) : undefined,
    mistakeId: Number(row.mistake_id),
    title: String(row.title),
    problemPattern: String(row.problem_pattern),
    rootCausePattern: String(row.root_cause_pattern),
    lesson: String(row.lesson),
    checklist: parseJsonArray(row.checklist),
    tags: String(row.tags),
    stage: String(row.stage) as KnowledgeEntry['stage'],
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function parseJsonArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      // fall through
    }
  }
  return [];
}


// Exchange export helpers
export function listAllProjectsForExport(): Project[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM projects ORDER BY id').all() as Record<string, unknown>[];
  return rows.map(fromDbProject);
}

export function listAllMistakesForExport(): MistakeCard[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM mistake_cards ORDER BY id').all() as Record<string, unknown>[];
  return rows.map(fromDbMistake);
}

export function listAllAttachmentsForExport(): Attachment[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM attachments ORDER BY id').all() as Record<string, unknown>[];
  return rows.map(fromDbAttachment);
}

export function listAllAiSummariesForExport(): AiSummary[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM ai_summaries ORDER BY id').all() as Record<string, unknown>[];
  return rows.map(fromDbAiSummary);
}

export function listAllKnowledgeForExport(): KnowledgeEntry[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM knowledge_entries ORDER BY id').all() as Record<string, unknown>[];
  return rows.map(fromDbKnowledge);
}

// Find by UUID
export function findProjectByUuid(uuid: string): Project | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM projects WHERE uuid = ?').get(uuid) as Record<string, unknown> | undefined;
  return row ? fromDbProject(row) : null;
}

export function findMistakeByUuid(uuid: string): MistakeCard | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM mistake_cards WHERE uuid = ?').get(uuid) as Record<string, unknown> | undefined;
  return row ? fromDbMistake(row) : null;
}

export function findAttachmentByUuid(uuid: string): Attachment | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM attachments WHERE uuid = ?').get(uuid) as Record<string, unknown> | undefined;
  return row ? fromDbAttachment(row) : null;
}

export function findKnowledgeByUuid(uuid: string): KnowledgeEntry | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM knowledge_entries WHERE uuid = ?').get(uuid) as Record<string, unknown> | undefined;
  return row ? fromDbKnowledge(row) : null;
}

// Import helpers (allow preserving uuid, createdAt, updatedAt)
export function createProjectFromImport(input: {
  uuid: string; name: string; description: string; color: string;
  createdAt: string; updatedAt: string;
}): Project {
  const db = getDb();
  const row = db
    .prepare('INSERT INTO projects (uuid, name, description, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING *')
    .get(input.uuid, input.name, input.description, input.color, input.createdAt, input.updatedAt) as Record<string, unknown>;
  return fromDbProject(row);
}

export function createMistakeFromImport(input: {
  uuid: string; projectId: number; title: string; stage: string; severity: string;
  symptom: string; reproduction: string; rootCause: string; fix: string;
  lesson: string; prevention: string; tags: string; status: string;
  createdAt: string; updatedAt: string;
}): MistakeCard {
  const db = getDb();
  const row = db
    .prepare(
      `INSERT INTO mistake_cards
       (uuid, project_id, title, stage, severity, symptom, reproduction, root_cause, fix, lesson, prevention, tags, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
    )
    .get(
      input.uuid, input.projectId, input.title, input.stage, input.severity,
      input.symptom, input.reproduction, input.rootCause, input.fix,
      input.lesson, input.prevention, input.tags, input.status,
      input.createdAt, input.updatedAt
    ) as Record<string, unknown>;
  return fromDbMistake(row);
}

export function createAttachmentFromImport(input: {
  uuid: string; mistakeId: number; filePath: string; label: string; kind: string;
  note: string; instrument: string; setup: string; environment: string;
  expected: string; actual: string; createdAt: string;
}): Attachment {
  const db = getDb();
  const row = db
    .prepare(
      `INSERT INTO attachments
       (uuid, mistake_id, file_path, label, kind, note, instrument, setup, environment, expected, actual, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
    )
    .get(
      input.uuid, input.mistakeId, input.filePath, input.label, input.kind,
      input.note, input.instrument, input.setup, input.environment,
      input.expected, input.actual, input.createdAt
    ) as Record<string, unknown>;
  return fromDbAttachment(row);
}

export function createAiSummaryFromImport(input: {
  uuid: string; mistakeId: number; summary: string; lesson: string;
  preventionChecklist: string; riskTags: string; createdAt: string;
}): AiSummary {
  const db = getDb();
  const row = db
    .prepare(
      `INSERT INTO ai_summaries (uuid, mistake_id, summary, lesson, prevention_checklist, risk_tags, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *`
    )
    .get(input.uuid, input.mistakeId, input.summary, input.lesson, input.preventionChecklist, input.riskTags, input.createdAt) as Record<string, unknown>;
  return fromDbAiSummary(row);
}

export function createKnowledgeFromImport(input: {
  uuid: string; mistakeId: number; title: string; problemPattern: string;
  rootCausePattern: string; lesson: string; checklist: string;
  tags: string; stage: string; createdAt: string; updatedAt: string;
}): KnowledgeEntry {
  const db = getDb();
  const row = db
    .prepare(
      `INSERT INTO knowledge_entries
       (uuid, mistake_id, title, problem_pattern, root_cause_pattern, lesson, checklist, tags, stage, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
    )
    .get(
      input.uuid, input.mistakeId, input.title, input.problemPattern, input.rootCausePattern,
      input.lesson, input.checklist, input.tags, input.stage, input.createdAt, input.updatedAt
    ) as Record<string, unknown>;
  return fromDbKnowledge(row);
}
