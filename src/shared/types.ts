export type Stage =
  | 'schematic'
  | 'pcb'
  | 'bom'
  | 'assembly'
  | 'power_on'
  | 'debug'
  | 'reliability'
  | 'emc';

export type Severity = 'low' | 'medium' | 'high' | 'critical';
export type Status = 'new' | 'located' | 'fixed' | 'learned';

export interface Project {
  id: number;
  uuid?: string;
  name: string;
  description: string;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectInput {
  name: string;
  description: string;
  color: string;
}

export interface MistakeCard {
  id: number;
  uuid?: string;
  projectId: number;
  title: string;
  stage: Stage;
  severity: Severity;
  symptom: string;
  reproduction: string;
  rootCause: string;
  fix: string;
  lesson: string;
  prevention: string;
  tags: string;
  status: Status;
  createdAt: string;
  updatedAt: string;
}

export interface MistakeCardInput {
  projectId: number;
  title: string;
  stage: Stage;
  severity: Severity;
  symptom: string;
  reproduction: string;
  rootCause: string;
  fix: string;
  lesson: string;
  prevention: string;
  tags: string;
  status: Status;
}

export type AttachmentKind = 'waveform' | 'pcb' | 'schematic' | 'photo' | 'test_report' | 'other';

export interface Attachment {
  id: number;
  uuid?: string;
  mistakeId: number;
  filePath: string;
  label: string;
  kind: AttachmentKind | string;
  note: string;
  instrument: string;
  setup: string;
  environment: string;
  expected: string;
  actual: string;
  createdAt: string;
}

export interface AttachmentInput {
  mistakeId: number;
  filePath: string;
  label: string;
  kind: AttachmentKind | string;
  note?: string;
  instrument?: string;
  setup?: string;
  environment?: string;
  expected?: string;
  actual?: string;
}

export interface AttachmentUpdateInput {
  label?: string;
  kind?: AttachmentKind | string;
  note?: string;
  instrument?: string;
  setup?: string;
  environment?: string;
  expected?: string;
  actual?: string;
}

export interface AiSummary {
  id: number;
  uuid?: string;
  mistakeId: number;
  summary: string;
  lesson: string;
  preventionChecklist: string[];
  riskTags: string[];
  createdAt: string;
}

export interface Settings {
  baseUrl: string;
  model: string;
  temperature: number;
  hasApiKey: boolean;
}

export interface SettingsInput {
  baseUrl: string;
  apiKey?: string;
  clearApiKey?: boolean;
  model: string;
  temperature: number;
}

export interface MistakeFilters {
  projectId?: number;
  stage?: Stage;
  severity?: Severity;
  status?: Status;
  tag?: string;
  keyword?: string;
}

export interface AiSummaryResult {
  summary: string;
  lesson: string;
  preventionChecklist: string[];
  riskTags: string[];
}

export interface ChecklistResult {
  checklist: string[];
  rationale: string;
}

export interface SimilarMistakeResult {
  mistakeId: number;
  title: string;
  stage: Stage;
  severity: Severity;
  matchedReason: string;
}

export interface ProjectReviewResult {
  summary: string;
  riskPatterns: string[];
  commonRootCauses: string[];
  nextProjectChecklist: string[];
}

export interface KnowledgeEntry {
  id: number;
  uuid?: string;
  mistakeId: number;
  title: string;
  problemPattern: string;
  rootCausePattern: string;
  lesson: string;
  checklist: string[];
  tags: string;
  stage: Stage;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeEntryInput {
  title: string;
  problemPattern: string;
  rootCausePattern: string;
  lesson: string;
  checklist: string[];
  tags: string;
  stage: Stage;
}

export interface KnowledgeFilters {
  keyword?: string;
  stage?: Stage;
  tag?: string;
}

export interface KnowledgeExportResult {
  success: boolean;
  canceled?: boolean;
  filePath?: string;
  count: number;
  message: string;
}

export interface ExchangeManifest {
  format: string;
  schemaVersion: number;
  appName: string;
  appVersion: string;
  exportedAt: string;
  counts: {
    projects: number;
    mistakes: number;
    attachments: number;
    aiSummaries: number;
    knowledgeEntries: number;
  };
}

export interface ExchangeProject {
  uuid: string;
  name: string;
  description: string;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExchangeMistake {
  uuid: string;
  projectUuid: string;
  title: string;
  stage: Stage;
  severity: Severity;
  symptom: string;
  reproduction: string;
  rootCause: string;
  fix: string;
  lesson: string;
  prevention: string;
  tags: string;
  status: Status;
  createdAt: string;
  updatedAt: string;
}

export interface ExchangeAttachment {
  uuid: string;
  mistakeUuid: string;
  filePath: string;
  label: string;
  kind: AttachmentKind | string;
  note: string;
  instrument: string;
  setup: string;
  environment: string;
  expected: string;
  actual: string;
  createdAt: string;
  fileSha256?: string;
  originalPath: string;
  packagePath?: string;
}

export interface ExchangeAiSummary {
  uuid: string;
  mistakeUuid: string;
  summary: string;
  lesson: string;
  preventionChecklist: string[];
  riskTags: string[];
  createdAt: string;
}

export interface ExchangeKnowledgeEntry {
  uuid: string;
  mistakeUuid: string;
  title: string;
  problemPattern: string;
  rootCausePattern: string;
  lesson: string;
  checklist: string[];
  tags: string;
  stage: Stage;
  createdAt: string;
  updatedAt: string;
}

export interface ExchangeData {
  manifest: ExchangeManifest;
  projects: ExchangeProject[];
  mistakes: ExchangeMistake[];
  attachments: ExchangeAttachment[];
  aiSummaries: ExchangeAiSummary[];
  knowledgeEntries: ExchangeKnowledgeEntry[];
}

export interface FullExportResult {
  success: boolean;
  canceled?: boolean;
  filePath?: string;
  message: string;
  counts: {
    projects: number;
    mistakes: number;
    attachments: number;
    aiSummaries: number;
    knowledgeEntries: number;
    missingAttachments: number;
  };
}

export interface ImportConflict {
  type: 'project' | 'mistake' | 'attachment' | 'aiSummary' | 'knowledgeEntry';
  uuid: string;
  reason: string;
}

export interface ImportDuplicate {
  type: 'project' | 'mistake' | 'attachment' | 'aiSummary' | 'knowledgeEntry';
  uuid: string;
  reason: string;
}

export interface ImportPreviewResult {
  success: boolean;
  canceled?: boolean;
  sessionId?: string;
  message: string;
  summary: {
    newProjects: number;
    newMistakes: number;
    newAttachments: number;
    newAiSummaries: number;
    newKnowledgeEntries: number;
    skipped: number;
    conflicts: number;
    missingAttachments: number;
  };
  conflicts: ImportConflict[];
  duplicates: ImportDuplicate[];
  missingAttachments: { uuid: string; label: string; reason: string }[];
}

export interface ImportApplyResult {
  success: boolean;
  message: string;
  created: {
    projects: number;
    mistakes: number;
    attachments: number;
    aiSummaries: number;
    knowledgeEntries: number;
  };
  skipped: number;
  conflicts: number;
  missingAttachments: number;
  skippedDetails?: { type: string; uuid: string; reason: string }[];
}

export interface PreloadAPI {
  projects: {
    list(): Promise<Project[]>;
    create(input: ProjectInput): Promise<Project>;
    update(id: number, input: ProjectInput): Promise<Project>;
    delete(id: number): Promise<void>;
  };
  mistakes: {
    list(filters?: MistakeFilters): Promise<MistakeCard[]>;
    get(id: number): Promise<MistakeCard | null>;
    create(input: MistakeCardInput): Promise<MistakeCard>;
    update(id: number, input: MistakeCardInput): Promise<MistakeCard>;
    delete(id: number): Promise<void>;
  };
  attachments: {
    list(mistakeId: number): Promise<Attachment[]>;
    add(input: AttachmentInput): Promise<Attachment>;
    update(id: number, input: AttachmentUpdateInput): Promise<Attachment>;
    remove(id: number): Promise<void>;
    open(id: number): Promise<{ success: boolean; message: string }>;
  };
  dialog: {
    openFile(): Promise<string | null>;
  };
  settings: {
    get(): Promise<Settings>;
    update(input: SettingsInput): Promise<Settings>;
    testAiConnection(): Promise<{ success: boolean; message: string }>;
  };
  ai: {
    generateSummary(mistakeId: number): Promise<AiSummaryResult>;
    getSummary(mistakeId: number): Promise<AiSummary | null>;
    generateChecklist(mistakeId: number): Promise<ChecklistResult>;
    findSimilarMistakes(mistakeId: number): Promise<SimilarMistakeResult[]>;
    generateProjectReview(projectId: number): Promise<ProjectReviewResult>;
  };
  knowledge: {
    list(filters?: KnowledgeFilters): Promise<KnowledgeEntry[]>;
    get(id: number): Promise<KnowledgeEntry | null>;
    createFromMistake(mistakeId: number): Promise<KnowledgeEntry>;
    update(id: number, input: KnowledgeEntryInput): Promise<KnowledgeEntry>;
    delete(id: number): Promise<void>;
    exportMarkdown(filters?: KnowledgeFilters): Promise<KnowledgeExportResult>;
  };
  exchange: {
    exportAll(): Promise<FullExportResult>;
    previewImport(): Promise<ImportPreviewResult>;
    applyImport(sessionId: string): Promise<ImportApplyResult>;
  };
}

declare global {
  interface Window {
    electronAPI: PreloadAPI;
  }
}
