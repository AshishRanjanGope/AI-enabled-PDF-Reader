import React from 'react';
import {
  Menu,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Maximize2,
  Search,
  Download,
  Printer,
  Sparkles,
  Sun,
  Moon,
  Minimize2,
  FileText,
} from 'lucide-react';
import { useReaderStore } from '../../stores/useReaderStore';
import { useDocumentStore } from '../../stores/useDocumentStore';
import { api } from '../../services/api';

export const PDFToolbar: React.FC = () => {
  const {
    currentPage,
    totalPages,
    scale,
    darkMode,
    leftSidebarOpen,
    rightSidebarOpen,
    searchOpen,
    setPage,
    nextPage,
    prevPage,
    zoomIn,
    zoomOut,
    resetZoom,
    rotateClockwise,
    toggleLeftSidebar,
    toggleRightSidebar,
    setSearchOpen,
    toggleDarkMode,
  } = useReaderStore();

  const { currentDocument } = useDocumentStore();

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

  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
        setIsFullscreen(false);
      }
    }
  };

  return (
    <header className="h-12 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-3 select-none z-20 transition-colors">
      {/* Left controls */}
      <div className="flex items-center space-x-1">
        <button
          onClick={toggleLeftSidebar}
          className={`p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors ${
            leftSidebarOpen ? 'bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400' : ''
          }`}
          title="Toggle Left Sidebar"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-1" />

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
              type="number"
              min={1}
              max={totalPages || 1}
              value={currentPage}
              onChange={(e) => setPage(parseInt(e.target.value) || 1)}
              className="w-10 text-center font-medium py-0.5 px-1 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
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
        <FileText className="w-4 h-4 text-blue-500 shrink-0" />
        <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
          {currentDocument?.title || 'No Document Loaded'}
        </span>
        {currentDocument && (
          <span
            className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${
              currentDocument.document_type === 'digital'
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                : currentDocument.document_type === 'scanned'
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400'
                : 'bg-purple-100 text-purple-700 dark:bg-purple-950/40 dark:text-purple-400'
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
            searchOpen ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400' : 'text-slate-600 dark:text-slate-400'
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
          onClick={toggleFullscreen}
          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
          title="Fullscreen Reading"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>

        <button
          onClick={toggleDarkMode}
          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
          title="Toggle Dark Mode"
        >
          {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
        </button>

        <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-1" />

        {/* AI Assistant toggle */}
        <button
          onClick={toggleRightSidebar}
          className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
            rightSidebarOpen
              ? 'bg-blue-600 text-white shadow-sm hover:bg-blue-700'
              : 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50'
          }`}
          title="Toggle AI Study Assistant"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">AI Assistant</span>
        </button>
      </div>
    </header>
  );
};
