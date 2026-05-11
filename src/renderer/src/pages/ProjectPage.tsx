import { useEffect, useState } from 'react';
import { Plus, Trash2, Edit2, FolderOpen, AlertCircle, FileText, Copy, Check } from 'lucide-react';
import { Project, ProjectInput, ProjectReviewResult } from '@shared/types';

export default function ProjectPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [editing, setEditing] = useState<Project | null>(null);
  const [form, setForm] = useState<ProjectInput>({ name: '', description: '', color: '#3b82f6' });
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');

  const [reviewProject, setReviewProject] = useState<Project | null>(null);
  const [reviewResult, setReviewResult] = useState<ProjectReviewResult | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    loadProjects();
  }, []);

  async function loadProjects() {
    try {
      const list = await window.electronAPI.projects.list();
      setProjects(list);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function resetForm() {
    setForm({ name: '', description: '', color: '#3b82f6' });
    setEditing(null);
    setShowForm(false);
  }

  async function handleSubmit() {
    setError('');
    if (!form.name.trim()) { setError('项目名称不能为空'); return; }
    try {
      if (editing) {
        await window.electronAPI.projects.update(editing.id, form);
      } else {
        await window.electronAPI.projects.create(form);
      }
      resetForm();
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleDelete(id: number) {
    if (!confirm('确定删除该项目及所有关联错误吗？')) return;
    try {
      await window.electronAPI.projects.delete(id);
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function startEdit(p: Project) {
    setEditing(p);
    setForm({ name: p.name, description: p.description, color: p.color });
    setShowForm(true);
  }

  async function handleGenerateReview(p: Project) {
    setReviewProject(p);
    setReviewLoading(true);
    setReviewError('');
    setReviewResult(null);
    try {
      const result = await window.electronAPI.ai.generateProjectReview(p.id);
      setReviewResult(result);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : String(err));
    } finally {
      setReviewLoading(false);
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <FolderOpen size={28} color="var(--pixel-accent)" />
        <h1>项目章节</h1>
        <button className="primary" style={{ marginLeft: 'auto' }} onClick={() => setShowForm(true)}>
          <Plus size={18} style={{ verticalAlign: 'middle', marginRight: 4 }} />
          新建项目
        </button>
      </div>

      {error && (
        <div className="pixel-card" style={{ marginBottom: 16, color: 'var(--pixel-accent)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertCircle size={18} />{error}
          <button style={{ marginLeft: 'auto', fontSize: 14, padding: '2px 8px' }} onClick={() => setError('')}>清除</button>
        </div>
      )}

      {showForm && (
        <div className="pixel-card" style={{ marginBottom: 16 }}>
          <h3>{editing ? '编辑项目' : '新建项目'}</h3>
          <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
            <div><label>名称</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><label>描述</label><input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div><label>颜色</label><input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} style={{ width: 60, height: 36, padding: 2 }} /></div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="primary" onClick={handleSubmit}>保存</button>
              <button onClick={resetForm}>取消</button>
            </div>
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gap: 12 }}>
        {projects.map((p) => (
          <div key={p.id} className="pixel-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
              <div style={{ width: 20, height: 20, background: p.color, border: '2px solid var(--pixel-border)' }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 20 }}>{p.name}</div>
                <div style={{ color: 'var(--pixel-muted)', fontSize: 16 }}>{p.description}</div>
              </div>
              <button onClick={() => startEdit(p)}><Edit2 size={16} /></button>
              <button onClick={() => handleDelete(p.id)}><Trash2 size={16} /></button>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button style={{ fontSize: 16, padding: '4px 10px' }} onClick={() => handleGenerateReview(p)}>
                <FileText size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                项目复盘报告
              </button>
            </div>
          </div>
        ))}
      </div>

      {reviewProject && (
        <div className="pixel-card" style={{ marginTop: 16 }}>
          <h3>项目复盘报告: {reviewProject.name}</h3>
          {reviewLoading && <p>生成中...</p>}
          {reviewError && <div style={{ color: 'var(--pixel-accent)' }}><AlertCircle size={16} style={{ verticalAlign: 'middle' }} /> {reviewError}</div>}
          {reviewResult && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
                <button style={{ fontSize: 14, padding: '4px 10px' }} onClick={async () => {
                  const text = [
                    '项目复盘报告: ' + reviewProject?.name,
                    '',
                    '摘要',
                    reviewResult.summary,
                    '',
                    '风险模式',
                    ...reviewResult.riskPatterns,
                    '',
                    '常见根因',
                    ...reviewResult.commonRootCauses,
                    '',
                    '下次项目检查清单',
                    ...reviewResult.nextProjectChecklist,
                  ].join('\n');
                  await navigator.clipboard.writeText(text);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}>
                  {copied ? <><Check size={14} style={{ verticalAlign: 'middle' }} /> 已复制</> : <><Copy size={14} style={{ verticalAlign: 'middle' }} /> 复制报告</>}
                </button>
              </div>
              <div style={{ marginBottom: 10 }}><div style={{ color: 'var(--pixel-muted)', fontSize: 16 }}>摘要</div><div>{reviewResult.summary}</div></div>
              <div style={{ marginBottom: 10 }}><div style={{ color: 'var(--pixel-muted)', fontSize: 16 }}>风险模式</div><ul style={{ paddingLeft: 20, margin: 0 }}>{reviewResult.riskPatterns.map((item, i) => (<li key={i}>{item}</li>))}</ul></div>
              <div style={{ marginBottom: 10 }}><div style={{ color: 'var(--pixel-muted)', fontSize: 16 }}>常见根因</div><ul style={{ paddingLeft: 20, margin: 0 }}>{reviewResult.commonRootCauses.map((item, i) => (<li key={i}>{item}</li>))}</ul></div>
              <div style={{ marginBottom: 10 }}><div style={{ color: 'var(--pixel-muted)', fontSize: 16 }}>下次项目检查清单</div><ul style={{ paddingLeft: 20, margin: 0 }}>{reviewResult.nextProjectChecklist.map((item, i) => (<li key={i}>{item}</li>))}</ul></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
