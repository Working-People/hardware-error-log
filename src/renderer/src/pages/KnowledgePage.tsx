import { useEffect, useState } from 'react';
import { Search, Filter, Trash2, ExternalLink, AlertCircle, BookOpen, Download } from 'lucide-react';
import { KnowledgeEntry, KnowledgeFilters, Stage } from '@shared/types';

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

export default function KnowledgePage({ onNavigate }: Props) {
  const [entries, setEntries] = useState<KnowledgeEntry[]>([]);
  const [filters, setFilters] = useState<KnowledgeFilters>({});
  const [showFilters, setShowFilters] = useState(false);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState('');

  useEffect(() => {
    loadData();
  }, [filters]);

  async function loadData() {
    try {
      const list = await window.electronAPI.knowledge.list(filters);
      setEntries(list);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleDelete(id: number) {
    if (!confirm('确定删除该知识条目吗？原错题不会被删除。')) return;
    try {
      await window.electronAPI.knowledge.delete(id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleExport() {
    setExporting(true);
    setExportMessage('');
    setError('');
    try {
      const result = await window.electronAPI.knowledge.exportMarkdown();
      if (result.canceled) {
        // 取消时不显示任何提示
      } else if (result.success) {
        setExportMessage(result.message + (result.filePath ? ` (${result.filePath})` : ''));
      } else {
        setError(result.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <BookOpen size={28} color="var(--pixel-accent)" />
        <h1>复盘知识库</h1>
        <div style={{ marginLeft: 'auto' }}>
          <button className="primary" onClick={handleExport} disabled={exporting}>
            <Download size={16} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            {exporting ? '导出中...' : '导出全部'}
          </button>
        </div>
      </div>

      {exportMessage && (
        <div className="pixel-card" style={{ marginBottom: 16, color: 'green', display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertCircle size={18} />{exportMessage}
          <button style={{ marginLeft: 'auto', fontSize: 14, padding: '2px 8px' }} onClick={() => setExportMessage('')}>清除</button>
        </div>
      )}

      {error && (
        <div className="pixel-card" style={{ marginBottom: 16, color: 'var(--pixel-accent)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertCircle size={18} />{error}
          <button style={{ marginLeft: 'auto', fontSize: 14, padding: '2px 8px' }} onClick={() => setError('')}>清除</button>
        </div>
      )}

      <div className="pixel-card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <Search size={18} color="var(--pixel-muted)" />
          <input
            placeholder="搜索标题、问题模式、根因、经验教训..."
            value={filters.keyword || ''}
            onChange={(e) => setFilters({ ...filters, keyword: e.target.value || undefined })}
            style={{ flex: 1, minWidth: 200 }}
          />
          <button onClick={() => setShowFilters((s) => !s)}>
            <Filter size={16} style={{ verticalAlign: 'middle', marginRight: 4 }} />筛选
          </button>
        </div>
        {showFilters && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginTop: 12 }}>
            <div>
              <label>阶段</label>
              <select value={filters.stage || ''} onChange={(e) => setFilters({ ...filters, stage: (e.target.value as Stage) || undefined })}>
                <option value="">全部</option>
                {stages.map((s) => (<option key={s.value} value={s.value}>{s.label}</option>))}
              </select>
            </div>
            <div>
              <label>标签</label>
              <input placeholder="输入标签关键词" value={filters.tag || ''} onChange={(e) => setFilters({ ...filters, tag: e.target.value || undefined })} />
            </div>
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gap: 12 }}>
        {entries.map((entry) => (
          <div key={entry.id} className="pixel-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span className="pixel-badge">{stages.find((s) => s.value === entry.stage)?.label || entry.stage}</span>
              <h3 style={{ margin: 0, flex: 1 }}>{entry.title}</h3>
              <button style={{ fontSize: 14, padding: '2px 8px' }} onClick={() => onNavigate('mistakeDetail', entry.mistakeId)} title="跳回原错题">
                <ExternalLink size={14} />
              </button>
              <button style={{ fontSize: 14, padding: '2px 8px' }} onClick={() => handleDelete(entry.id)} title="删除">
                <Trash2 size={14} />
              </button>
            </div>
            <div style={{ marginBottom: 6 }}><span style={{ color: 'var(--pixel-muted)' }}>问题模式:</span> {entry.problemPattern}</div>
            <div style={{ marginBottom: 6 }}><span style={{ color: 'var(--pixel-muted)' }}>根因模式:</span> {entry.rootCausePattern}</div>
            <div style={{ marginBottom: 6 }}><span style={{ color: 'var(--pixel-muted)' }}>经验教训:</span> {entry.lesson}</div>
            <div style={{ marginBottom: 6 }}>
              <span style={{ color: 'var(--pixel-muted)' }}>检查清单:</span>
              <ul style={{ paddingLeft: 20, margin: '4px 0 0' }}>{entry.checklist.map((item, i) => (<li key={i}>{item}</li>))}</ul>
            </div>
            <div><span style={{ color: 'var(--pixel-muted)' }}>标签:</span> {entry.tags}</div>
          </div>
        ))}
      </div>

      {entries.length === 0 && (
        <div className="pixel-card" style={{ textAlign: 'center', padding: 40 }}>
          <p>知识库为空。将错题状态设为「已修复」或「已通关」后，可在错题详情页沉淀为经验。</p>
        </div>
      )}
    </div>
  );
}
