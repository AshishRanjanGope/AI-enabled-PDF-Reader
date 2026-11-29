import React, { useEffect, useRef, useState, useCallback } from 'react';
import { pdfjsLib } from '../../utils/pdfWorker';
import { useReaderStore } from '../../stores/useReaderStore';
import { useDocumentStore } from '../../stores/useDocumentStore';
import { api } from '../../services/api';
import { Sparkles, FileText, Copy, Check, MessageSquare, Highlighter, StickyNote } from 'lucide-react';
import type { Annotation } from '../../types';

interface SelectionMenuPos {
  x: number;
  y: number;
  text: string;
}

export const PDFViewer: React.FC = () => {
  const {
    scale,
    setScale,
    rotation,
    currentPage,
    searchQuery,
    searchOpen,
    setTotalPages,
    setSelectedText,
    setRightSidebarTab,
  } = useReaderStore();

  const { currentDocument } = useDocumentStore();

  const containerRef = useRef<HTMLDivElement>(null);
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectionMenu, setSelectionMenu] = useState<SelectionMenuPos | null>(null);
  const [copied, setCopied] = useState(false);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [highlightToast, setHighlightToast] = useState(false);

  // Fetch annotations when document changes
  useEffect(() => {
    if (!currentDocument) {
      setAnnotations([]);
      return;
    }
    api.getAnnotations(currentDocument.id)
      .then(setAnnotations)
      .catch((err) => console.error('Failed to load annotations:', err));
  }, [currentDocument?.id]);

  // Load PDF Document when currentDocument changes
  useEffect(() => {
    if (!currentDocument) {
      setPdfDoc(null);
      setTotalPages(1);
      return;
    }

    let isCancelled = false;
    setLoadingPdf(true);
    setErrorMsg(null);

    const pdfUrl = api.getDocumentFileUrl(currentDocument.id);

    const loadingTask = pdfjsLib.getDocument({
      url: pdfUrl,
      cMapUrl: 'https://unpkg.com/pdfjs-dist@4.10.38/cmaps/',
      cMapPacked: true,
    });

    loadingTask.promise
      .then((loadedDoc: any) => {
        if (!isCancelled) {
          setPdfDoc(loadedDoc);
          setTotalPages(loadedDoc.numPages);
          setLoadingPdf(false);
        }
      })
      .catch((err: any) => {
        if (!isCancelled) {
          console.error('Error loading PDF document:', err);
          setErrorMsg('Failed to load PDF file. Please verify file integrity.');
          setLoadingPdf(false);
        }
      });

    return () => {
      isCancelled = true;
      loadingTask.destroy();
    };
  }, [currentDocument?.id]);

  // Trackpad pinch-to-zoom (wheel with ctrlKey)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.1 : 0.1;
        const newScale = Math.min(3.0, Math.max(0.5, Math.round((scale + delta) * 10) / 10));
        setScale(newScale);
      }
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, [scale, setScale]);

  // Touch screen pinch-to-zoom
  const touchDistRef = useRef<number | null>(null);
  const initialScaleRef = useRef<number>(scale);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const d = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      touchDistRef.current = d;
      initialScaleRef.current = scale;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && touchDistRef.current !== null) {
      const d = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const factor = d / touchDistRef.current;
      const newScale = Math.min(3.0, Math.max(0.5, Math.round(initialScaleRef.current * factor * 10) / 10));
      setScale(newScale);
    }
  };

  const handleTouchEnd = () => {
    touchDistRef.current = null;
  };

  // Handle Text Selection for Floating Toolbar
  const handleMouseUp = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      setSelectionMenu(null);
      return;
    }

    const text = selection.toString().trim();
    if (!text || text.length < 2) {
      setSelectionMenu(null);
      return;
    }

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();

    if (containerRef.current) {
      const containerRect = containerRef.current.getBoundingClientRect();
      setSelectionMenu({
        x: rect.left + rect.width / 2 - containerRect.left,
        y: rect.top - containerRect.top - 45,
        text,
      });
      setSelectedText(text, { x: rect.left, y: rect.top });
    }
  }, [setSelectedText]);

  // Jump to page when currentPage changes from toolbar / thumbnail
  useEffect(() => {
    if (!containerRef.current) return;
    const pageEl = containerRef.current.querySelector(`[data-page-number="${currentPage}"]`);
    if (pageEl) {
      pageEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [currentPage]);

  // Save reading position to localStorage
  useEffect(() => {
    if (!currentDocument) return;
    try {
      localStorage.setItem(
        `smartpdf_reading_pos_${currentDocument.id}`,
        JSON.stringify({ page: currentPage, scale, rotation })
      );
    } catch {}
  }, [currentDocument?.id, currentPage, scale, rotation]);

  // Copy selected text
  const handleCopy = () => {
    if (selectionMenu?.text) {
      navigator.clipboard.writeText(selectionMenu.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const handleHighlight = async (color: string = '#fef08a') => {
    if (!currentDocument || !selectionMenu?.text) return;
    const textToHighlight = selectionMenu.text;
    try {
      const created = await api.createAnnotation(currentDocument.id, {
        page_number: currentPage,
        annotation_type: 'highlight',
        color,
        selected_text: textToHighlight,
      });
      setAnnotations((prev) => [...prev, created]);
      setSelectionMenu(null);
      window.getSelection()?.removeAllRanges();
      setHighlightToast(true);
      setTimeout(() => setHighlightToast(false), 2000);
    } catch (err: any) {
      alert(`Highlight error: ${err.message}`);
    }
  };

  // Ask AI about selection
  const handleAction = (tab: 'chat' | 'explain' | 'summary' | 'notes') => {
    if (selectionMenu?.text) {
      setSelectedText(selectionMenu.text);
      setRightSidebarTab(tab);
      setSelectionMenu(null);
    }
  };

  if (!currentDocument) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-100 dark:bg-slate-950 text-slate-500">
        <FileText className="w-16 h-16 text-slate-300 dark:text-slate-700 mb-4 stroke-[1.5]" />
        <h2 className="text-base font-semibold text-slate-700 dark:text-slate-300">
          No PDF Open
        </h2>
        <p className="text-xs text-slate-500 max-w-sm mt-1">
          Select a document from the left library or upload a new PDF to start reading and analyzing with AI.
        </p>
      </div>
    );
  }

  if (loadingPdf) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 bg-slate-100 dark:bg-slate-950">
        <div className="w-10 h-10 border-3 border-blue-500 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
          Loading {currentDocument.title}...
        </p>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 bg-slate-100 dark:bg-slate-950 text-red-500">
        <p className="text-sm font-medium">{errorMsg}</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onMouseUp={handleMouseUp}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="relative flex-1 h-[calc(100vh-3rem)] overflow-y-auto bg-slate-200/80 dark:bg-slate-950/90 flex flex-col items-center py-6 px-4 select-text touch-none"
    >
      {/* Toast Notification */}
      {highlightToast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 text-white px-3.5 py-1.5 rounded-full text-xs font-medium shadow-xl flex items-center space-x-2 border border-slate-700/80 backdrop-blur animate-in fade-in slide-in-from-top-2 duration-150">
          <Check className="w-3.5 h-3.5 text-emerald-400" />
          <span>Text Highlighted</span>
        </div>
      )}

      {/* Floating Selection Toolbar */}
      {selectionMenu && (
        <div
          style={{
            left: `${Math.max(20, selectionMenu.x - 140)}px`,
            top: `${Math.max(10, selectionMenu.y)}px`,
          }}
          className="absolute z-30 flex items-center bg-slate-900/95 dark:bg-slate-800 text-white rounded-lg shadow-xl px-1.5 py-1 space-x-1 backdrop-blur border border-slate-700/60 animate-in fade-in zoom-in-95 duration-150"
        >
          <button
            onClick={() => handleAction('explain')}
            className="flex items-center space-x-1 px-2 py-1 rounded hover:bg-slate-700/80 text-xs font-medium text-blue-400"
            title="Explain in simple terms"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Explain</span>
          </button>

          <button
            onClick={() => handleAction('chat')}
            className="flex items-center space-x-1 px-2 py-1 rounded hover:bg-slate-700/80 text-xs font-medium text-purple-400"
            title="Ask AI about this"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Ask AI</span>
          </button>

          <button
            onClick={() => handleAction('summary')}
            className="flex items-center space-x-1 px-2 py-1 rounded hover:bg-slate-700/80 text-xs font-medium text-emerald-400"
            title="Summarize concept"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Summarize</span>
          </button>

          <button
            onClick={() => handleHighlight('#fef08a')}
            className="flex items-center space-x-1 px-2 py-1 rounded hover:bg-slate-700/80 text-xs font-medium text-amber-300"
            title="Highlight selection"
          >
            <Highlighter className="w-3.5 h-3.5" />
            <span>Highlight</span>
          </button>

          <button
            onClick={() => handleAction('notes')}
            className="flex items-center space-x-1 px-2 py-1 rounded hover:bg-slate-700/80 text-xs font-medium text-cyan-400"
            title="Add note about this"
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span>Note</span>
          </button>

          <div className="w-px h-3.5 bg-slate-700 mx-0.5" />

          <button
            onClick={handleCopy}
            className="p-1 rounded hover:bg-slate-700/80 text-slate-300"
            title="Copy text"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      )}

      {/* Pages Container */}
      {pdfDoc && (
        <div className="flex flex-col items-center space-y-6">
          {Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1).map((pNum) => (
            <PDFPageRenderer
              key={`${currentDocument.id}-${pNum}-${scale}-${rotation}-${annotations.length}`}
              pdfDoc={pdfDoc}
              pageNumber={pNum}
              scale={scale}
              rotation={rotation}
              searchQuery={searchOpen ? searchQuery : ''}
              pageAnnotations={annotations.filter((a) => a.page_number === pNum && a.annotation_type === 'highlight')}
            />
          ))}
        </div>
      )}
    </div>
  );
};

