import { useEffect, useState } from 'react';
import { Settings, TestTube, Key, Globe, Thermometer, Trash2, AlertCircle, Download, Upload, Package, FileWarning } from 'lucide-react';

export default function SettingsPage() {
  const [baseUrl, setBaseUrl] = useState('https://api.openai.com/v1');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('gpt-4o-mini');
  const [temperature, setTemperature] = useState(0.7);
  const [hasKey, setHasKey] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Exchange package states
  const [exporting, setExporting] = useState(false);
  const [exportResult, setExportResult] = useState<string>('');
  const [importPreview, setImportPreview] = useState<{
    sessionId: string;
    summary: { newProjects: number; newMistakes: number; newAttachments: number; newAiSummaries: number; newKnowledgeEntries: number; skipped: number; conflicts: number; missingAttachments: number };
    conflicts: { type: string; uuid: string; reason: string }[];
    duplicates: { type: string; uuid: string; reason: string }[];
    missingAttachments: { uuid: string; label: string; reason: string }[];
  } | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<string>('');
  const [exchangeError, setExchangeError] = useState<string>('');
  const [skippedDetails, setSkippedDetails] = useState<{ type: string; uuid: string; reason: string }[]>([]);

  useEffect(() => {
    loadSettings();
  }, []);

  async function loadSettings() {
    try {
      const s = await window.electronAPI.settings.get();
      setBaseUrl(s.baseUrl);
      setModel(s.model);
      setTemperature(s.temperature);
      setHasKey(s.hasApiKey);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleSave() {
    setError('');
    setSuccessMsg('');
    try {
      await window.electronAPI.settings.update({
        baseUrl,
        apiKey: apiKey || undefined,
        model,
        temperature,
      });
      setApiKey('');
      await loadSettings();
      setSuccessMsg('设置已保存');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleClearKey() {
    if (!confirm('确定清空已保存的 API Key 吗？')) return;
    setError('');
    setSuccessMsg('');
    try {
      await window.electronAPI.settings.update({
        baseUrl,
        clearApiKey: true,
        model,
        temperature,
      });
      setApiKey('');
      await loadSettings();
      setSuccessMsg('API Key 已清空');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    setError('');
    try {
      const result = await window.electronAPI.settings.testAiConnection();
      setTestResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setTesting(false);
    }
  }

  async function handleExportAll() {
    setExporting(true);
    setExportResult('');
    setExchangeError('');
    try {
      const result = await window.electronAPI.exchange.exportAll();
      if (result.canceled) {
        setExportResult('');
      } else if (result.success) {
        setExportResult(`导出成功: ${result.filePath} (项目${result.counts.projects}, 错题${result.counts.mistakes}, 附件${result.counts.attachments}, AI总结${result.counts.aiSummaries}, 知识库${result.counts.knowledgeEntries}${result.counts.missingAttachments > 0 ? `, 缺失附件${result.counts.missingAttachments}` : ''})`);
      } else {
        setExchangeError(result.message);
      }
    } catch (err) {
      setExchangeError(err instanceof Error ? err.message : String(err));
    } finally {
      setExporting(false);
    }
  }

  async function handlePreviewImport() {
    setImportPreview(null);
    setImportResult('');
    setExchangeError('');
    setSkippedDetails([]);
    try {
      const result = await window.electronAPI.exchange.previewImport();
      if (result.canceled) {
        return;
      }
      if (!result.success) {
        setExchangeError(result.message);
        return;
      }
      if (result.sessionId) {
        setImportPreview({
          sessionId: result.sessionId,
          summary: result.summary,
          conflicts: result.conflicts,
          duplicates: result.duplicates,
          missingAttachments: result.missingAttachments,
        });
      }
    } catch (err) {
      setExchangeError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleApplyImport() {
    if (!importPreview) return;
    setImporting(true);
    setImportResult('');
    setExchangeError('');
    setSkippedDetails([]);
    try {
      const result = await window.electronAPI.exchange.applyImport(importPreview.sessionId);
      if (result.success) {
        const totalCreated = result.created.projects + result.created.mistakes + result.created.attachments + result.created.aiSummaries + result.created.knowledgeEntries;
        let msg: string;
        if (totalCreated === 0) {
          if (result.skipped > 0) {
            msg = `没有新增内容。导入内容已存在或被判定为重复，已跳过 ${result.skipped} 条。`;
          } else {
            msg = '导入完成，但没有可写入的新内容；请检查导入包是否包含项目/错题父级数据或是否已全部存在。';
          }
        } else {
          msg = `导入完成: 新增项目${result.created.projects}, 错题${result.created.mistakes}, 附件${result.created.attachments}, AI总结${result.created.aiSummaries}, 知识库${result.created.knowledgeEntries}; 跳过${result.skipped}; 冲突${result.conflicts}${result.missingAttachments > 0 ? `; 缺失附件${result.missingAttachments}` : ''}`;
        }
        setImportResult(msg);
        setSkippedDetails(result.skippedDetails || []);
        setImportPreview(null);
      } else {
        setExchangeError(result.message);
      }
    } catch (err) {
      setExchangeError(err instanceof Error ? err.message : String(err));
    } finally {
      setImporting(false);
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <Settings size={28} color="var(--pixel-accent)" />
        <h1>设置</h1>
      </div>

      <div className="pixel-card" style={{ maxWidth: 600 }}>
        {error && (
          <div style={{ color: 'var(--pixel-accent)', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
            <AlertCircle size={16} />
            {error}
          </div>
        )}

        {successMsg && (
          <div style={{ color: 'var(--pixel-green)', marginBottom: 12 }}>
            {successMsg}
          </div>
        )}

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Globe size={16} />
            Base URL
          </label>
          <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Key size={16} />
            API Key {hasKey && <span style={{ color: 'var(--pixel-green)' }}>(已配置)</span>}
          </label>
          <input
            type="password"
            placeholder={hasKey ? '已配置，输入新值可覆盖' : '请输入 API Key'}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
          {hasKey && (
            <button style={{ marginTop: 8, fontSize: 16, padding: '4px 10px' }} onClick={handleClearKey}>
              <Trash2 size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              清空已保存的 Key
            </button>
          )}
        </div>

        <div style={{ marginBottom: 16 }}>
          <label>Model</label>
          <input value={model} onChange={(e) => setModel(e.target.value)} />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Thermometer size={16} />
            Temperature: {temperature}
          </label>
          <input
            type="range"
            min={0}
            max={2}
            step={0.1}
            value={temperature}
            onChange={(e) => setTemperature(Number(e.target.value))}
          />
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="primary" onClick={handleSave}>
            保存设置
          </button>
          <button onClick={handleTest} disabled={testing}>
            <TestTube size={16} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            {testing ? '测试中...' : '测试连接'}
          </button>
        </div>

        {testResult && (
          <div
            style={{
              marginTop: 12,
              padding: 10,
              border: `2px solid ${testResult.success ? 'var(--pixel-green)' : 'var(--pixel-accent)'}`,
              color: testResult.success ? 'var(--pixel-green)' : 'var(--pixel-accent)',
            }}
          >
            {testResult.message}
          </div>
        )}
      </div>

      <div className="pixel-card" style={{ maxWidth: 600, marginTop: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Package size={20} color="var(--pixel-accent)" />
          <h2>数据交换</h2>
        </div>

        {exchangeError && (
          <div style={{ color: 'var(--pixel-accent)', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
            <AlertCircle size={16} />
            {exchangeError}
          </div>
        )}

        <div style={{ marginBottom: 16 }}>
          <button className="primary" onClick={handleExportAll} disabled={exporting} style={{ width: '100%', marginBottom: 8 }}>
            <Download size={16} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            {exporting ? '导出中...' : '导出完整交换包'}
          </button>
          {exportResult && (
            <div style={{ color: 'var(--pixel-green)', fontSize: 14 }}>
              {exportResult}
            </div>
          )}
        </div>

        <div style={{ marginBottom: 16 }}>
          <button onClick={handlePreviewImport} disabled={importing} style={{ width: '100%', marginBottom: 8 }}>
            <Upload size={16} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            导入交换包
          </button>
        </div>

        {importPreview && (
          <div style={{ border: '2px solid var(--pixel-border)', padding: 12 }}>
            <h3 style={{ marginTop: 0 }}>导入预览</h3>
            <div style={{ fontSize: 14, marginBottom: 8 }}>
              <div>新增: 项目{importPreview.summary.newProjects}, 错题{importPreview.summary.newMistakes}, 附件{importPreview.summary.newAttachments}, AI总结{importPreview.summary.newAiSummaries}, 知识库{importPreview.summary.newKnowledgeEntries}</div>
              <div>跳过: {importPreview.summary.skipped}</div>
              {importPreview.summary.conflicts > 0 && <div style={{ color: 'var(--pixel-accent)' }}>冲突: {importPreview.summary.conflicts}</div>}
              {importPreview.summary.missingAttachments > 0 && <div style={{ color: 'var(--pixel-accent)' }}><FileWarning size={14} style={{ verticalAlign: 'middle' }} /> 缺失附件: {importPreview.summary.missingAttachments}</div>}
            </div>

            {importPreview.conflicts.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                <div style={{ color: 'var(--pixel-accent)', fontSize: 14 }}>冲突详情:</div>
                {importPreview.conflicts.map((c, i) => (
                  <div key={i} style={{ fontSize: 13, color: 'var(--pixel-accent)' }}>{c.type} {c.uuid}: {c.reason}</div>
                ))}
              </div>
            )}

            {importPreview.missingAttachments.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                <div style={{ color: 'var(--pixel-accent)', fontSize: 14 }}>缺失附件:</div>
                {importPreview.missingAttachments.map((a, i) => (
                  <div key={i} style={{ fontSize: 13, color: 'var(--pixel-muted)' }}>{a.label}: {a.reason}</div>
                ))}
              </div>
            )}

            <button className="primary" onClick={handleApplyImport} disabled={importing} style={{ width: '100%' }}>
              {importing ? '导入中...' : '确认导入'}
            </button>
          </div>
        )}

        {importResult && (
          <div style={{ color: 'var(--pixel-green)', fontSize: 14, marginTop: 8 }}>
            {importResult}
          </div>
        )}

        {skippedDetails.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: 14, color: 'var(--pixel-muted)', marginBottom: 4 }}>跳过原因（前 20 条）:</div>
            {skippedDetails.map((s, i) => (
              <div key={i} style={{ fontSize: 13, color: 'var(--pixel-muted)' }}>{s.type} {s.uuid.slice(0, 8)}...: {s.reason}</div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
