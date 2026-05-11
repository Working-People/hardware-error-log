import { useEffect, useState } from 'react';
import { Map, Trophy, Zap, AlertTriangle, CheckCircle, Star, Lock } from 'lucide-react';
import { Project, MistakeCard } from '@shared/types';
import { calculateGameProgress, getMistakeXp } from '../utils/gameProgress';

interface Props {
  onNavigate: (page: 'mistakeDetail', mistakeId: number) => void;
}

function HomePageHud({ mistakes }: { mistakes: MistakeCard[] }) {
  const progress = calculateGameProgress(mistakes);
  return (
    <div className="game-hud">
      <div className="pixel-badge">
        <Trophy size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
        Lv.{progress.level}
      </div>
      <div style={{ width: 160 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginBottom: 2 }}>
          <span>XP {progress.totalXp}</span>
          <span style={{ color: 'var(--pixel-muted)' }}>{progress.currentLevelXp}/{progress.nextLevelXp}</span>
        </div>
        <div className="xp-bar">
          <div className="xp-bar-fill" style={{ width: `${progress.progressPercent}%` }} />
        </div>
      </div>
      <div className="pixel-badge learned">
        <CheckCircle size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
        {progress.clearCount} 通关
      </div>
      {progress.pendingCount > 0 && (
        <div className="pixel-badge" style={{ borderColor: 'var(--pixel-gold)', color: 'var(--pixel-gold)' }}>
          <Lock size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
          {progress.pendingCount} 待闭环
        </div>
      )}
    </div>
  );
}

export default function HomePage({ onNavigate }: Props) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [mistakes, setMistakes] = useState<MistakeCard[]>([]);

  const [error, setError] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      const [p, m] = await Promise.all([window.electronAPI.projects.list(), window.electronAPI.mistakes.list()]);
      setProjects(p);
      setMistakes(m);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  const stageLabel: Record<string, string> = {
    schematic: '原理图',
    pcb: 'PCB',
    bom: 'BOM',
    assembly: '焊接',
    power_on: '上电',
    debug: '调试',
    reliability: '可靠性',
    emc: 'EMC',
  };

  const severityIcon = (s: string) => {
    if (s === 'critical') return <AlertTriangle size={16} color="#e94560" />;
    if (s === 'high') return <AlertTriangle size={16} color="#e67e22" />;
    return <Zap size={16} color="#f1c40f" />;
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
        <Map size={32} color="var(--pixel-accent)" />
        <h1>像素闯关地图</h1>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12 }}>
          <HomePageHud mistakes={mistakes} />
        </div>
      </div>

      {error && (
        <div className="pixel-card" style={{ marginBottom: 16, color: 'var(--pixel-accent)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertTriangle size={18} />
          {error}
          <button style={{ marginLeft: 'auto', fontSize: 14, padding: '2px 8px' }} onClick={() => setError('')}>
            清除
          </button>
        </div>
      )}

      {projects.length === 0 && (
        <div className="pixel-card" style={{ textAlign: 'center', padding: 40 }}>
          <p>暂无项目，先去「项目」页创建地图章节吧！</p>
        </div>
      )}

      {projects.map((project) => {
        const projectMistakes = mistakes.filter((m) => m.projectId === project.id);
        return (
          <div key={project.id} className="pixel-card" style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <div
                style={{
                  width: 16,
                  height: 16,
                  background: project.color,
                  border: '2px solid var(--pixel-border)',
                  imageRendering: 'pixelated',
                }}
              />
              <h2 style={{ color: project.color }}>{project.name}</h2>
              <span style={{ color: 'var(--pixel-muted)', fontSize: 16 }}>
                {projectMistakes.length} 关
              </span>
            </div>

            {projectMistakes.length === 0 && (
              <p style={{ color: 'var(--pixel-muted)' }}>本章节暂无关卡，去「错题」页添加吧</p>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              {projectMistakes.map((m) => {
                const statusClass = `level-node ${m.status}`;
                return (
                  <button
                    key={m.id}
                    className={statusClass}
                    onClick={() => onNavigate('mistakeDetail', m.id)}
                  >
                    <div style={{ fontSize: 24, marginBottom: 4 }}>
                      {m.status === 'learned' ? '🏆' : m.status === 'fixed' ? '🔧' : m.severity === 'critical' ? '💀' : '⚔️'}
                    </div>
                    <div style={{ fontSize: 14, wordBreak: 'break-all', lineHeight: 1.2 }}>
                      {m.title.slice(0, 10)}{m.title.length > 10 ? '…' : ''}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--pixel-muted)', marginTop: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                      {severityIcon(m.severity)}
                      {stageLabel[m.stage] || m.stage}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--pixel-accent)', marginTop: 2 }}>
                      <Star size={10} style={{ verticalAlign: 'middle' }} /> {getMistakeXp(m.status)} XP
                    </div>
                    {m.status === 'learned' && (
                      <div className="clear-stamp" style={{ position: 'absolute', top: -6, right: -6 }}>
                        CLEAR
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