interface PageProps {
  pdfDoc: any;
  pageNumber: number;
  scale: number;
  rotation: number;
  searchQuery: string;
  pageAnnotations: Annotation[];
}

const PDFPageRenderer: React.FC<PageProps> = ({
  pdfDoc,
  pageNumber,
  scale,
  rotation,
  searchQuery,
  pageAnnotations,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [pageSize, setPageSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    let cancel = false;
    let renderTask: any = null;

    pdfDoc.getPage(pageNumber).then((page: any) => {
      if (cancel) return;

      const viewport = page.getViewport({ scale: scale * 1.5, rotation });
      const cssViewport = page.getViewport({ scale, rotation });
      setPageSize({ width: cssViewport.width, height: cssViewport.height });

      const canvas = canvasRef.current;
      if (!canvas) return;

      const context = canvas.getContext('2d');
      if (!context) return;

      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.style.width = `${cssViewport.width}px`;
      canvas.style.height = `${cssViewport.height}px`;

      const renderContext = {
        canvasContext: context,
        viewport: viewport,
      };

      renderTask = page.render(renderContext);
      renderTask.promise
        .then(() => {
          if (cancel) return;

          // Render Text Layer
          return page.getTextContent();
        })
        .then((textContent: any) => {
          if (cancel || !textContent || !textLayerRef.current) return;
          const textLayerDiv = textLayerRef.current;
          textLayerDiv.innerHTML = '';
          textLayerDiv.style.width = `${cssViewport.width}px`;
          textLayerDiv.style.height = `${cssViewport.height}px`;

          // Simple native text layer renderer
          textContent.items.forEach((item: any) => {
            if (!item.str) return;

            const span = document.createElement('span');
            span.textContent = item.str;
            span.style.left = `${item.transform[4] * scale}px`;
            span.style.top = `${cssViewport.height - item.transform[5] * scale - item.height * scale}px`;
            span.style.fontSize = `${item.height * scale}px`;
            span.style.fontFamily = item.fontName || 'sans-serif';
            span.style.position = 'absolute';
            span.style.whiteSpace = 'pre';
            span.style.color = 'transparent';
            span.style.cursor = 'text';

            // Check if this text matches any saved highlights
            const itemLower = item.str.toLowerCase().trim();
            const highlight = pageAnnotations.find((ann) => {
              const annLower = (ann.selected_text || '').toLowerCase().trim();
              return annLower && itemLower && (annLower.includes(itemLower) || itemLower.includes(annLower));
            });

            if (highlight) {
              span.style.backgroundColor = highlight.color || 'rgba(254, 240, 138, 0.85)';
              span.style.borderRadius = '2px';
              span.style.boxShadow = '0 0 0 1px rgba(234, 179, 8, 0.5)';
              span.style.color = '#0f172a';
            }

            if (searchQuery && item.str.toLowerCase().includes(searchQuery.toLowerCase())) {
              span.style.backgroundColor = 'rgba(255, 235, 59, 0.45)';
              span.style.borderRadius = '2px';
              span.style.color = '#0f172a';
            }

            textLayerDiv.appendChild(span);
          });
        })
        .catch((err: any) => {
          if (err?.name !== 'RenderingCancelledException') {
            console.error(`Page ${pageNumber} render error:`, err);
          }
        });
    });

    return () => {
      cancel = true;
      if (renderTask) {
        renderTask.cancel();
      }
    };
  }, [pdfDoc, pageNumber, scale, rotation, pageAnnotations, searchQuery]);

  return (
    <div
      data-page-number={pageNumber}
      style={{
        width: pageSize.width || 'auto',
        height: pageSize.height || 'auto',
      }}
      className="relative bg-white shadow-md dark:shadow-2xl rounded-sm transition-shadow duration-200 border border-slate-300/60 dark:border-slate-800"
    >
      <canvas ref={canvasRef} className="block select-none" />
      <div ref={textLayerRef} className="textLayer" />
      <div className="absolute bottom-2 right-2 text-[10px] text-slate-400 bg-white/80 dark:bg-slate-900/80 px-1 rounded shadow-xs select-none pointer-events-none">
        {pageNumber}
      </div>
    </div>
  );
};
