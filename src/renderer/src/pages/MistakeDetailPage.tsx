import { useEffect, useState } from 'react';
import {
  Save, Trash2, ArrowLeft, Sparkles, AlertCircle, Paperclip, Plus, FolderOpen, ExternalLink,
  ClipboardList, Search, BookOpen, Copy, Check, Star, Target, Shield, Trophy,
} from 'lucide-react';
import { getMistakeXp, STATUS_HINT } from '../utils/gameProgress';
import {
  MistakeCardInput, Project, Stage, Severity, Status, Attachment, AttachmentKind,
  AiSummaryResult, ChecklistResult, SimilarMistakeResult, KnowledgeEntry,
} from '@shared/types';

interface Props {
  id: number;
  onNavigate: (page: 'mistakes' | 'home' | 'mistakeDetail', mId?: number) => void;
}

const stages: { value: Stage; label: string }[] = [
  { value: 'schematic', label: '原理图' },
  { value: 'pcb', label: 'PCB' },
  { value: 'bom', label: 'BOM' },
  { value: 'assembly', label: '焊接' },
  { value: 'power_on', label: '上电' },
  { value: 'debug', label: '调试' },
  { value: 'reliability', label: '可靠性' },
  { value: 'emc', label: 'EMC' },
];

const severities: { value: Severity; label: string }[] = [
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' },
  { value: 'critical', label: '致命' },
];

const statuses: { value: Status; label: string }[] = [
  { value: 'new', label: '新增' },
  { value: 'located', label: '已定位' },
  { value: 'fixed', label: '已修复' },
  { value: 'learned', label: '已通关' },
];

const attachmentKinds: { value: AttachmentKind; label: string }[] = [
  { value: 'waveform', label: '波形' },
  { value: 'pcb', label: 'PCB' },
  { value: 'schematic', label: '原理图' },
  { value: 'photo', label: '照片' },
  { value: 'test_report', label: '测试报告' },
  { value: 'other', label: '其他' },
];

