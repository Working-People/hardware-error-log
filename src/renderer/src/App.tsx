import { useState } from 'react';
import NavBar from './components/NavBar';
import HomePage from './pages/HomePage';
import ProjectPage from './pages/ProjectPage';
import MistakeListPage from './pages/MistakeListPage';
import MistakeDetailPage from './pages/MistakeDetailPage';
import SettingsPage from './pages/SettingsPage';
import KnowledgePage from './pages/KnowledgePage';

type Page = 'home' | 'projects' | 'mistakes' | 'mistakeDetail' | 'settings' | 'knowledge';

export default function App() {
  const [page, setPage] = useState<Page>('home');
  const [mistakeId, setMistakeId] = useState<number | null>(null);

  function navigate(p: Page, mId?: number) {
    if (mId !== undefined) setMistakeId(mId);
    setPage(p);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <NavBar current={page} onNavigate={setPage} />
      <div style={{ flex: 1, overflow: 'auto', padding: 16 }} className="scrollbar-thin">
        {page === 'home' && <HomePage onNavigate={navigate} />}
        {page === 'projects' && <ProjectPage />}
        {page === 'mistakes' && <MistakeListPage onNavigate={navigate} />}
        {page === 'mistakeDetail' && mistakeId !== null && (
          <MistakeDetailPage id={mistakeId} onNavigate={navigate} />
        )}
        {page === 'settings' && <SettingsPage />}
        {page === 'knowledge' && <KnowledgePage onNavigate={navigate} />}
      </div>
    </div>
  );
}
