import { listMistakes, getMistake } from './repositories';
import { SimilarMistakeResult } from '@shared/types';

export function findSimilarMistakes(mistakeId: number): SimilarMistakeResult[] {
  const target = getMistake(mistakeId);
  if (!target) return [];

  const all = listMistakes();
  const candidates = all.filter((m) => m.id !== mistakeId);

  const scored = candidates.map((m) => {
    let score = 0;
    const reasons: string[] = [];

    if (m.stage === target.stage) {
      score += 2;
      reasons.push(`同阶段(${m.stage})`);
    }

    const targetTags = target.tags.split(',').map((t) => t.trim()).filter(Boolean);
    const mTags = m.tags.split(',').map((t) => t.trim()).filter(Boolean);
    const tagOverlap = targetTags.filter((t) => mTags.includes(t));
    if (tagOverlap.length > 0) {
      score += tagOverlap.length * 3;
      reasons.push(`标签重叠(${tagOverlap.join(', ')})`);
    }

    const targetWords = extractKeywords(target.title + ' ' + target.symptom + ' ' + target.rootCause);
    const mWords = extractKeywords(m.title + ' ' + m.symptom + ' ' + m.rootCause);
    const wordOverlap = targetWords.filter((w) => mWords.includes(w));
    if (wordOverlap.length > 0) {
      score += wordOverlap.length;
      reasons.push(`关键词相似`);
    }

    return { m, score, reason: reasons.join('；') };
  });

  scored.sort((a, b) => b.score - a.score);

  return scored
    .filter((s) => s.score > 0)
    .slice(0, 5)
    .map((s) => ({
      mistakeId: s.m.id,
      title: s.m.title,
      stage: s.m.stage,
      severity: s.m.severity,
      matchedReason: s.reason,
    }));
}

function extractKeywords(text: string): string[] {
  const stopWords = new Set(['的', '了', '在', '是', '和', '或', '导致', '造成', '引起', '因为', '由于', 'the', 'a', 'an', 'is', 'are', 'and', 'or']);
  return text
    .toLowerCase()
    .split(/[^\u4e00-\u9fa5a-z0-9]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && !stopWords.has(s));
}
