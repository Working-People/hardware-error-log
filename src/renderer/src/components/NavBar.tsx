import { Home, FolderOpen, List, Settings, BookOpen } from 'lucide-react';

interface Props {
  current: string;
  onNavigate: (page: 'home' | 'projects' | 'mistakes' | 'settings' | 'knowledge') => void;
}

export default function NavBar({ current, onNavigate }: Props) {
  const items: { key: 'home' | 'projects' | 'mistakes' | 'knowledge' | 'settings'; label: string; icon: React.ReactNode }[] = [
    { key: 'home', label: '地图', icon: <Home size={20} /> },
    { key: 'projects', label: '项目', icon: <FolderOpen size={20} /> },
    { key: 'mistakes', label: '错题', icon: <List size={20} /> },
    { key: 'knowledge', label: '知识库', icon: <BookOpen size={20} /> },
    { key: 'settings', label: '设置', icon: <Settings size={20} /> },
  ];

  return (
    <nav
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '8px 16px',
        background: 'var(--pixel-panel)',
        borderBottom: '3px solid var(--pixel-border)',
      }}
    >
      <div style={{ fontSize: 22, marginRight: 16, color: 'var(--pixel-accent)', display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ fontSize: 24 }}>⚔️</span>
        <span>像素错题闯关</span>
      </div>
      {items.map((item) => (
        <button
          key={item.key}
          onClick={() => onNavigate(item.key)}
          className={current === item.key ? 'primary' : undefined}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            border: '2px solid var(--pixel-border)',
            background: current === item.key ? 'var(--pixel-accent)' : 'transparent',
          }}
        >
          {item.icon}
          {item.label}
        </button>
      ))}
    </nav>
  );
}
