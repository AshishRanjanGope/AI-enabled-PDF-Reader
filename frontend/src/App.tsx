import React, { useEffect } from 'react';
import { PDFToolbar } from './components/pdf-toolbar/PDFToolbar';
import { LeftSidebar } from './components/layout/LeftSidebar';
import { PDFViewer } from './components/pdf-reader/PDFViewer';
import { AIAssistantSidebar } from './components/ai-assistant/AIAssistantSidebar';
import { useDocumentStore } from './stores/useDocumentStore';
import { useReaderStore } from './stores/useReaderStore';
import { Minimize2, Search, X } from 'lucide-react';

export const App: React.FC = () => {
  const { fetchDocuments, currentDocument } = useDocumentStore();
  const { searchOpen, searchQuery, setSearchQuery, setSearchOpen } = useReaderStore();

  useEffect(() => {
    fetchDocuments();
  }, []);

  const [reading, setReading] = React.useState(false);
  const [showExit, setShowExit] = React.useState(true);
  const exitReading = () => {
    setReading(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  };
  const enterReading = () => {
    setSearchOpen(false);
    setReading(true);
    // Keep the same distraction-free layout when native fullscreen is unavailable.
    void document.documentElement.requestFullscreen?.().catch(() => {});
  };
  useEffect(() => {
    if (!reading) return;
    let timer: number;
    const reveal = () => {
      setShowExit(true);
      clearTimeout(timer);
      timer = window.setTimeout(() => setShowExit(false), 1800);
    };
    const sync = () => { if (!document.fullscreenElement) setReading(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') exitReading(); };
    reveal();
    document.addEventListener('fullscreenchange', sync);
    window.addEventListener('keydown', key);
    window.addEventListener('pointermove', reveal);
    window.addEventListener('pointerdown', reveal);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('fullscreenchange', sync);
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointermove', reveal);
      window.removeEventListener('pointerdown', reveal);
    };
  }, [reading]);

  return (
    <div data-reading={reading} className="spatial-app flex flex-col overflow-hidden font-sans">
      <PDFToolbar onFullscreen={enterReading} />
      {reading && (
        <button className="exit-reading" data-visible={showExit} onClick={exitReading} title="Exit fullscreen (Esc)">
          <Minimize2 size={16} /> Exit fullscreen
        </button>
      )}

      {/* Main 3-Panel Layout */}
      <div className="workspace-panels flex-1 flex overflow-hidden relative">
        {/* Left Sidebar (Library, Thumbnails, Bookmarks) */}
        <LeftSidebar />

        {/* Center Primary PDF Reader */}
        <main className="reader-panel flex-1 flex flex-col relative overflow-hidden">
          {/* In-Document Search Overlay */}
          {searchOpen && (
            <div className="search-panel absolute top-3 right-4 z-30 flex items-center bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg shadow-lg px-2 py-1.5 space-x-1.5 animate-in fade-in slide-in-from-top-2 duration-150">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Find in document"
                placeholder="Find in document..."
                className="text-xs w-48 bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none"
              />
              <button
                aria-label="Close search"
                onClick={() => setSearchOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <PDFViewer reading={reading} />
        </main>

        {/* Right AI Assistant Sidebar (Chat, Explain, Summary, Notes) */}
        <AIAssistantSidebar key={currentDocument?.id} />
      </div>
    </div>
  );
};

export default App;
