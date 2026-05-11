import { ExchangeData } from '@shared/types';

function escapeMd(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\n/g, '<br>');
}

export function generateReadme(data: ExchangeData): string {
  const m = data.manifest;
  const lines: string[] = [];
  lines.push('# 硬件错题本 交换包');
  lines.push('');
  lines.push(`- 格式: ${m.format}`);
  lines.push(`- 版本: ${m.schemaVersion}`);
  lines.push(`- 应用: ${m.appName} ${m.appVersion}`);
  lines.push(`- 导出时间: ${m.exportedAt}`);
  lines.push('');
  lines.push('## 内容统计');
  lines.push('');
  lines.push(`- 项目: ${m.counts.projects}`);
  lines.push(`- 错题: ${m.counts.mistakes}`);
  lines.push(`- 附件: ${m.counts.attachments}`);
  lines.push(`- AI 总结: ${m.counts.aiSummaries}`);
  lines.push(`- 知识库: ${m.counts.knowledgeEntries}`);
  lines.push('');
  lines.push('## 文档');
  lines.push('');
  lines.push('- [项目列表](projects.md)');
  lines.push('- [错题列表](mistakes.md)');
  lines.push('- [知识库](knowledge.md)');
  lines.push('');
  lines.push('## 附件');
  lines.push('');
  lines.push('附件文件存放在 `attachments/` 目录下。');
  lines.push('');
  return lines.join('\n');
}

export function generateProjectsDoc(data: ExchangeData): string {
  const lines: string[] = [];
  lines.push('# 项目列表');
  lines.push('');
  data.projects.forEach((p, i) => {
    lines.push(`## ${i + 1}. ${p.name}`);
    lines.push('');
    lines.push(`| 字段 | 内容 |`);
    lines.push(`| --- | --- |`);
    lines.push(`| UUID | ${p.uuid} |`);
    lines.push(`| 描述 | ${escapeMd(p.description)} |`);
    lines.push(`| 颜色 | ${p.color} |`);
    lines.push(`| 创建时间 | ${p.createdAt} |`);
    lines.push(`| 更新时间 | ${p.updatedAt} |`);
    lines.push('');
  });
  return lines.join('\n');
}

export function generateMistakesDoc(data: ExchangeData): string {
  const lines: string[] = [];
  lines.push('# 错题列表');
  lines.push('');
  data.mistakes.forEach((m, i) => {
    const proj = data.projects.find((p) => p.uuid === m.projectUuid);
    lines.push(`## ${i + 1}. ${m.title}`);
    lines.push('');
    lines.push(`| 字段 | 内容 |`);
    lines.push(`| --- | --- |`);
    lines.push(`| UUID | ${m.uuid} |`);
    lines.push(`| 项目 | ${proj ? proj.name : m.projectUuid} |`);
    lines.push(`| 阶段 | ${m.stage} |`);
    lines.push(`| 严重度 | ${m.severity} |`);
    lines.push(`| 状态 | ${m.status} |`);
    lines.push(`| 标签 | ${escapeMd(m.tags)} |`);
    lines.push(`| 创建时间 | ${m.createdAt} |`);
    lines.push(`| 更新时间 | ${m.updatedAt} |`);
    lines.push('');
    lines.push('### 现象');
    lines.push(m.symptom || '无');
    lines.push('');
    lines.push('### 复现步骤');
    lines.push(m.reproduction || '无');
    lines.push('');
    lines.push('### 根因分析');
    lines.push(m.rootCause || '无');
    lines.push('');
    lines.push('### 修复方案');
    lines.push(m.fix || '无');
    lines.push('');
    lines.push('### 经验教训');
    lines.push(m.lesson || '无');
    lines.push('');
    lines.push('### 防再犯措施');
    lines.push(m.prevention || '无');
    lines.push('');

    const atts = data.attachments.filter((a) => a.mistakeUuid === m.uuid);
    if (atts.length > 0) {
      lines.push('### 附件');
      lines.push('');
      atts.forEach((a) => {
        const safeName = a.packagePath ? a.packagePath.split('/').pop() : a.label;
        const isImage = safeName && /\.(png|jpg|jpeg|gif|bmp|webp|svg)$/i.test(safeName);
        if (a.packagePath) {
          if (isImage) {
            lines.push(`![${a.label}](../attachments/${a.packagePath})`);
          } else {
            lines.push(`[${a.label}](../attachments/${a.packagePath})`);
          }
        } else {
          lines.push(`- ${a.label} (原文件未包含)`);
        }
      });
      lines.push('');
    }

    if (i < data.mistakes.length - 1) {
      lines.push('---');
      lines.push('');
    }
  });
  return lines.join('\n');
}

export function generateKnowledgeDoc(data: ExchangeData): string {
  const lines: string[] = [];
  lines.push('# 知识库');
  lines.push('');
  data.knowledgeEntries.forEach((k, i) => {
    lines.push(`## ${i + 1}. ${k.title}`);
    lines.push('');
    lines.push(`| 字段 | 内容 |`);
    lines.push(`| --- | --- |`);
    lines.push(`| UUID | ${k.uuid} |`);
    lines.push(`| 原错题 UUID | ${k.mistakeUuid} |`);
    lines.push(`| 阶段 | ${k.stage} |`);
    lines.push(`| 标签 | ${escapeMd(k.tags)} |`);
    lines.push(`| 创建时间 | ${k.createdAt} |`);
    lines.push(`| 更新时间 | ${k.updatedAt} |`);
    lines.push('');
    lines.push('### 问题模式');
    lines.push(k.problemPattern || '无');
    lines.push('');
    lines.push('### 根因模式');
    lines.push(k.rootCausePattern || '无');
    lines.push('');
    lines.push('### 经验教训');
    lines.push(k.lesson || '无');
    lines.push('');
    lines.push('### 检查清单');
    lines.push('');
    if (k.checklist && k.checklist.length > 0) {
      k.checklist.forEach((item) => lines.push(`- ${item}`));
    } else {
      lines.push('无');
    }
    lines.push('');
    if (i < data.knowledgeEntries.length - 1) {
      lines.push('---');
      lines.push('');
    }
  });
  return lines.join('\n');
}
