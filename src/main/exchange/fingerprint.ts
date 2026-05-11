import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

function normalizeText(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
}

export function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf-8').digest('hex');
}

export function sha256File(filePath: string): string | null {
  try {
    return createHash('sha256').update(readFileSync(filePath)).digest('hex');
  } catch {
    return null;
  }
}

export function projectFingerprint(name: string, description: string): string {
  return sha256Text(normalizeText(name + '|' + description));
}

export function mistakeFingerprint(
  title: string,
  stage: string,
  symptom: string,
  rootCause: string,
  fix: string,
  lesson: string,
  prevention: string,
): string {
  return sha256Text(
    normalizeText(title + '|' + stage + '|' + symptom + '|' + rootCause + '|' + fix + '|' + lesson + '|' + prevention),
  );
}

export function knowledgeFingerprint(
  title: string,
  problemPattern: string,
  rootCausePattern: string,
  lesson: string,
  checklist: string[],
): string {
  return sha256Text(
    normalizeText(title + '|' + problemPattern + '|' + rootCausePattern + '|' + lesson + '|' + checklist.join('\n')),
  );
}

export function attachmentFingerprint(
  label: string,
  kind: string,
  note: string,
  instrument: string,
  setup: string,
  expected: string,
  actual: string,
  originalPath: string,
): string {
  return sha256Text(
    normalizeText(label + '|' + kind + '|' + note + '|' + instrument + '|' + setup + '|' + expected + '|' + actual + '|' + originalPath),
  );
}

export function aiSummaryFingerprint(
  summary: string,
  lesson: string,
  preventionChecklist: string[],
  riskTags: string[],
): string {
  return sha256Text(
    normalizeText(summary + '|' + lesson + '|' + preventionChecklist.join('\n') + '|' + riskTags.join('\n')),
  );
}
