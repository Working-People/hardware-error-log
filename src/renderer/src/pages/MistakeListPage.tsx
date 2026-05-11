import { useEffect, useState } from 'react';
import { Plus, Search, Filter, Edit2, Trash2, AlertCircle, Star, CheckCircle, Lock } from 'lucide-react';
import { getMistakeXp, getMistakeGameState } from '../utils/gameProgress';
import { MistakeCard, MistakeFilters, Project, Stage, Severity, Status } from '@shared/types';

interface Props {
  onNavigate: (page: 'mistakeDetail', mistakeId: number) => void;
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

export default function MistakeListPage({ onNavigate }: Props) {
  const [mistakes, setMistakes] = useState<MistakeCard[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [filters, setFilters] = useState<MistakeFilters>({});
  const [showFilters, setShowFilters] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    loadData();
  }, [filters]);

  async function loadData() {
    try {
      const [m, p] = await Promise.all([
        window.electronAPI.mistakes.list(filters),
        window.electronAPI.projects.list(),
      ]);
      setMistakes(m);
      setProjects(p);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleDelete(id: number) {
    if (!confirm('确定删除该错误记录吗？')) return;
    try {
      await window.electronAPI.mistakes.delete(id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  const projectMap = new Map(projects.map((p) => [p.id, p]));

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <Filter size={28} color="var(--pixel-accent)" />
        <h1>错题列表</h1>
        <button className="primary" style={{ marginLeft: 'auto' }} onClick={() => onNavigate('mistakeDetail', 0)}>
          <Plus size={18} style={{ verticalAlign: 'middle', marginRight: 4 }} />
          新建错题
        </button>
      </div>

      {error && (
        <div className="pixel-card" style={{ marginBottom: 16, color: 'var(--pixel-accent)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertCircle size={18} />
          {error}
          <button style={{ marginLeft: 'auto', fontSize: 14, padding: '2px 8px' }} onClick={() => setError('')}>
            清除
          </button>
        </div>
      )}

      <div className="pixel-card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <Search size={18} color="var(--pixel-muted)" />
          <input
            placeholder="搜索标题、现象、根因..."
            value={filters.keyword || ''}
            onChange={(e) => setFilters({ ...filters, keyword: e.target.value || undefined })}
            style={{ flex: 1, minWidth: 200 }}
          />
          <button onClick={() => setShowFilters((s) => !s)}>
            <Filter size={16} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            筛选
          </button>
        </div>

        {showFilters && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginTop: 12 }}>
            <div>
              <label>项目</label>
              <select
                value={filters.projectId || ''}
                onChange={(e) => setFilters({ ...filters, projectId: e.target.value ? Number(e.target.value) : undefined })}
              >
                <option value="">全部</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label>阶段</label>
              <select
                value={filters.stage || ''}
                onChange={(e) => setFilters({ ...filters, stage: (e.target.value as Stage) || undefined })}
              >
                <option value="">全部</option>
                {stages.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label>严重度</label>
              <select
                value={filters.severity || ''}
                onChange={(e) => setFilters({ ...filters, severity: (e.target.value as Severity) || undefined })}
              >
                <option value="">全部</option>
                {severities.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label>状态</label>
              <select
                value={filters.status || ''}
                onChange={(e) => setFilters({ ...filters, status: (e.target.value as Status) || undefined })}
              >
                <option value="">全部</option>
                {statuses.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label>标签</label>
              <input
                placeholder="输入标签关键词"
                value={filters.tag || ''}
                onChange={(e) => setFilters({ ...filters, tag: e.target.value || undefined })}
              />
            </div>
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gap: 12 }}>
        {mistakes.map((m) => {
          const project = projectMap.get(m.projectId);
          return (
            <div key={m.id} className={`pixel-card ${m.status === 'learned' ? 'level-node learned' : ''}`} style={{ display: 'flex', alignItems: 'center', gap: 12, borderColor: m.status === 'fixed' ? 'var(--pixel-gold)' : undefined }}>
              <div style={{ fontSize: 28 }}>
                {m.status === 'learned' ? '🏆' : m.status === 'fixed' ? '🔧' : m.severity === 'critical' ? '💀' : '⚔️'}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 20, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {m.title}
                  <span className={`pixel-badge ${m.severity === 'critical' ? 'critical' : m.status === 'learned' ? 'learned' : ''}`}>
                    {severities.find((s) => s.value === m.severity)?.label || m.severity}
                  </span>
                  <span className="pixel-badge">{stages.find((s) => s.value === m.stage)?.label || m.stage}</span>
                  <span className="pixel-badge">{statuses.find((s) => s.value === m.status)?.label || m.status}</span>
                  <span className="pixel-badge" style={{ color: 'var(--pixel-accent)' }}>
                    <Star size={12} style={{ verticalAlign: 'middle' }} /> {getMistakeXp(m.status)} XP
                  </span>
                  {(() => {
                    const gs = getMistakeGameState(m);
                    if (gs.isClear) return <span className="clear-stamp"><CheckCircle size={12} style={{ verticalAlign: 'middle' }} /> CLEAR</span>;
                    if (gs.isPending) return <span className="pixel-badge" style={{ borderColor: 'var(--pixel-gold)', color: 'var(--pixel-gold)' }}><Lock size={12} style={{ verticalAlign: 'middle' }} /> 待闭环</span>;
                    return null;
                  })()}
                </div>
                <div style={{ color: 'var(--pixel-muted)', fontSize: 16, marginTop: 4 }}>
                  {project?.name || '未知项目'} · {m.tags}
                </div>
              </div>
              <button onClick={() => onNavigate('mistakeDetail', m.id)}>
                <Edit2 size={16} />
              </button>
              <button onClick={() => handleDelete(m.id)}>
                <Trash2 size={16} />
              </button>
            </div>
          );
        })}
      </div>

      {mistakes.length === 0 && (
        <div className="pixel-card" style={{ textAlign: 'center', padding: 40 }}>
          <p>没有找到符合条件的错题记录</p>
        </div>
      )}
    </div>
  );
}
