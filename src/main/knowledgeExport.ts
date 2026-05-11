import { writeFileSync } from 'fs';
import { KnowledgeEntry } from '@shared/types';

function escapeTableCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\n/g, '<br>');
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\u4e00-\u9fa5a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('zh-CN');
}

export function formatKnowledgeMarkdown(
  entries: KnowledgeEntry[],
  exportedAt: Date,
): string {
  const lines: string[] = [];

  lines.push('# 复盘知识库导出');
  lines.push('');
  lines.push(`- 导出时间: ${exportedAt.toLocaleString('zh-CN')}`);
  lines.push(`- 条目数量: ${entries.length}`);
  lines.push('');
  lines.push('## 目录');
  lines.push('');

  entries.forEach((entry, i) => {
    const anchor = slugify(`${i + 1}-${entry.title}`);
    lines.push(`${i + 1}. [${entry.title}](#${anchor})`);
  });

  lines.push('');
  lines.push('---');
  lines.push('');

  entries.forEach((entry, i) => {
    const anchor = slugify(`${i + 1}-${entry.title}`);
    lines.push(`## 条目 ${i + 1}: ${entry.title} {#${anchor}}`);
    lines.push('');

    lines.push('| 字段 | 内容 |');
    lines.push('| --- | --- |');
    lines.push(`| 知识条目 ID | ${entry.id} |`);
    lines.push(`| 原错题 ID | ${entry.mistakeId} |`);
    lines.push(`| 阶段 | ${entry.stage} |`);
    lines.push(`| 标签 | ${escapeTableCell(entry.tags || '无')} |`);
    lines.push(`| 创建时间 | ${formatDate(entry.createdAt)} |`);
    lines.push(`| 更新时间 | ${formatDate(entry.updatedAt)} |`);
    lines.push('');

    lines.push('### 问题模式');
    lines.push('');
    lines.push(entry.problemPattern || '无');
    lines.push('');

    lines.push('### 根因模式');
    lines.push('');
    lines.push(entry.rootCausePattern || '无');
    lines.push('');

    lines.push('### 经验教训');
    lines.push('');
    lines.push(entry.lesson || '无');
    lines.push('');

    lines.push('### 检查清单');
    lines.push('');
    if (entry.checklist && entry.checklist.length > 0) {
      entry.checklist.forEach((item) => {
        lines.push(`- ${item}`);
      });
    } else {
      lines.push('无');
    }
    lines.push('');

    if (i < entries.length - 1) {
      lines.push('---');
      lines.push('');
    }
  });

  return lines.join('\n');
}

export function writeKnowledgeMarkdown(filePath: string, content: string): void {
  writeFileSync(filePath, content, 'utf-8');
}
