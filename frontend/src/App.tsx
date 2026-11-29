import React, { useEffect } from 'react';
import { PDFToolbar } from './components/pdf-toolbar/PDFToolbar';
import { LeftSidebar } from './components/layout/LeftSidebar';
import { PDFViewer } from './components/pdf-reader/PDFViewer';
import { AIAssistantSidebar } from './components/ai-assistant/AIAssistantSidebar';
import { useDocumentStore } from './stores/useDocumentStore';
import { useReaderStore } from './stores/useReaderStore';
import { Search, X } from 'lucide-react';

export const App: React.FC = () => {
  const { fetchDocuments } = useDocumentStore();
  const { searchOpen, searchQuery, setSearchQuery, setSearchOpen } = useReaderStore();

  useEffect(() => {
    fetchDocuments();
  }, []);

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans">
      {/* Top Microsoft Edge-inspired Toolbar */}
      <PDFToolbar />

      {/* Main 3-Panel Layout */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Sidebar (Library, Thumbnails, Bookmarks) */}
        <LeftSidebar />

        {/* Center Primary PDF Reader */}
        <main className="flex-1 flex flex-col relative overflow-hidden">
          {/* In-Document Search Overlay */}
          {searchOpen && (
            <div className="absolute top-3 right-4 z-30 flex items-center bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg shadow-lg px-2 py-1.5 space-x-1.5 animate-in fade-in slide-in-from-top-2 duration-150">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find in document..."
                className="text-xs w-48 bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none"
              />
              <button
                onClick={() => setSearchOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <PDFViewer />
        </main>

        {/* Right AI Assistant Sidebar (Chat, Explain, Summary, Questions, Notes) */}
        <AIAssistantSidebar />
      </div>
    </div>
  );
};

export default App;
