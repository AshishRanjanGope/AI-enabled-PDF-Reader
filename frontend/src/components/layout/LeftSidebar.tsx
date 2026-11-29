import React, { useRef, useState, useEffect } from 'react';
import {
  FolderOpen,
  LayoutGrid,
  Bookmark as BookmarkIcon,
  UploadCloud,
  Trash2,
  FileText,
  X,
  Plus,
} from 'lucide-react';
import { useReaderStore } from '../../stores/useReaderStore';
import { useDocumentStore } from '../../stores/useDocumentStore';
import { api } from '../../services/api';
import type { Bookmark } from '../../types';

export const LeftSidebar: React.FC = () => {
  const {
    leftSidebarOpen,
    leftSidebarTab,
    setLeftSidebarTab,
    toggleLeftSidebar,
    currentPage,
    totalPages,
    setPage,
  } = useReaderStore();

  const {
    documents,
    currentDocument,
    uploading,
    uploadProgress,
    selectDocument,
    uploadFile,
    deleteDocument,
  } = useDocumentStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [newBookmarkTitle, setNewBookmarkTitle] = useState('');
  const [addingBookmark, setAddingBookmark] = useState(false);

  useEffect(() => {
    if (!currentDocument) {
      setBookmarks([]);
      return;
    }
    api.getBookmarks(currentDocument.id).then(setBookmarks).catch(() => {});
  }, [currentDocument?.id]);

  const handleCreateBookmark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentDocument) return;
    const title = newBookmarkTitle.trim() || `Page ${currentPage} Bookmark`;
    try {
      const created = await api.createBookmark(currentDocument.id, currentPage, title);
      setBookmarks((prev) => [...prev, created]);
      setNewBookmarkTitle('');
      setAddingBookmark(false);
    } catch (err: any) {
      alert(`Bookmark error: ${err.message}`);
    }
  };

  const handleDeleteBookmark = async (bookmarkId: string) => {
    try {
      await api.deleteBookmark(bookmarkId);
      setBookmarks((prev) => prev.filter((b) => b.id !== bookmarkId));
    } catch (err: any) {
      alert(`Delete bookmark error: ${err.message}`);
    }
  };

  if (!leftSidebarOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await uploadFile(file);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type === 'application/pdf') {
      await uploadFile(file);
    }
  };

  return (
    <aside className="w-72 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col h-[calc(100vh-3rem)] z-10 select-none transition-colors">
      {/* Top tabs */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-2 py-1 bg-white dark:bg-slate-900">
        <div className="flex items-center space-x-1">
          <button
            onClick={() => setLeftSidebarTab('library')}
            className={`p-1.5 rounded-md text-xs flex items-center space-x-1 ${
              leftSidebarTab === 'library'
                ? 'bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 font-medium'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Document Library"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="text-[11px]">Library</span>
          </button>

          <button
            onClick={() => setLeftSidebarTab('thumbnails')}
            className={`p-1.5 rounded-md text-xs flex items-center space-x-1 ${
              leftSidebarTab === 'thumbnails'
                ? 'bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 font-medium'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Page Thumbnails"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span className="text-[11px]">Pages</span>
          </button>

          <button
            onClick={() => setLeftSidebarTab('bookmarks')}
            className={`p-1.5 rounded-md text-xs flex items-center space-x-1 ${
              leftSidebarTab === 'bookmarks'
                ? 'bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 font-medium'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Bookmarks"
          >
            <BookmarkIcon className="w-3.5 h-3.5" />
            <span className="text-[11px]">Bookmarks</span>
          </button>
        </div>

        <button
          onClick={toggleLeftSidebar}
          className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          title="Close Sidebar"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Main Tab Content */}
      <div className="flex-1 overflow-y-auto p-3">
        {/* TAB: LIBRARY */}
        {leftSidebarTab === 'library' && (
          <div className="space-y-4">
            {/* Drag & Drop Upload Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-all ${
                dragOver
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                  : 'border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600 bg-white dark:bg-slate-800/50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={handleFileChange}
              />
              <UploadCloud className="w-8 h-8 text-blue-500 mx-auto mb-1" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Upload PDF Document
              </p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                Drag and drop or click to browse
              </p>

              {uploading && (
                <div className="mt-2.5">
                  <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-blue-600 h-1.5 rounded-full transition-all duration-300"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-blue-600 dark:text-blue-400 mt-1 inline-block">
                    Processing {uploadProgress}%
                  </span>
                </div>
              )}
            </div>

            {/* Document List */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Documents ({documents.length})
                </span>
              </div>

              {documents.length === 0 ? (
                <div className="text-center py-8 text-slate-400 dark:text-slate-500 text-xs">
                  No documents uploaded yet. Upload a PDF to begin reading and studying.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {documents.map((doc) => {
                    const isSelected = currentDocument?.id === doc.id;
                    return (
                      <div
                        key={doc.id}
                        onClick={() => selectDocument(doc)}
                        className={`group relative flex items-start justify-between p-2 rounded-lg cursor-pointer transition-all border ${
                          isSelected
                            ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-100 shadow-sm'
                            : 'bg-white dark:bg-slate-800/80 border-slate-200/70 dark:border-slate-700/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-start space-x-2.5 min-w-0 pr-6">
                          <FileText
                            className={`w-4 h-4 mt-0.5 shrink-0 ${
                              isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-medium truncate">{doc.title}</p>
                            <div className="flex items-center space-x-2 text-[10px] text-slate-400 mt-0.5">
                              <span>{doc.page_count} pages</span>
                              <span>•</span>
                              <span>{(doc.file_size / (1024 * 1024)).toFixed(1)} MB</span>
                            </div>
                          </div>
                        </div>

                        {/* Delete button */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (confirm(`Delete "${doc.title}"?`)) {
                              deleteDocument(doc.id);
                            }
                          }}
                          className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-500 rounded transition-opacity"
                          title="Delete document"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: THUMBNAILS */}
        {leftSidebarTab === 'thumbnails' && (
          <div>
            <div className="mb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Pages ({totalPages})
            </div>
            {currentDocument ? (
              <div className="grid grid-cols-2 gap-2">
                {Array.from({ length: totalPages || 1 }, (_, i) => i + 1).map((pNum) => {
                  const isActive = currentPage === pNum;
                  return (
                    <div
                      key={pNum}
                      onClick={() => setPage(pNum)}
                      className={`flex flex-col items-center p-1.5 rounded-md cursor-pointer border transition-all ${
                        isActive
                          ? 'border-blue-500 ring-2 ring-blue-500/30 bg-blue-50 dark:bg-blue-900/30'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-400'
                      }`}
                    >
                      <div className="w-full aspect-[3/4] bg-slate-100 dark:bg-slate-950 rounded flex items-center justify-center overflow-hidden shadow-inner">
                        <img
                          src={api.getPageImageUrl(currentDocument.id, pNum)}
                          alt={`Page ${pNum}`}
                          className="w-full h-full object-contain"
                          loading="lazy"
                          onError={(e) => {
                            // If rendered image not ready yet, show placeholder
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                        <span className="text-xs font-semibold text-slate-400">P. {pNum}</span>
                      </div>
                      <span className="text-[10px] font-medium text-slate-600 dark:text-slate-400 mt-1">
                        Page {pNum}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-8 text-slate-400 text-xs">No active document</div>
            )}
          </div>
        )}

        {/* TAB: BOOKMARKS */}
        {leftSidebarTab === 'bookmarks' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Bookmarks ({bookmarks.length})
              </span>
              {currentDocument && (
                <button
                  onClick={() => setAddingBookmark(!addingBookmark)}
                  className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 hover:bg-blue-100 transition-colors"
                  title="Bookmark current page"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add P. {currentPage}</span>
                </button>
              )}
            </div>

            {addingBookmark && (
              <form onSubmit={handleCreateBookmark} className="p-2.5 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2">
                <input
                  type="text"
                  value={newBookmarkTitle}
                  onChange={(e) => setNewBookmarkTitle(e.target.value)}
                  placeholder={`Bookmark title (Page ${currentPage})`}
                  className="w-full text-xs py-1.5 px-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  autoFocus
                />
                <div className="flex justify-end space-x-1.5">
                  <button
                    type="button"
                    onClick={() => setAddingBookmark(false)}
                    className="px-2 py-0.5 text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-2.5 py-0.5 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            {bookmarks.length === 0 ? (
              <div className="text-center py-8 text-slate-400 dark:text-slate-500 text-xs">
                No bookmarks saved yet. Click "Add P. {currentPage}" to save this location.
              </div>
            ) : (
              <div className="space-y-1.5">
                {bookmarks.map((b) => (
                  <div
                    key={b.id}
                    onClick={() => setPage(b.page_number)}
                    className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 hover:border-blue-400 dark:hover:border-blue-500 cursor-pointer group transition-all"
                  >
                    <div className="flex items-center space-x-2 truncate">
                      <BookmarkIcon className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                      <div className="truncate">
                        <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                          {b.title}
                        </p>
                        <p className="text-[10px] text-slate-400">Page {b.page_number}</p>
                      </div>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteBookmark(b.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-500 rounded transition-opacity"
                      title="Delete bookmark"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
