import { net } from 'electron';
import { getSettings, getMistake, listMistakes, listProjects } from './repositories';
import { getApiKey } from './secrets';
import { AiSummaryResult, ChecklistResult, ProjectReviewResult } from '@shared/types';

async function makeAiRequest(prompt: string, systemContent?: string): Promise<string> {
  const settings = getSettings();
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('未配置 API Key，请在设置中配置');
  }

  return new Promise((resolve, reject) => {
    const request = net.request({
      method: 'POST',
      url: `${settings.baseUrl.replace(/\/$/, '')}/chat/completions`,
    });

    request.setHeader('Content-Type', 'application/json');
    request.setHeader('Authorization', `Bearer ${apiKey}`);

    const body = JSON.stringify({
      model: settings.model,
      temperature: settings.temperature,
      messages: [
        {
          role: 'system',
          content: systemContent || '你是一位资深硬件工程师，擅长对硬件设计、焊接、测试、调试中的错误进行复盘总结。请根据用户提供的错误信息，输出结构化 JSON。',
        },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
    });

    request.on('response', (response) => {
      let data = '';
      response.on('data', (chunk) => {
        data += chunk.toString();
      });
      response.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.error) {
            reject(new Error(`AI API 错误: ${json.error.message || JSON.stringify(json.error)}`));
            return;
          }
          const content = json.choices?.[0]?.message?.content;
          if (!content) {
            reject(new Error('AI 返回内容为空'));
            return;
          }
          resolve(content);
        } catch (err) {
          reject(new Error(`解析 AI 响应失败: ${err instanceof Error ? err.message : String(err)}`));
        }
      });
      response.on('error', (err) => reject(new Error(`请求错误: ${err.message}`)));
    });

    request.on('error', (err) => reject(new Error(`网络错误: ${err.message}`)));
    request.write(body);
    request.end();
  });
}

export async function generateAiSummary(mistakeId: number): Promise<AiSummaryResult> {
  const mistake = getMistake(mistakeId);
  if (!mistake) throw new Error('错误记录不存在');

  const prompt = buildPrompt(mistake);
  const content = await makeAiRequest(prompt);

  const parsed = JSON.parse(content) as Partial<AiSummaryResult>;
  return {
    summary: String(parsed.summary || ''),
    lesson: String(parsed.lesson || ''),
    preventionChecklist: Array.isArray(parsed.preventionChecklist)
      ? parsed.preventionChecklist.map(String)
      : [],
    riskTags: Array.isArray(parsed.riskTags) ? parsed.riskTags.map(String) : [],
  };
}

export async function generateChecklist(mistakeId: number): Promise<ChecklistResult> {
  const mistake = getMistake(mistakeId);
  if (!mistake) throw new Error('错误记录不存在');

  const prompt = `请基于以下硬件工程错误，生成一份设计/测试前的防再犯检查清单，输出 JSON：

标题：${mistake.title}
阶段：${mistake.stage}
现象：${mistake.symptom}
根因：${mistake.rootCause}
修复方案：${mistake.fix}
经验教训：${mistake.lesson}
防再犯措施：${mistake.prevention}

要求 JSON 字段：
- checklist: 检查清单（字符串数组，每条是一个可执行检查项）
- rationale: 生成这些检查项的简要理由`;

  const content = await makeAiRequest(prompt, '你是一位资深硬件工程师，擅长制定设计评审和测试前的检查清单。请输出结构化 JSON。');
  const parsed = JSON.parse(content) as Partial<ChecklistResult>;
  return {
    checklist: Array.isArray(parsed.checklist) ? parsed.checklist.map(String) : [],
    rationale: String(parsed.rationale || ''),
  };
}

export async function generateProjectReview(projectId: number): Promise<ProjectReviewResult> {
  const allMistakes = listMistakes({ projectId });
  if (allMistakes.length === 0) {
    return {
      summary: '该项目暂无任何错题记录。',
      riskPatterns: [],
      commonRootCauses: [],
      nextProjectChecklist: [],
    };
  }

  const projects = listProjects();
  const project = projects.find((p) => p.id === projectId);
  const projectName = project?.name || '未知项目';

  const summaryText = allMistakes
    .map((m) => `- [${m.stage}][${m.severity}] ${m.title}: 现象=${m.symptom}, 根因=${m.rootCause}, 修复=${m.fix}`)
    .join('\n');

  const prompt = `请对以下硬件工程项目进行复盘总结，输出 JSON：

项目名称：${projectName}
错题总数：${allMistakes.length}

错题列表：
${summaryText}

要求 JSON 字段：
- summary: 项目整体复盘摘要（一段话）
- riskPatterns: 风险模式列表（字符串数组）
- commonRootCauses: 常见根因列表（字符串数组）
- nextProjectChecklist: 下次项目检查清单（字符串数组）`;

  const content = await makeAiRequest(prompt, '你是一位资深硬件工程经理，擅长项目复盘和风险模式识别。请输出结构化 JSON。');
  const parsed = JSON.parse(content) as Partial<ProjectReviewResult>;
  return {
    summary: String(parsed.summary || ''),
    riskPatterns: Array.isArray(parsed.riskPatterns) ? parsed.riskPatterns.map(String) : [],
    commonRootCauses: Array.isArray(parsed.commonRootCauses) ? parsed.commonRootCauses.map(String) : [],
    nextProjectChecklist: Array.isArray(parsed.nextProjectChecklist) ? parsed.nextProjectChecklist.map(String) : [],
  };
}

export async function testAiConnection(): Promise<{ success: boolean; message: string }> {
  const settings = getSettings();
  const apiKey = getApiKey();
  if (!apiKey) {
    return { success: false, message: '未配置 API Key' };
  }

  return new Promise((resolve) => {
    const request = net.request({
      method: 'GET',
      url: `${settings.baseUrl.replace(/\/$/, '')}/models`,
    });

    request.setHeader('Authorization', `Bearer ${apiKey}`);

    request.on('response', (response) => {
      let data = '';
      response.on('data', (chunk) => {
        data += chunk.toString();
      });
      response.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.error) {
            resolve({ success: false, message: `连接失败: ${json.error.message || JSON.stringify(json.error)}` });
          } else if (response.statusCode === 200) {
            resolve({ success: true, message: '连接成功' });
          } else {
            resolve({ success: false, message: `连接失败，状态码: ${response.statusCode}` });
          }
        } catch {
          resolve({ success: false, message: `连接失败，状态码: ${response.statusCode}` });
        }
      });
    });

    request.on('error', (err) => {
      resolve({ success: false, message: `网络错误: ${err.message}` });
    });

    request.end();
  });
}

function buildPrompt(mistake: {
  title: string;
  stage: string;
  severity: string;
  symptom: string;
  reproduction: string;
  rootCause: string;
  fix: string;
  lesson: string;
  prevention: string;
  tags: string;
}): string {
  return `请对以下硬件工程错误进行结构化总结，输出 JSON：

标题：${mistake.title}
阶段：${mistake.stage}
严重度：${mistake.severity}
现象：${mistake.symptom}
复现步骤：${mistake.reproduction}
根因：${mistake.rootCause}
修复方案：${mistake.fix}
经验教训：${mistake.lesson}
防再犯措施：${mistake.prevention}
标签：${mistake.tags}

要求 JSON 字段：
- summary: 一句话错误摘要
- lesson: 精炼后的经验教训
- preventionChecklist: 防再犯检查清单（字符串数组）
- riskTags: 风险标签（字符串数组）`;
}
