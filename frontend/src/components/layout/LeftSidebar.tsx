import React, { useState, useEffect } from 'react';
import {
  FolderOpen,
  LayoutGrid,
  Bookmark as BookmarkIcon,
  Menu,
  Trash2,
  Plus,
} from 'lucide-react';
import { useReaderStore } from '../../stores/useReaderStore';
import { useDocumentStore } from '../../stores/useDocumentStore';
import { Library } from './Library';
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

  const { currentDocument } = useDocumentStore();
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

  if (!leftSidebarOpen) return (
    <button className="panel-rail" title="Open library" onClick={toggleLeftSidebar}>
      <Menu size={18} /><span>Files</span>
    </button>
  );

  return (
    <aside aria-label="Document library" className="library-panel spatial-panel w-72 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col h-[calc(100vh-3rem)] z-10 select-none transition-colors">
      <div className="panel-heading">
        <button className="panel-toggle" title="Collapse library" onClick={toggleLeftSidebar}>
          <Menu size={18} /> Library
        </button>
      </div>
      {/* Top tabs */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-2 py-1 bg-white dark:bg-slate-900">
        <div className="flex items-center space-x-1">
          <button
            onClick={() => setLeftSidebarTab('library')}
            className={`p-1.5 rounded-md text-xs flex items-center space-x-1 ${
              leftSidebarTab === 'library'
                ? 'bg-brand-50 dark:bg-brand-900/40 text-brand-600 dark:text-brand-400 font-medium'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Document Library"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="text-[11px]">Files</span>
          </button>

          <button
            onClick={() => setLeftSidebarTab('thumbnails')}
            className={`p-1.5 rounded-md text-xs flex items-center space-x-1 ${
              leftSidebarTab === 'thumbnails'
                ? 'bg-brand-50 dark:bg-brand-900/40 text-brand-600 dark:text-brand-400 font-medium'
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
                ? 'bg-brand-50 dark:bg-brand-900/40 text-brand-600 dark:text-brand-400 font-medium'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Bookmarks"
          >
            <BookmarkIcon className="w-3.5 h-3.5" />
            <span className="text-[11px]">Bookmarks</span>
          </button>
        </div>

      </div>

      {/* Main Tab Content */}
      <div className="flex-1 overflow-y-auto p-3">
        {leftSidebarTab === 'library' && <Library />}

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
                          ? 'border-brand-500 ring-2 ring-brand-500/30 bg-brand-50 dark:bg-brand-900/30'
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
                  className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-brand-50 dark:bg-brand-900/40 text-brand-600 dark:text-brand-300 hover:bg-brand-100 transition-colors"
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
                  className="w-full text-xs py-1.5 px-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500"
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
                    className="px-2.5 py-0.5 text-xs font-medium bg-action text-white rounded hover:bg-action-hover"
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
                    className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 hover:border-brand-400 dark:hover:border-brand-500 cursor-pointer group transition-all"
                  >
                    <div className="flex items-center space-x-2 truncate">
                      <BookmarkIcon className="w-3.5 h-3.5 text-brand-500 shrink-0" />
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
                      className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-warm-500 rounded transition-opacity"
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
