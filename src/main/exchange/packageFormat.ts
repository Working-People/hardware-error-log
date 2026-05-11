export const EXCHANGE_FORMAT = 'hardware-error-log-exchange';
export const EXCHANGE_SCHEMA_VERSION = 1;
export const EXCHANGE_EXTENSION = '.helx.zip';

export interface PackageStructure {
  manifest: string; // manifest.json
  data: string; // data.json
  docsReadme: string; // docs/README.md
  docsProjects: string; // docs/projects.md
  docsMistakes: string; // docs/mistakes.md
  docsKnowledge: string; // docs/knowledge.md
  attachmentsDir: string; // attachments/
}

export const packagePaths: PackageStructure = {
  manifest: 'manifest.json',
  data: 'data.json',
  docsReadme: 'docs/README.md',
  docsProjects: 'docs/projects.md',
  docsMistakes: 'docs/mistakes.md',
  docsKnowledge: 'docs/knowledge.md',
  attachmentsDir: 'attachments/',
};
