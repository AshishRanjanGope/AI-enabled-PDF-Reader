import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Maximize2,
  Search,
  Download,
  Printer,
  Sun,
  Moon,
  LogOut,
  FileText,
} from 'lucide-react';
import { useReaderStore } from '../../stores/useReaderStore';
import { useDocumentStore } from '../../stores/useDocumentStore';
import { useLibrary } from '../../stores/useLibrary';
import { useContext } from 'react';
import { SessionContext } from '../../services/session';
import { api } from '../../services/api';

export const PDFToolbar: React.FC<{ onFullscreen: () => void }> = ({ onFullscreen }) => {
  const {
    currentPage,
    totalPages,
    scale,
    darkMode,
    searchOpen,
    setPage,
    nextPage,
    prevPage,
    zoomIn,
    zoomOut,
    resetZoom,
    rotateClockwise,
    setSearchOpen,
    toggleDarkMode,
  } = useReaderStore();

  const session = useContext(SessionContext);
  const { currentDocument } = useDocumentStore();

  const title = useLibrary(state => currentDocument && (state.names[currentDocument.id] || currentDocument.title));

  const handleDownload = () => {
    if (!currentDocument) return;
    const url = api.getDocumentFileUrl(currentDocument.id);
    const a = document.createElement('a');
    a.href = url;
    a.download = currentDocument.file_name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePrint = () => {
    if (!currentDocument) return;
    const url = api.getDocumentFileUrl(currentDocument.id);
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.src = url;
    document.body.appendChild(iframe);
    iframe.contentWindow?.print();
  };

  return (
    <header aria-label="PDF controls" className="reader-toolbar h-12 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-3 select-none z-20 transition-colors">
      {/* Left controls */}
      <div className="flex items-center space-x-1">
        <span className="wordmark">Smart<span>PDF</span></span>
        {/* Page navigation */}
        <div className="flex items-center space-x-1 text-xs text-slate-600 dark:text-slate-400">
          <button
            onClick={prevPage}
            disabled={currentPage <= 1}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            title="Previous Page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center space-x-1">
            <input
              aria-label="Current page"
              type="number"
              min={1}
              max={totalPages || 1}
              value={currentPage}
              onChange={(e) => setPage(parseInt(e.target.value) || 1)}
              className="w-10 text-center font-medium py-0.5 px-1 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
            <span>/ {totalPages || 1}</span>
          </div>
          <button
            onClick={nextPage}
            disabled={currentPage >= totalPages}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            title="Next Page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-1" />

        {/* Zoom controls */}
        <div className="flex items-center space-x-0.5">
          <button
            onClick={zoomOut}
            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            onClick={resetZoom}
            className="px-2 py-0.5 text-xs font-medium rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            title="Reset Zoom"
          >
            {Math.round(scale * 100)}%
          </button>
          <button
            onClick={zoomIn}
            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Middle: Document Title & Badge */}
      <div className="hidden md:flex items-center space-x-2 max-w-md truncate px-2">
        <FileText className="w-4 h-4 text-brand-500 shrink-0" />
        <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
          {title || 'No Document Loaded'}
        </span>
        {currentDocument && (
          <span
            className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${
              currentDocument.document_type === 'digital'
                ? 'bg-gold-100 text-gold-700 dark:bg-gold-950/40 dark:text-gold-400'
                : currentDocument.document_type === 'scanned'
                ? 'bg-gold-100 text-gold-700 dark:bg-gold-950/40 dark:text-gold-400'
                : 'bg-brand-100 text-brand-700 dark:bg-brand-950/40 dark:text-brand-400'
            }`}
          >
            {currentDocument.document_type}
          </span>
        )}
      </div>

      {/* Right controls */}
      <div className="flex items-center space-x-1">
        <button
          onClick={rotateClockwise}
          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
          title="Rotate 90° Clockwise"
        >
          <RotateCw className="w-4 h-4" />
        </button>

        <button
          onClick={() => setSearchOpen(!searchOpen)}
          className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
            searchOpen ? 'bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400' : 'text-slate-600 dark:text-slate-400'
          }`}
          title="Search in PDF"
        >
          <Search className="w-4 h-4" />
        </button>

        <button
          onClick={handlePrint}
          disabled={!currentDocument}
          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 disabled:opacity-40"
          title="Print Document"
        >
          <Printer className="w-4 h-4" />
        </button>

        <button
          onClick={handleDownload}
          disabled={!currentDocument}
          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 disabled:opacity-40"
          title="Download PDF"
        >
          <Download className="w-4 h-4" />
        </button>

        <button
          onClick={onFullscreen} disabled={!currentDocument}
          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
          title="Fullscreen Reading"
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        <button
          onClick={toggleDarkMode}
          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
          title="Toggle Dark Mode"
        >
          {darkMode ? <Sun className="w-4 h-4 text-gold-400" /> : <Moon className="w-4 h-4" />}
        </button>

        {session.demoEndsAt && <span className="demo-badge" title={'Temporary workspace until ' + session.demoEndsAt + ' or sign-out'}>Demo</span>}
        <button className="account-logout" title={'Sign out of ' + session.email} aria-label="Sign out" onClick={session.logout}>
          <LogOut size={16} /><span>Sign out</span>
        </button>
      </div>
    </header>
  );
};
