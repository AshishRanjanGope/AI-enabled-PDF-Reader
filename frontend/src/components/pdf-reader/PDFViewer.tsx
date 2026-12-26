import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { pdfjsLib } from '../../utils/pdfWorker';
import { useReaderStore } from '../../stores/useReaderStore';
import { useDocumentStore } from '../../stores/useDocumentStore';
import { SessionContext } from '../../services/session';
import { api } from '../../services/api';
import { Sparkles, FileText, Copy, Check, MessageSquare, Highlighter, StickyNote, Pencil, Eraser, MousePointer2 } from 'lucide-react';
import { ANNOTATIONS_CHANGED, isGeometry, toPagePoint, toViewPoint } from '../../utils/pdfAnnotations';
import type { AnnotationGeometry, Point, ReaderTool } from '../../utils/pdfAnnotations';
import type { Annotation } from '../../types';

interface SelectionMenuPos {
  x: number;
  y: number;
  width: number;
  text: string;
  pages: { page: number; text: string; geometry: AnnotationGeometry }[];
}

export const PDFViewer: React.FC<{ reading: boolean }> = ({ reading }) => {
  const {
    scale,
    setScale,
    rotation,
    currentPage,
    searchQuery,
    searchOpen,
    setTotalPages,
    setPage,
    setSelectedText,
    setRightSidebarTab,
  } = useReaderStore();

  const { currentDocument } = useDocumentStore();
  const { demoEndsAt } = React.useContext(SessionContext);

  const containerRef = useRef<HTMLDivElement>(null);
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectionMenu, setSelectionMenu] = useState<SelectionMenuPos | null>(null);
  const [copied, setCopied] = useState(false);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [highlightToast, setHighlightToast] = useState(false);
  const [selectedTool, setTool] = useState<ReaderTool>('select');
  const tool = reading ? 'select' : selectedTool;
  const [penColor, setPenColor] = useState('#330072');
  const [penWidth, setPenWidth] = useState(3);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [annotationError, setAnnotationError] = useState<string | null>(null);
  const annotationsByPage = useMemo(() => {
    const result = new Map<number, Annotation[]>();
    for (const annotation of annotations) {
      const items = result.get(annotation.page_number) || [];
      items.push(annotation);
      result.set(annotation.page_number, items);
    }
    return result;
  }, [annotations]);

  // Keep page overlays and the Notes panel synchronized after every annotation mutation.
  useEffect(() => {
    let active = true;
    let revision = 0;
    setAnnotations([]);
    setSelectionMenu(null);
    setAnnotationError(null);
    const refresh = () => {
      if (!currentDocument) return;
      const request = ++revision;
      api.getAnnotations(currentDocument.id)
        .then(items => { if (active && request === revision) setAnnotations(items); })
        .catch(err => { if (active) setAnnotationError(err.message); });
    };
    refresh();
    window.addEventListener(ANNOTATIONS_CHANGED, refresh);
    return () => { active = false; window.removeEventListener(ANNOTATIONS_CHANGED, refresh); };
  }, [currentDocument]);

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
        const delta = e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
        setScale(useReaderStore.getState().scale * Math.exp(-delta * 0.003));
      }
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, [currentDocument?.id, loadingPdf, errorMsg, setScale]);

  // Touch screen pinch-to-zoom
  const touchDistRef = useRef<number | null>(null);
  const initialScaleRef = useRef<number>(scale);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const d = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      touchDistRef.current = d || null;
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
      setScale(initialScaleRef.current * factor);
    }
  };

  const handleTouchEnd = () => {
    touchDistRef.current = null;
  };

  // Snapshot selection geometry before a toolbar click can collapse the browser range.
  const handleMouseUp = useCallback(() => {
    if (tool !== 'select') return;
    const selection = window.getSelection();
    const container = containerRef.current;
    if (!container || !selection || selection.isCollapsed || !selection.rangeCount) {
      setSelectionMenu(null);
      return;
    }
    const range = selection.getRangeAt(0);
    if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) return;
    const pages: SelectionMenuPos['pages'] = [];
    container.querySelectorAll<HTMLElement>('[data-page-number]').forEach(page => {
      const layer = page.querySelector('.textLayer');
      if (!layer || !range.intersectsNode(layer)) return;
      const pageRect = page.getBoundingClientRect();
      const paths: Point[][] = [];
      let text = '';
      layer.querySelectorAll('span').forEach(span => {
        if (!span.firstChild || span.firstChild.nodeType !== Node.TEXT_NODE || !range.intersectsNode(span)) return;
        const part = document.createRange();
        part.selectNodeContents(span);
        if (span.contains(range.startContainer)) part.setStart(range.startContainer, range.startOffset);
        if (span.contains(range.endContainer)) part.setEnd(range.endContainer, range.endOffset);
        const value = part.toString();
        if (!value) return;
        text += value + ' ';
        for (const rect of Array.from(part.getClientRects())) {
          if (rect.width < 1 || rect.height < 1) continue;
          const x0 = Math.max(0, Math.min(1, (rect.left - pageRect.left) / pageRect.width));
          const y0 = Math.max(0, Math.min(1, (rect.top - pageRect.top) / pageRect.height));
          const x1 = Math.max(0, Math.min(1, (rect.right - pageRect.left) / pageRect.width));
          const y1 = Math.max(0, Math.min(1, (rect.bottom - pageRect.top) / pageRect.height));
          paths.push(([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Point[]).map(p => toPagePoint(p, rotation)));
        }
      });
      if (paths.length) pages.push({ page: Number(page.dataset.pageNumber), text: text.trim(), geometry: { version: 1, kind: 'rects', paths } });
    });
    if (!pages.length) { setSelectionMenu(null); return; }
    const rect = range.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const width = Math.min(440, container.clientWidth - 24);
    const x = Math.max(containerRect.left + 12, Math.min(rect.left, containerRect.right - width - 12));
    const y = Math.max(containerRect.top + 8, Math.min(rect.bottom + 8, containerRect.bottom - 100));
    const text = pages.map(page => page.text).join('\n');
    setSelectionMenu({ x, y, width, text, pages });
    setSelectedText(text, { x: rect.left, y: rect.top });
  }, [setSelectedText, tool, rotation]);

  useEffect(() => {
    const update = () => {
      const selection = window.getSelection();
      if (selection && !selection.isCollapsed) handleMouseUp();
    };
    document.addEventListener('selectionchange', update);
    return () => document.removeEventListener('selectionchange', update);
  }, [handleMouseUp]);

  // Jump to page when currentPage changes from toolbar / thumbnail
  useEffect(() => {
    if (!containerRef.current) return;
    const pageEl = containerRef.current.querySelector(`[data-page-number="${currentPage}"]`);
    if (pageEl) {
      pageEl.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    }
  }, [currentPage]);

  // Keep temporary document IDs out of persistent browser storage.
  useEffect(() => {
    if (!currentDocument || demoEndsAt) return;
    try {
      localStorage.setItem(
        `smartpdf_reading_pos_${currentDocument.id}`,
        JSON.stringify({ page: currentPage, scale, rotation })
      );
    } catch {}
  }, [currentDocument?.id, currentPage, scale, rotation, demoEndsAt]);

  // Copy selected text
  const handleCopy = () => {
    if (selectionMenu?.text) {
      navigator.clipboard.writeText(selectionMenu.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const saveAnnotation = async (page: number, geometry: AnnotationGeometry, color: string, text?: string) => {
    if (!currentDocument) return;
    await api.createAnnotation(currentDocument.id, {
      page_number: page,
      annotation_type: geometry.kind === 'ink' && tool !== 'highlight' ? 'ink' : 'highlight',
      color,
      selected_text: text,
      bounding_box: geometry,
    });
  };

  const handleHighlight = async () => {
    if (!selectionMenu || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setAnnotationError(null);
    try {
      for (const page of selectionMenu.pages) {
        await saveAnnotation(page.page, page.geometry, '#F3B33E', page.text);
      }
      setSelectionMenu(null);
      window.getSelection()?.removeAllRanges();
      setHighlightToast(true);
      setTimeout(() => setHighlightToast(false), 2000);
    } catch (err) {
      setAnnotationError(err instanceof Error ? err.message : 'Could not save highlight. Please try again.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleDraw = async (page: number, geometry: AnnotationGeometry) => {
    setAnnotationError(null);
    try { await saveAnnotation(page, geometry, tool === 'highlight' ? '#F3B33E' : penColor); }
    catch (err) { setAnnotationError(err instanceof Error ? err.message : 'Could not save drawing. Please try again.'); }
  };
  const handleErase = async (id: string) => {
    setAnnotationError(null);
    try { await api.deleteAnnotation(id); }
    catch (err) { setAnnotationError(err instanceof Error ? err.message : 'Could not erase annotation. Please try again.'); }
  };

  // Ask AI about selection
  const handleAction = (tab: 'chat' | 'explain' | 'summary' | 'notes') => {
    if (selectionMenu?.text) {
      setPage(selectionMenu.pages[0].page);
      setSelectedText(selectionMenu.text);
      setRightSidebarTab(tab);
      setSelectionMenu(null);
    }
  };

  if (!currentDocument) {
    return (
      <div className="reader-welcome flex-1 flex flex-col items-center justify-center text-center">
        <span className="eyebrow">ROOM TO THINK</span>
        <div className="document-sculpture" aria-hidden="true"><div className="sculpture-orbit" /><div className="sculpture-sheet sheet-back" /><div className="sculpture-sheet sheet-front"><FileText size={30} strokeWidth={1.3} /><i /><i /><i /><span><Sparkles size={16} /> A new perspective</span></div><span className="sculpture-spark"><Sparkles size={22} /></span></div>
        <h1>Your next discovery<br /><span>starts here.</span></h1>
        <h2 className="empty-status">
          No PDF Open
        </h2>
        <p className="welcome-description">
          Select a document from the left library or upload a new PDF to start reading and analyzing with AI.
        </p>
      </div>
    );
  }

  if (loadingPdf) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 bg-slate-100 dark:bg-slate-950">
        <div className="w-10 h-10 border-3 border-brand-500 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
          Loading {currentDocument.title}...
        </p>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 bg-slate-100 dark:bg-slate-950 text-warm-500">
        <p className="text-sm font-medium">{errorMsg}</p>
      </div>
    );
  }

  return (
    <>
      <div className="annotation-tools" role="toolbar" aria-label="PDF annotation tools">
        {([
          ['select', MousePointer2, 'Select text'],
          ['highlight', Highlighter, 'Highlighter'],
          ['pen', Pencil, 'Pen'],
          ['eraser', Eraser, 'Eraser'],
        ] as const).map(([id, Icon, label]) => (
          <button key={id} type="button" aria-pressed={tool === id} title={label}
            onClick={() => { setTool(id); setSelectionMenu(null); window.getSelection()?.removeAllRanges(); }}>
            <Icon size={15} /><span>{label}</span>
          </button>
        ))}
        {tool === 'pen' && <>
          <label className="pen-color">Ink <input type="color" aria-label="Pen color" value={penColor} onChange={e => setPenColor(e.target.value)} /></label>
          <label>Width <select aria-label="Pen width" value={penWidth} onChange={e => setPenWidth(Number(e.target.value))}>
            <option value={2}>Fine</option><option value={3}>Medium</option><option value={6}>Bold</option>
          </select></label>
        </>}
      </div>
      {annotationError && <div className="annotation-error" role="alert">{annotationError}</div>}
    <div
      ref={containerRef}
      onMouseUp={handleMouseUp}
      onScroll={() => setSelectionMenu(null)}
      onTouchCancel={handleTouchEnd}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => { handleTouchEnd(); handleMouseUp(); }}
      className="pdf-canvas relative flex-1 h-[calc(100vh-3rem)] overflow-y-auto bg-slate-200/80 dark:bg-slate-950/90 flex flex-col items-center py-6 px-4 select-text"
    >
      {/* Toast Notification */}
      {highlightToast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 text-white px-3.5 py-1.5 rounded-full text-xs font-medium shadow-xl flex items-center space-x-2 border border-slate-700/80 backdrop-blur animate-in fade-in slide-in-from-top-2 duration-150">
          <Check className="w-3.5 h-3.5 text-gold-400" />
          <span>Text Highlighted</span>
        </div>
      )}

      {/* Floating Selection Toolbar */}
      {!reading && selectionMenu && (
        <div
          style={{
            left: selectionMenu.x,
            top: selectionMenu.y,
            width: selectionMenu.width,
          }}
          onPointerDown={(e) => { e.stopPropagation(); if (e.pointerType === 'mouse') e.preventDefault(); }}
          onMouseUp={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          className="selection-toolbar fixed z-30 flex items-center bg-slate-900/95 dark:bg-slate-800 text-white rounded-lg shadow-xl px-1.5 py-1 space-x-1 backdrop-blur border border-slate-700/60 animate-in fade-in zoom-in-95 duration-150"
        >
          <button
            onClick={() => handleAction('explain')}
            className="flex items-center space-x-1 px-2 py-1 rounded hover:bg-slate-700/80 text-xs font-medium text-brand-400"
            title="Explain in simple terms"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Explain</span>
          </button>

          <button
            onClick={() => handleAction('chat')}
            className="flex items-center space-x-1 px-2 py-1 rounded hover:bg-slate-700/80 text-xs font-medium text-brand-400"
            title="Ask AI about this"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Ask AI</span>
          </button>

          <button
            onClick={() => handleAction('summary')}
            className="flex items-center space-x-1 px-2 py-1 rounded hover:bg-slate-700/80 text-xs font-medium text-gold-400"
            title="Summarize concept"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Summarize</span>
          </button>

          <button
            onClick={handleHighlight}
            disabled={saving}
            className="flex items-center space-x-1 px-2 py-1 rounded hover:bg-slate-700/80 text-xs font-medium text-gold-300"
            title="Highlight selection"
          >
            <Highlighter className="w-3.5 h-3.5" />
            <span>Highlight</span>
          </button>

          <button
            onClick={() => handleAction('notes')}
            className="flex items-center space-x-1 px-2 py-1 rounded hover:bg-slate-700/80 text-xs font-medium text-brand-400"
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
            {copied ? <Check className="w-3.5 h-3.5 text-gold-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      )}

      {/* Pages Container */}
      {pdfDoc && (
        <div className="flex flex-col items-center space-y-6">
          {Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1).map((pNum) => (
            <PDFPageRenderer
              key={`${currentDocument.id}-${pNum}`}
              pdfDoc={pdfDoc}
              pageNumber={pNum}
              scale={scale}
              rotation={rotation}
              searchQuery={searchOpen ? searchQuery : ''}
              pageAnnotations={annotationsByPage.get(pNum) || EMPTY_ANNOTATIONS}
              tool={tool}
              penColor={penColor}
              penWidth={penWidth}
              onDraw={handleDraw}
              onErase={handleErase}
            />
          ))}
        </div>
      )}
    </div>
    </>
  );
};

const EMPTY_ANNOTATIONS: Annotation[] = [];

interface PageProps {
  pdfDoc: any;
  pageNumber: number;
  scale: number;
  rotation: number;
  searchQuery: string;
  pageAnnotations: Annotation[];
  tool: ReaderTool;
  penColor: string;
  penWidth: number;
  onDraw: (page: number, geometry: AnnotationGeometry) => Promise<void>;
  onErase: (id: string) => Promise<void>;
}

const PDFPageRenderer: React.FC<PageProps> = ({
  pdfDoc, pageNumber, scale, rotation, searchQuery, pageAnnotations,
  tool, penColor, penWidth, onDraw, onErase,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [pageSize, setPageSize] = useState({ width: 0, height: 0 });
  const [textRevision, setTextRevision] = useState(0);
  const [legacyBoxes, setLegacyBoxes] = useState<{ id: string; x: number; y: number; width: number; height: number }[]>([]);
  const [renderError, setRenderError] = useState(false);
  const [draft, setDraft] = useState<Point[]>([]);
  const stroke = useRef<{ pointerId: number; points: Point[] } | null>(null);
  const sweep = useRef<{ pointerId: number; x: number; y: number; hits: Set<string> } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask: ReturnType<Awaited<ReturnType<typeof pdfDoc.getPage>>['render']> | null = null;
    let textLayer: InstanceType<typeof pdfjsLib.TextLayer> | null = null;
    setRenderError(false);
    const render = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled || !canvasRef.current || !textLayerRef.current) return;
        const viewport = page.getViewport({ scale, rotation });
        const renderViewport = page.getViewport({ scale: scale * 1.5, rotation });
        setPageSize({ width: viewport.width, height: viewport.height });
        const canvas = canvasRef.current;
        canvas.width = Math.ceil(renderViewport.width);
        canvas.height = Math.ceil(renderViewport.height);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        renderTask = page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: renderViewport });
        await renderTask!.promise;
        const content = await page.getTextContent();
        if (cancelled || !textLayerRef.current) return;
        const container = textLayerRef.current;
        container.replaceChildren();
        container.style.setProperty('--total-scale-factor', String(viewport.scale * viewport.userUnit));
        textLayer = new pdfjsLib.TextLayer({ textContentSource: content, container, viewport });
        await textLayer.render();
        if (!cancelled) setTextRevision(value => value + 1);
      } catch (err: any) {
        if (!cancelled && err?.name !== 'RenderingCancelledException' && err?.name !== 'AbortException') {
          console.error(`Page ${pageNumber} render error:`, err);
          setRenderError(true);
        }
      }
    };
    void render();
    return () => { cancelled = true; renderTask?.cancel(); textLayer?.cancel(); };
  }, [pdfDoc, pageNumber, scale, rotation]);

  // Legacy text-only highlights remain visible. New marks use exact page coordinates.
  useEffect(() => {
    const boxes: typeof legacyBoxes = [];
    const pageRect = canvasRef.current?.getBoundingClientRect();
    textLayerRef.current?.querySelectorAll<HTMLSpanElement>('span').forEach(span => {
      const text = span.textContent?.toLowerCase().trim() || '';
      const legacy = pageAnnotations.find(ann => !isGeometry(ann.bounding_box)
        && ann.annotation_type === 'highlight' && ann.selected_text && text
        && (ann.selected_text.toLowerCase().includes(text) || text.includes(ann.selected_text.toLowerCase())));
      span.style.backgroundColor = legacy ? `${legacy.color}66` : '';
      if (legacy && pageRect) {
        const rect = span.getBoundingClientRect();
        boxes.push({ id: legacy.id, x: rect.left - pageRect.left, y: rect.top - pageRect.top, width: rect.width, height: rect.height });
      }
      if (searchQuery && text.includes(searchQuery.toLowerCase())) span.style.backgroundColor = '#F3B33E80';
    });
    setLegacyBoxes(boxes);
  }, [pageAnnotations, searchQuery, textRevision]);

  const cancelStroke = () => {
    stroke.current = null;
    sweep.current = null;
    setDraft([]);
  };
  useEffect(cancelStroke, [tool, scale, rotation]);

  const pointAt = (e: React.PointerEvent<SVGSVGElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    return toPagePoint([
      Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    ], rotation);
  };
  const visiblePoints = (points: Point[]) => points.map(point => {
    const [x, y] = toViewPoint(point, rotation);
    return `${x * pageSize.width},${y * pageSize.height}`;
  }).join(' ');
  const eraseTo = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = sweep.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    // Capture keeps dragging over blank space. Test the whole segment between
    // events so fast sweeps can cross thin or overlapping SVG marks.
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
    for (let i = 0; i <= steps; i++) {
      const elements = document.elementsFromPoint(drag.x + dx * i / steps, drag.y + dy * i / steps);
      for (const element of elements) {
        const id = element.closest('[data-erase-id]')?.getAttribute('data-erase-id');
        if (id && !drag.hits.has(id)) {
          drag.hits.add(id);
          void onErase(id);
        }
      }
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
  };
  const startStroke = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!e.isPrimary) {
      if (e.pointerType === 'touch') cancelStroke();
      return;
    }
    if (e.button !== 0 || stroke.current || sweep.current) return;
    e.preventDefault();
    e.stopPropagation();
    if (tool === 'eraser') {
      sweep.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, hits: new Set() };
      e.currentTarget.setPointerCapture(e.pointerId);
      if (e.pointerType !== 'touch') eraseTo(e);
      return;
    }
    const point = pointAt(e);
    stroke.current = { pointerId: e.pointerId, points: [point] };
    setDraft([point]);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveStroke = (e: React.PointerEvent<SVGSVGElement>) => {
    if (sweep.current) return eraseTo(e);
    if (stroke.current?.pointerId !== e.pointerId) return;
    const point = pointAt(e);
    stroke.current.points.push(point);
    setDraft([...stroke.current.points]);
  };
  const finishStroke = (e: React.PointerEvent<SVGSVGElement>) => {
    if (sweep.current?.pointerId === e.pointerId) {
      eraseTo(e);
      sweep.current = null;
      return;
    }
    if (stroke.current?.pointerId !== e.pointerId) return;
    const points = [...stroke.current.points, pointAt(e)];
    stroke.current = null;
    setDraft([]);
    e.currentTarget.releasePointerCapture(e.pointerId);
    const baseWidth = (rotation % 180 ? pageSize.height : pageSize.width) / scale;
    void onDraw(pageNumber, { version: 1, kind: 'ink', paths: [points], width: (tool === 'highlight' ? 18 : penWidth) / baseWidth });
  };
  const pageWidth = rotation % 180 ? pageSize.height : pageSize.width;
  const drawing = tool === 'pen' || tool === 'highlight';

  return (
    <div data-page-number={pageNumber}
      style={{ width: pageSize.width || 'auto', height: pageSize.height || 'auto' }}
      className="pdf-page relative bg-white shadow-md dark:shadow-2xl rounded-sm transition-shadow duration-200">
      <canvas ref={canvasRef} className="block select-none" />
      <div ref={textLayerRef} className="textLayer" />
      {renderError && <div role="alert" className="absolute inset-0 p-4 text-warm-700 bg-white">Could not render page {pageNumber}. Please reopen the document.</div>}
      <svg className={`annotation-layer ${tool === 'select' ? '' : 'annotation-layer-active'}`}
        width={pageSize.width} height={pageSize.height}
        aria-label={`Annotations on page ${pageNumber}`}
        style={{ cursor: tool === 'eraser' ? 'crosshair' : drawing ? 'crosshair' : undefined }}
        onPointerDown={startStroke} onPointerMove={moveStroke} onPointerUp={finishStroke}
        onPointerCancel={cancelStroke} onLostPointerCapture={cancelStroke}>
        {pageAnnotations.filter(ann => isGeometry(ann.bounding_box)).map(ann => {
          const geometry = ann.bounding_box as AnnotationGeometry;
          return <g key={ann.id} className={tool === 'eraser' ? 'erasable-annotation' : undefined}
            data-erase-id={ann.id}>
            {geometry.paths.map((points, index) => geometry.kind === 'rects'
              ? <polygon key={index} points={visiblePoints(points)} fill={ann.color} opacity={0.35} />
              : <polyline key={index} points={visiblePoints(points)} fill="none" stroke={ann.color}
                  strokeWidth={(geometry.width || .004) * pageWidth} strokeLinecap="round" strokeLinejoin="round"
                  opacity={ann.annotation_type === 'highlight' ? .35 : 1} />)}
          </g>;
        })}
        {tool === 'eraser' && legacyBoxes.map((box, index) => (
          <rect key={`legacy-${index}`} x={box.x} y={box.y} width={box.width} height={box.height}
            fill="transparent" className="erasable-annotation"
            data-erase-id={box.id} />
        ))}
        {draft.length > 0 && <polyline points={visiblePoints(draft)} fill="none"
          stroke={tool === 'highlight' ? '#F3B33E' : penColor} strokeWidth={(tool === 'highlight' ? 18 : penWidth) * scale}
          strokeLinecap="round" strokeLinejoin="round" opacity={tool === 'highlight' ? .35 : 1} />}
      </svg>
      <div className="absolute bottom-2 right-2 text-[10px] text-slate-400 bg-white/80 px-1 rounded shadow-xs select-none pointer-events-none">{pageNumber}</div>
    </div>
  );
};