export default function MistakeDetailPage({ id, onNavigate }: Props) {
  const [savedId, setSavedId] = useState(id);
  const isNew = savedId === 0;

  const [projects, setProjects] = useState<Project[]>([]);
  const [form, setForm] = useState<MistakeCardInput>({
    projectId: 0, title: '', stage: 'schematic', severity: 'medium',
    symptom: '', reproduction: '', rootCause: '', fix: '', lesson: '', prevention: '', tags: '', status: 'new',
  });
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [editingAtt, setEditingAtt] = useState<Attachment | null>(null);

  const [aiResult, setAiResult] = useState<AiSummaryResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const [checklistResult, setChecklistResult] = useState<ChecklistResult | null>(null);
  const [checklistLoading, setChecklistLoading] = useState(false);

  const [similarMistakes, setSimilarMistakes] = useState<SimilarMistakeResult[]>([]);

  const [knowledgeEntry, setKnowledgeEntry] = useState<KnowledgeEntry | null>(null);
  const [knowledgeLoading, setKnowledgeLoading] = useState(false);

  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);
  const [manualPath, setManualPath] = useState('');
  const [xpPop, setXpPop] = useState('');

  useEffect(() => {
    loadProjects();
    if (id !== 0) {
      setSavedId(id);
      loadMistake(id);
    } else {
      setSavedId(0);
      resetForm();
    }
  }, [id]);

  function resetForm() {
    setForm({
      projectId: 0, title: '', stage: 'schematic', severity: 'medium',
      symptom: '', reproduction: '', rootCause: '', fix: '', lesson: '', prevention: '', tags: '', status: 'new',
    });
    setAttachments([]);
    setAiResult(null);
    setAiError('');
    setChecklistResult(null);
    setSimilarMistakes([]);
    setKnowledgeEntry(null);
    setError('');
    setSaveError('');
  }

  async function loadProjects() {
    try {
      const list = await window.electronAPI.projects.list();
      setProjects(list);
      if (savedId === 0 && list.length > 0 && form.projectId === 0) {
        setForm((f) => ({ ...f, projectId: list[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function loadMistake(mistakeId: number) {
    try {
      const m = await window.electronAPI.mistakes.get(mistakeId);
      if (!m) { setError('错误记录不存在或已被删除'); return; }
      setForm({
        projectId: m.projectId, title: m.title, stage: m.stage, severity: m.severity,
        symptom: m.symptom, reproduction: m.reproduction, rootCause: m.rootCause,
        fix: m.fix, lesson: m.lesson, prevention: m.prevention, tags: m.tags, status: m.status,
      });
      const atts = await window.electronAPI.attachments.list(mistakeId);
      setAttachments(atts);
      const summary = await window.electronAPI.ai.getSummary(mistakeId);
      if (summary) {
        setAiResult({ summary: summary.summary, lesson: summary.lesson, preventionChecklist: summary.preventionChecklist, riskTags: summary.riskTags });
      } else { setAiResult(null); }
      const similar = await window.electronAPI.ai.findSimilarMistakes(mistakeId);
      setSimilarMistakes(similar);
      setAiError(''); setSaveError(''); setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleSave() {
    setSaveError('');
    if (!form.title.trim()) { setSaveError('标题不能为空'); return; }
    if (!form.projectId) { setSaveError('必须选择项目'); return; }
    try {
      if (isNew) {
        const created = await window.electronAPI.mistakes.create(form);
        setSavedId(created.id);
      } else {
        await window.electronAPI.mistakes.update(savedId, form);
      }
      if (form.status === 'learned') {
        setXpPop(`+${getMistakeXp('learned')} XP CLEAR!`);
        setTimeout(() => setXpPop(''), 2000);
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleDelete() {
    if (!confirm('确定删除该错误记录吗？')) return;
    try {
      await window.electronAPI.mistakes.delete(savedId);
      onNavigate('mistakes');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleGenerateAi() {
    if (!savedId || savedId === 0) { setAiError('请先保存错误记录'); return; }
    setAiLoading(true); setAiError('');
    try {
      const result = await window.electronAPI.ai.generateSummary(savedId);
      setAiResult(result);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally { setAiLoading(false); }
  }

  async function handleGenerateChecklist() {
    if (!savedId || savedId === 0) { setAiError('请先保存错误记录'); return; }
    setChecklistLoading(true); setAiError('');
    try {
      const result = await window.electronAPI.ai.generateChecklist(savedId);
      setChecklistResult(result);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally { setChecklistLoading(false); }
  }

  async function handleWritePrevention() {
    if (!checklistResult) return;
    const text = checklistResult.checklist.join('\n');
    setForm((f) => ({ ...f, prevention: f.prevention ? f.prevention + '\n' + text : text }));
  }

  async function handleCreateKnowledge() {
    if (!savedId || savedId === 0) return;
    setKnowledgeLoading(true);
    try {
      const entry = await window.electronAPI.knowledge.createFromMistake(savedId);
      setKnowledgeEntry(entry);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally { setKnowledgeLoading(false); }
  }

  async function handleAddAttachment() {
    if (!savedId || savedId === 0) { setError('请先保存错误记录'); return; }
    try {
      const filePath = await window.electronAPI.dialog.openFile();
      if (!filePath) return;
      await window.electronAPI.attachments.add({ mistakeId: savedId, filePath, label: '附件', kind: 'other' });
      const atts = await window.electronAPI.attachments.list(savedId);
      setAttachments(atts);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleAddAttachmentManual() {
    if (!savedId || savedId === 0) { setError('请先保存错误记录'); return; }
    setShowManualInput(true);
  }

  async function confirmManualInput() {
    const path = manualPath.trim();
    if (!path) return;
    try {
      await window.electronAPI.attachments.add({ mistakeId: savedId, filePath: path, label: '附件', kind: 'other' });
      const atts = await window.electronAPI.attachments.list(savedId);
      setAttachments(atts);
      setManualPath('');
      setShowManualInput(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleUpdateAttachment() {
    if (!editingAtt) return;
    try {
      await window.electronAPI.attachments.update(editingAtt.id, {
        label: editingAtt.label,
        kind: editingAtt.kind,
        note: editingAtt.note,
        instrument: editingAtt.instrument,
        setup: editingAtt.setup,
        environment: editingAtt.environment,
        expected: editingAtt.expected,
        actual: editingAtt.actual,
      });
      const atts = await window.electronAPI.attachments.list(savedId);
      setAttachments(atts);
      setEditingAtt(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleOpenAttachment(att: Attachment) {
    try {
      const result = await window.electronAPI.attachments.open(att.id);
      if (!result.success) setError(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleRemoveAttachment(attId: number) {
    try {
      await window.electronAPI.attachments.remove(attId);
      const atts = await window.electronAPI.attachments.list(savedId);
      setAttachments(atts);
      if (editingAtt?.id === attId) setEditingAtt(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  const noProjects = projects.length === 0;
  const canLearn = form.status === 'fixed' || form.status === 'learned';

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <button onClick={() => onNavigate('mistakes')}><ArrowLeft size={18} /></button>
        <h1>{isNew ? '新建错题' : '编辑错题'}</h1>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button className="primary" onClick={handleSave} disabled={noProjects}>
            <Save size={16} style={{ verticalAlign: 'middle', marginRight: 4 }} />保存
          </button>
          {!isNew && (
            <button onClick={handleDelete}><Trash2 size={16} /></button>
          )}
        </div>
      </div>

      {noProjects && (
        <div className="pixel-card" style={{ marginBottom: 16, color: 'var(--pixel-accent)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertCircle size={18} />
          没有可用项目，请先去「项目」页创建项目后再保存错题。
        </div>
      )}

      {saveError && (
        <div className="pixel-card" style={{ marginBottom: 16, color: 'var(--pixel-accent)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertCircle size={18} />{saveError}
        </div>
      )}

      {error && (
        <div className="pixel-card" style={{ marginBottom: 16, color: 'var(--pixel-accent)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertCircle size={18} />{error}
          <button style={{ marginLeft: 'auto', fontSize: 14, padding: '2px 8px' }} onClick={() => setError('')}>清除</button>
        </div>
      )}

      {xpPop && <div className="xp-pop">{xpPop}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: 16 }}>
        <div>
          <div className="pixel-card">
            <div style={{ marginBottom: 12 }}>
              <label>标题</label>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 12 }}>
              <div><label>项目</label>
                <select value={form.projectId} onChange={(e) => setForm({ ...form, projectId: Number(e.target.value) })}>
                  {projects.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
                </select>
              </div>
              <div><label>阶段</label>
                <select value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value as Stage })}>
                  {stages.map((s) => (<option key={s.value} value={s.value}>{s.label}</option>))}
                </select>
              </div>
              <div><label>严重度</label>
                <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value as Severity })}>
                  {severities.map((s) => (<option key={s.value} value={s.value}>{s.label}</option>))}
                </select>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
              <div><label>状态</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Status })}>
                  {statuses.map((s) => (<option key={s.value} value={s.value}>{s.label}</option>))}
                </select>
              </div>
              <div><label>标签（逗号分隔）</label>
                <input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />
              </div>
            </div>
            <div style={{ marginBottom: 12 }}><label>现象</label><textarea value={form.symptom} onChange={(e) => setForm({ ...form, symptom: e.target.value })} /></div>
            <div style={{ marginBottom: 12 }}><label>复现步骤</label><textarea value={form.reproduction} onChange={(e) => setForm({ ...form, reproduction: e.target.value })} /></div>
            <div style={{ marginBottom: 12 }}><label>根因分析</label><textarea value={form.rootCause} onChange={(e) => setForm({ ...form, rootCause: e.target.value })} /></div>
            <div style={{ marginBottom: 12 }}><label>修复方案</label><textarea value={form.fix} onChange={(e) => setForm({ ...form, fix: e.target.value })} /></div>
            <div style={{ marginBottom: 12 }}><label>经验教训</label><textarea value={form.lesson} onChange={(e) => setForm({ ...form, lesson: e.target.value })} /></div>
            <div style={{ marginBottom: 12 }}><label>防再犯措施</label><textarea value={form.prevention} onChange={(e) => setForm({ ...form, prevention: e.target.value })} /></div>
          </div>

          <div className="pixel-card" style={{ marginTop: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <Paperclip size={20} color="var(--pixel-accent)" /><h3>证据链</h3>
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                <button className="primary" style={{ fontSize: 16, padding: '4px 10px' }} onClick={handleAddAttachment}>
                  <FolderOpen size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />选择文件
                </button>
                <button style={{ fontSize: 16, padding: '4px 10px' }} onClick={handleAddAttachmentManual}>
                  <Plus size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />手动输入
                </button>
              </div>
            </div>
            {showManualInput && (
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <input
                  type="text"
                  value={manualPath}
                  onChange={(e) => setManualPath(e.target.value)}
                  placeholder="请输入文件路径或 URL"
                  style={{ flex: 1 }}
                  onKeyDown={(e) => { if (e.key === 'Enter') confirmManualInput(); if (e.key === 'Escape') { setShowManualInput(false); setManualPath(''); } }}
                />
                <button className="primary" onClick={confirmManualInput}>确认</button>
                <button onClick={() => { setShowManualInput(false); setManualPath(''); }}>取消</button>
              </div>
            )}
            {attachments.length === 0 && <p style={{ color: 'var(--pixel-muted)' }}>暂无附件</p>}
            {attachments.map((att) => (
              <div key={att.id} className="pixel-card" style={{ marginBottom: 10, padding: 10 }}>
                {editingAtt?.id === att.id ? (
                  <div style={{ display: 'grid', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <select value={editingAtt.kind} onChange={(e) => setEditingAtt({ ...editingAtt, kind: e.target.value as AttachmentKind })}>
                        {attachmentKinds.map((k) => (<option key={k.value} value={k.value}>{k.label}</option>))}
                      </select>
                      <input value={editingAtt.label} onChange={(e) => setEditingAtt({ ...editingAtt, label: e.target.value })} placeholder="标签" />
                    </div>
                    <input value={editingAtt.instrument} onChange={(e) => setEditingAtt({ ...editingAtt, instrument: e.target.value })} placeholder="仪器/设备" />
                    <input value={editingAtt.setup} onChange={(e) => setEditingAtt({ ...editingAtt, setup: e.target.value })} placeholder="测试条件/连接方式" />
                    <input value={editingAtt.environment} onChange={(e) => setEditingAtt({ ...editingAtt, environment: e.target.value })} placeholder="环境条件" />
                    <input value={editingAtt.expected} onChange={(e) => setEditingAtt({ ...editingAtt, expected: e.target.value })} placeholder="期望结果" />
                    <input value={editingAtt.actual} onChange={(e) => setEditingAtt({ ...editingAtt, actual: e.target.value })} placeholder="实测结果" />
                    <textarea value={editingAtt.note} onChange={(e) => setEditingAtt({ ...editingAtt, note: e.target.value })} placeholder="备注" />
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="primary" style={{ fontSize: 16, padding: '4px 10px' }} onClick={handleUpdateAttachment}>保存</button>
                      <button style={{ fontSize: 16, padding: '4px 10px' }} onClick={() => setEditingAtt(null)}>取消</button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <span className="pixel-badge">{attachmentKinds.find((k) => k.value === att.kind)?.label || att.kind || '其他'}</span>
                      <span style={{ flex: 1, fontSize: 16, wordBreak: 'break-all' }}>{att.label}: {att.filePath}</span>
                    </div>
                    {att.instrument && <div style={{ fontSize: 14, color: 'var(--pixel-muted)' }}>仪器: {att.instrument}</div>}
                    {att.setup && <div style={{ fontSize: 14, color: 'var(--pixel-muted)' }}>条件: {att.setup}</div>}
                    {att.environment && <div style={{ fontSize: 14, color: 'var(--pixel-muted)' }}>环境: {att.environment}</div>}
                    {att.expected && <div style={{ fontSize: 14, color: 'var(--pixel-muted)' }}>期望: {att.expected}</div>}
                    {att.actual && <div style={{ fontSize: 14, color: 'var(--pixel-muted)' }}>实测: {att.actual}</div>}
                    {att.note && <div style={{ fontSize: 14, color: 'var(--pixel-muted)' }}>备注: {att.note}</div>}
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                      <button style={{ fontSize: 14, padding: '2px 8px' }} onClick={() => handleOpenAttachment(att)} title="打开"><ExternalLink size={14} /></button>
                      <button style={{ fontSize: 14, padding: '2px 8px' }} onClick={() => setEditingAtt(att)} title="编辑">编辑</button>
                      <button style={{ fontSize: 14, padding: '2px 8px' }} onClick={() => handleRemoveAttachment(att.id)} title="删除"><Trash2 size={14} /></button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="quest-panel" style={{ marginBottom: 16 }}>
            <div className="quest-title">
              <Target size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              关卡进度
            </div>
            <div className="quest-xp">
              <Star size={16} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              当前可获得 {getMistakeXp(form.status)} XP
            </div>
            <div className="quest-hint">
              {(() => {
                const hint = STATUS_HINT[form.status];
                if (form.status === 'learned') {
                  return <span style={{ color: 'var(--pixel-green)' }}><Shield size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />{hint}</span>;
                }
                if (form.status === 'fixed') {
                  return <span style={{ color: 'var(--pixel-gold)' }}><Trophy size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />{hint}</span>;
                }
                return hint;
              })()}
            </div>
            {form.status === 'learned' && (
              <div style={{ marginTop: 8 }}>
                <span className="clear-stamp"><Check size={14} style={{ verticalAlign: 'middle' }} /> CLEAR</span>
              </div>
            )}
          </div>

          <div className="pixel-card" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <Sparkles size={20} color="var(--pixel-gold)" /><h3>AI 总结</h3>
            </div>
            <button className="primary" onClick={handleGenerateAi} disabled={aiLoading} style={{ width: '100%', marginBottom: 12 }}>
              {aiLoading ? '生成中...' : '生成 AI 总结'}
            </button>
            {aiError && <div style={{ color: 'var(--pixel-accent)', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}><AlertCircle size={16} />{aiError}</div>}
            {aiResult && (
              <div>
                <div style={{ marginBottom: 10 }}><div style={{ color: 'var(--pixel-muted)', fontSize: 16 }}>摘要</div><div>{aiResult.summary}</div></div>
                <div style={{ marginBottom: 10 }}><div style={{ color: 'var(--pixel-muted)', fontSize: 16 }}>经验教训</div><div>{aiResult.lesson}</div></div>
                <div style={{ marginBottom: 10 }}><div style={{ color: 'var(--pixel-muted)', fontSize: 16 }}>防再犯检查清单</div><ul style={{ paddingLeft: 20, margin: 0 }}>{aiResult.preventionChecklist.map((item, i) => (<li key={i}>{item}</li>))}</ul></div>
                <div><div style={{ color: 'var(--pixel-muted)', fontSize: 16 }}>风险标签</div><div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>{aiResult.riskTags.map((tag, i) => (<span key={i} className="pixel-badge">{tag}</span>))}</div></div>
              </div>
            )}
            {!aiResult && !aiError && <p style={{ color: 'var(--pixel-muted)', fontSize: 16 }}>点击上方按钮生成 AI 总结</p>}
          </div>

          <div className="pixel-card" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <ClipboardList size={20} color="var(--pixel-accent)" /><h3>AI 检查清单</h3>
            </div>
            <button className="primary" onClick={handleGenerateChecklist} disabled={checklistLoading} style={{ width: '100%', marginBottom: 12 }}>
              {checklistLoading ? '生成中...' : '生成检查清单'}
            </button>
            {checklistResult && (
              <div>
                <ul style={{ paddingLeft: 20, margin: 0 }}>{checklistResult.checklist.map((item, i) => (<li key={i}>{item}</li>))}</ul>
                <div style={{ marginTop: 8, color: 'var(--pixel-muted)', fontSize: 14 }}>理由: {checklistResult.rationale}</div>
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button className="primary" style={{ flex: 1 }} onClick={handleWritePrevention}>写入防再犯措施</button>
                  <button style={{ fontSize: 16, padding: '6px 10px' }} onClick={async () => {
                    const text = checklistResult.checklist.join('\n') + '\n\n理由: ' + checklistResult.rationale;
                    await navigator.clipboard.writeText(text);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }} title="复制">
                    {copied ? <Check size={16} /> : <Copy size={16} />}
                  </button>
                </div>
              </div>
            )}
            {!checklistResult && <p style={{ color: 'var(--pixel-muted)', fontSize: 16 }}>点击上方按钮生成设计/测试前检查清单</p>}
          </div>

          <div className="pixel-card" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <Search size={20} color="var(--pixel-accent)" /><h3>相似错题</h3>
            </div>
            {similarMistakes.length === 0 ? (
              <p style={{ color: 'var(--pixel-muted)' }}>暂无相似错题</p>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {similarMistakes.map((s) => (
                  <button key={s.mistakeId} onClick={() => onNavigate('mistakeDetail', s.mistakeId)} style={{ textAlign: 'left', padding: 8 }}>
                    <div>{s.title}</div>
                    <div style={{ fontSize: 14, color: 'var(--pixel-muted)' }}>{s.matchedReason}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pixel-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <BookOpen size={20} color="var(--pixel-green)" /><h3>知识库</h3>
            </div>
            {canLearn ? (
              <div>
                <button className="primary" style={{ width: '100%', marginBottom: 10 }} onClick={handleCreateKnowledge} disabled={knowledgeLoading}>
                  {knowledgeLoading ? '沉淀中...' : '沉淀为经验'}
                </button>
                {knowledgeEntry && (
                  <div style={{ color: 'var(--pixel-green)' }}>
                    已沉淀为知识条目 #{knowledgeEntry.id}
                  </div>
                )}
              </div>
            ) : (
              <p style={{ color: 'var(--pixel-muted)' }}>将状态设为「已修复」或「已通关」后可沉淀为经验</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
