import React, { useState, useEffect } from 'react';
import {
  MessageSquare,
  Sparkles,
  FileText,
  HelpCircle,
  StickyNote,
  X,
  Send,
  BookOpen,
  ScanText,
  Edit3,
  Calculator,
  Copy,
  Check,
  Download,
  Plus,
  Trash2,
} from 'lucide-react';
import { useReaderStore } from '../../stores/useReaderStore';
import { useDocumentStore } from '../../stores/useDocumentStore';
import { api } from '../../services/api';
import { KaTeXMath } from '../common/KaTeXMath';
import { MathMarkdownRenderer } from '../common/MathMarkdownRenderer';
import { TextCorrectionModal } from '../pdf-reader/TextCorrectionModal';
import { QuestionEditModal } from '../question-solver/QuestionEditModal';
import { SolutionCard } from '../question-solver/SolutionCard';
import type { ChatMessage, PageDetailData, DetectedQuestion, Annotation } from '../../types';

export const AIAssistantSidebar: React.FC = () => {
  const {
    rightSidebarOpen,
    rightSidebarTab,
    setRightSidebarTab,
    toggleRightSidebar,
    selectedText,
    currentPage,
    setPage,
  } = useReaderStore();

  const { currentDocument } = useDocumentStore();

  // Chat tab state
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hello! I am your AI Study Assistant. You can ask me questions about this document, select equations or concepts to explain simply, or auto-detect and solve questions.',
      created_at: new Date().toISOString(),
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // Explain tab state
  const [explainStyle, setExplainStyle] = useState<'simple' | 'detailed' | 'example' | 'formula'>('simple');
  const [explanation, setExplanation] = useState<string | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [explainCopied, setExplainCopied] = useState(false);

  // Summary tab state
  const [summaryType, setSummaryType] = useState<'full_document' | 'page' | 'formula_sheet'>('full_document');
  const [summaryContent, setSummaryContent] = useState<string | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryCopied, setSummaryCopied] = useState(false);

  // Page Intelligence & OCR State
  const [pageDetail, setPageDetail] = useState<PageDetailData | null>(null);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [correctionModalOpen, setCorrectionModalOpen] = useState(false);

  // Question Detection State
  const [questions, setQuestions] = useState<DetectedQuestion[]>([]);
  const [detectingQuestions, setDetectingQuestions] = useState(false);
  const [questionFilter, setQuestionFilter] = useState<'all' | 'theory' | 'numerical' | 'derivation' | 'mcq' | 'circuit'>('all');
  const [editingQuestion, setEditingQuestion] = useState<DetectedQuestion | null>(null);
  const [solvingQuestionIds, setSolvingQuestionIds] = useState<Record<string, boolean>>({});
  const [solvingAll, setSolvingAll] = useState(false);

  // Annotations & Notes State
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [newNoteText, setNewNoteText] = useState('');
  const [newNoteColor, setNewNoteColor] = useState('#fef08a');
  const [addingNote, setAddingNote] = useState(false);

  // Fetch questions when document changes or questions tab is active
  useEffect(() => {
    if (!currentDocument) {
      setQuestions([]);
      setAnnotations([]);
      return;
    }
    api.getQuestions(currentDocument.id).then(setQuestions).catch(() => {});
    api.getAnnotations(currentDocument.id).then(setAnnotations).catch(() => {});
  }, [currentDocument?.id, rightSidebarTab]);

  // Fetch page details whenever current document or current page changes
  useEffect(() => {
    if (!currentDocument) {
      setPageDetail(null);
      return;
    }

    let isMounted = true;
    api
      .getPageDetail(currentDocument.id, currentPage)
      .then((data) => {
        if (isMounted) setPageDetail(data);
      })
      .catch((err) => {
        console.warn('Page detail fetch failed', err);
      });

    return () => {
      isMounted = false;
    };
  }, [currentDocument?.id, currentPage]);

  if (!rightSidebarOpen) return null;

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: chatInput.trim(),
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    setChatLoading(true);

    try {
      if (currentDocument) {
        const history = messages
          .filter((m) => m.id !== 'welcome')
          .map((m) => ({ role: m.role, content: m.content }));

        const res = await api.sendChatMessage(currentDocument.id, userMsg.content, history);
        const assistantMsg: ChatMessage = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: res.answer,
          citations: res.citations,
          created_at: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } else {
        const assistantMsg: ChatMessage = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: 'Please upload or select a document first so I can ground answers in its text.',
          created_at: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
      }
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `Sorry, an error occurred while searching the document: ${err.message}`,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleGenerateExplanation = async () => {
    if (!selectedText) return;
    setExplaining(true);
    try {
      const res = await api.explainText(selectedText, pageDetail?.extracted_text, explainStyle);
      setExplanation(res.explanation);
    } catch (err: any) {
      alert(`Explanation error: ${err.message}`);
    } finally {
      setExplaining(false);
    }
  };

  const handleCopyExplanation = () => {
    if (!explanation) return;
    navigator.clipboard.writeText(explanation);
    setExplainCopied(true);
    setTimeout(() => setExplainCopied(false), 2000);
  };

  const handleGenerateSummary = async (typeToUse?: 'full_document' | 'page' | 'formula_sheet') => {
    if (!currentDocument) return;
    const targetType = typeToUse || summaryType;
    setSummaryType(targetType);
    setSummaryLoading(true);
    try {
      const res = await api.generateSummary(currentDocument.id, targetType, currentPage);
      setSummaryContent(res.content);
    } catch (err: any) {
      alert(`Summary error: ${err.message}`);
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleCopySummary = () => {
    if (!summaryContent) return;
    navigator.clipboard.writeText(summaryContent);
    setSummaryCopied(true);
    setTimeout(() => setSummaryCopied(false), 2000);
  };

  const handleDownloadSummaryMarkdown = () => {
    if (!summaryContent) return;
    const blob = new Blob([summaryContent], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${currentDocument?.title || 'document'}_${summaryType}_summary.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const [docOcrRunning, setDocOcrRunning] = useState(false);

  const handleTriggerDocOCR = async () => {
    if (!currentDocument) return;
    setDocOcrRunning(true);
    try {
      await api.runDocumentOCR(currentDocument.id);
      const updated = await api.getPageDetail(currentDocument.id, currentPage);
      setPageDetail(updated);
      alert('Handwritten notes transcribed! AI is now ready to answer your questions.');
    } catch (err: any) {
      alert(`OCR Error: ${err.message}`);
    } finally {
      setDocOcrRunning(false);
    }
  };

  const handleTriggerPageOCR = async () => {
    if (!currentDocument) return;
    setOcrRunning(true);
    try {
      const res = await api.runPageOCR(currentDocument.id, currentPage);
      // Reload page details
      const updated = await api.getPageDetail(currentDocument.id, currentPage);
      setPageDetail(updated);
      alert(`OCR completed successfully! Recognized with provider: ${res.provider}`);
    } catch (err: any) {
      alert(`OCR Error: ${err.message}`);
    } finally {
      setOcrRunning(false);
    }
  };

  const handleDetectQuestions = async () => {
    if (!currentDocument) return;
    setDetectingQuestions(true);
    try {
      const detected = await api.detectQuestions(currentDocument.id);
      setQuestions(detected);
    } catch (err: any) {
      alert(`Question detection error: ${err.message}`);
    } finally {
      setDetectingQuestions(false);
    }
  };

  const handleDeleteQuestion = async (qId: string) => {
    if (!confirm('Remove this detected question?')) return;
    try {
      await api.deleteQuestion(qId);
      setQuestions((prev) => prev.filter((q) => q.id !== qId));
    } catch (err: any) {
      alert(`Delete error: ${err.message}`);
    }
  };

  const handleSolveQuestion = async (qId: string, style: string) => {
    setSolvingQuestionIds((prev) => ({ ...prev, [qId]: true }));
    try {
      const updatedQ = await api.solveQuestion(qId, style);
      setQuestions((prev) => prev.map((q) => (q.id === qId ? updatedQ : q)));
    } catch (err: any) {
      alert(`Solver error: ${err.message}`);
    } finally {
      setSolvingQuestionIds((prev) => ({ ...prev, [qId]: false }));
    }
  };

  const handleSolveAllQuestions = async () => {
    if (!currentDocument || questions.length === 0) return;
    setSolvingAll(true);
    try {
      const solvedQuestions = await api.solveAllQuestions(currentDocument.id, 'exam_oriented');
      setQuestions(solvedQuestions);
    } catch (err: any) {
      alert(`Batch solver error: ${err.message}`);
    } finally {
      setSolvingAll(false);
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentDocument || !newNoteText.trim()) return;
    try {
      const created = await api.createAnnotation(currentDocument.id, {
        page_number: currentPage,
        annotation_type: 'note',
        color: newNoteColor,
        annotation_content: newNoteText.trim(),
        selected_text: selectedText || undefined,
      });
      setAnnotations((prev) => [...prev, created]);
      setNewNoteText('');
      setAddingNote(false);
    } catch (err: any) {
      alert(`Note creation error: ${err.message}`);
    }
  };

  const handleDeleteAnnotation = async (annId: string) => {
    try {
      await api.deleteAnnotation(annId);
      setAnnotations((prev) => prev.filter((a) => a.id !== annId));
    } catch (err: any) {
      alert(`Delete error: ${err.message}`);
    }
  };

  const filteredQuestions = questions.filter((q) => {
    if (questionFilter === 'all') return true;
    return q.question_type.toLowerCase() === questionFilter.toLowerCase();
  });

  return (
    <>
      <aside className="w-[420px] bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col h-[calc(100vh-3rem)] z-10 select-none transition-colors">
        {/* Top Header & Tabs */}
        <div className="border-b border-slate-200 dark:border-slate-800 px-2.5 py-2 bg-slate-50 dark:bg-slate-900 flex items-center justify-between">
          <div className="flex items-center space-x-0.5">
            <TabButton
              active={rightSidebarTab === 'chat'}
              onClick={() => setRightSidebarTab('chat')}
              icon={<MessageSquare className="w-3 h-3" />}
              label="Chat"
            />
            <TabButton
              active={rightSidebarTab === 'explain'}
              onClick={() => setRightSidebarTab('explain')}
              icon={<Sparkles className="w-3 h-3" />}
              label="Explain"
            />
            <TabButton
              active={rightSidebarTab === 'summary'}
              onClick={() => setRightSidebarTab('summary')}
              icon={<FileText className="w-3 h-3" />}
              label="Summary"
            />
            <TabButton
              active={rightSidebarTab === 'questions'}
              onClick={() => setRightSidebarTab('questions')}
              icon={<HelpCircle className="w-3 h-3" />}
              label="Questions"
            />
            <TabButton
              active={rightSidebarTab === 'notes'}
              onClick={() => setRightSidebarTab('notes')}
              icon={<StickyNote className="w-3 h-3" />}
              label="Notes"
            />
          </div>

          <button
            onClick={toggleRightSidebar}
            className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0 ml-1"
            title="Close AI Assistant"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Page Intelligence Bar */}
        {currentDocument && pageDetail && (
          <div className="px-3 py-1.5 bg-slate-100/70 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px]">
            <div className="flex items-center space-x-1.5">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Page {currentPage}:</span>
              <span
                className={`font-semibold capitalize px-1.5 py-0.2 rounded text-[10px] ${
                  pageDetail.classification === 'digital'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                    : pageDetail.classification === 'scanned'
                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
                    : 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-400'
                }`}
              >
                {pageDetail.classification}
              </span>
            </div>

            <div className="flex items-center space-x-1">
              <button
                onClick={handleTriggerDocOCR}
                disabled={docOcrRunning || ocrRunning}
                className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-900/40 text-purple-600 dark:text-purple-300 hover:bg-purple-100 text-[10px] font-medium transition-colors disabled:opacity-40"
                title="Transcribe all pages in this document with AI Vision OCR"
              >
                <ScanText className={`w-3 h-3 ${docOcrRunning ? 'animate-spin' : ''}`} />
                <span>{docOcrRunning ? 'Transcribing...' : 'OCR All'}</span>
              </button>

              <button
                onClick={handleTriggerPageOCR}
                disabled={ocrRunning || docOcrRunning}
                className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 hover:bg-blue-100 text-[10px] font-medium transition-colors disabled:opacity-40"
                title="Run OCR on active page"
              >
                <ScanText className={`w-3 h-3 ${ocrRunning ? 'animate-spin' : ''}`} />
                <span>{ocrRunning ? 'Scanning...' : 'OCR Page'}</span>
              </button>

              <button
                onClick={() => setCorrectionModalOpen(true)}
                className="p-0.5 rounded text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                title="Review / Edit Extracted Text"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-3 text-slate-800 dark:text-slate-200">
          {/* TAB: CHAT */}
          {rightSidebarTab === 'chat' && (
            <div className="flex flex-col h-full justify-between">
              {currentDocument && (!pageDetail?.extracted_text || pageDetail.extracted_text.length < 30) && (
                <div className="mb-3 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-[11px] leading-relaxed flex flex-col space-y-1.5">
                  <div className="font-semibold flex items-center space-x-1">
                    <span>📝 Handwritten / Scanned Notes Detected</span>
                  </div>
                  <p className="text-[10.5px] text-amber-700 dark:text-amber-400">
                    This document has no selectable digital text. Click below to transcribe handwritten notes with AI Vision so AI can answer questions!
                  </p>
                  <button
                    onClick={handleTriggerDocOCR}
                    disabled={docOcrRunning}
                    className="self-start px-2 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-medium text-[10px] transition-colors flex items-center space-x-1 disabled:opacity-50"
                  >
                    <ScanText className={`w-3 h-3 ${docOcrRunning ? 'animate-spin' : ''}`} />
                    <span>{docOcrRunning ? 'Transcribing Document with AI...' : 'Transcribe Handwritten Notes with AI'}</span>
                  </button>
                </div>
              )}
              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700/60 shadow-xs'
                      }`}
                    >
                      {msg.role === 'user' ? (
                        <p className="whitespace-pre-line select-text">{msg.content}</p>
                      ) : (
                        <MathMarkdownRenderer content={msg.content} />
                      )}

                      {/* Citations Pill */}
                      {msg.citations && msg.citations.length > 0 && (
                        <div className="mt-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-700/80 flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Sources:</span>
                          {msg.citations.map((cite, idx) => (
                            <button
                              key={idx}
                              onClick={() => setPage(cite.page_number)}
                              title={cite.snippet || `Jump to Page ${cite.page_number}`}
                              className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 hover:border-blue-300 dark:hover:bg-blue-900/60 transition-all cursor-pointer shadow-2xs"
                            >
                              <BookOpen className="w-2.5 h-2.5 text-blue-600 dark:text-blue-400" />
                              <span>Page {cite.page_number}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {chatLoading && (
                  <div className="flex items-center space-x-2 text-slate-400 text-xs py-1">
                    <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                    <span>AI is thinking...</span>
                  </div>
                )}
              </div>

              {/* Chat Input */}
              <form onSubmit={handleSendMessage} className="mt-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="relative flex items-center">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Ask a question about this PDF..."
                    className="w-full text-xs py-2 pl-3 pr-9 bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={!chatInput.trim() || chatLoading}
                    className="absolute right-1.5 p-1 text-blue-600 disabled:opacity-40 hover:bg-blue-50 dark:hover:bg-blue-900/40 rounded transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB: EXPLAIN */}
          {rightSidebarTab === 'explain' && (
            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                  Selected Text
                </label>
                {selectedText ? (
                  <div className="p-2.5 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/40 text-xs text-slate-700 dark:text-slate-300 italic select-text">
                    "{selectedText}"
                  </div>
                ) : (
                  <div className="p-3 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-dashed border-slate-300 dark:border-slate-700">
                    Highlight or select text in the PDF reader to explain it instantly.
                  </div>
                )}
              </div>

              {/* Extracted Equations on Current Page */}
              {pageDetail && pageDetail.equations && pageDetail.equations.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center space-x-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <Calculator className="w-3.5 h-3.5 text-blue-500" />
                    <span>Recognized Equations ({pageDetail.equations.length})</span>
                  </div>
                  <div className="space-y-1.5">
                    {pageDetail.equations.map((eq, i) => (
                      <div
                        key={i}
                        className="p-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md text-xs"
                      >
                        <KaTeXMath math={eq.latex} block />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                  Explanation Style
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'simple', label: 'Simple (Intuitive)' },
                    { id: 'detailed', label: 'Detailed (Academic)' },
                    { id: 'example', label: 'Practical Examples' },
                    { id: 'formula', label: 'Formula Breakdown' },
                  ].map((style) => (
                    <button
                      key={style.id}
                      onClick={() => setExplainStyle(style.id as any)}
                      className={`py-1.5 px-2 text-xs font-medium rounded-md border text-center transition-all ${
                        explainStyle === style.id
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {style.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={handleGenerateExplanation}
                disabled={!selectedText || explaining}
                className="w-full py-2 px-3 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 disabled:opacity-40 transition-colors flex items-center justify-center space-x-1.5 shadow-xs"
              >
                <Sparkles className={`w-3.5 h-3.5 ${explaining ? 'animate-spin' : ''}`} />
                <span>{explaining ? 'Generating Explanation...' : 'Explain Selected Concept'}</span>
              </button>

              {explanation && (
                <div className="p-3.5 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-xs leading-relaxed space-y-3 select-text shadow-xs">
                  <MathMarkdownRenderer content={explanation} />
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-700 flex justify-end">
                    <button
                      onClick={handleCopyExplanation}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                    >
                      {explainCopied ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-500" />
                          <span className="text-emerald-500">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB: SUMMARY */}
          {rightSidebarTab === 'summary' && (
            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                  Summary Scope
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'full_document', label: 'Document' },
                    { id: 'page', label: `Page ${currentPage}` },
                    { id: 'formula_sheet', label: 'Formula Sheet' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      onClick={() => setSummaryType(item.id as any)}
                      className={`py-1.5 px-1 text-xs font-medium rounded-md border text-center transition-all ${
                        summaryType === item.id
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={() => handleGenerateSummary()}
                disabled={summaryLoading || !currentDocument}
                className="w-full py-2 px-3 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 disabled:opacity-40 transition-colors flex items-center justify-center space-x-1.5 shadow-xs"
              >
                <Sparkles className={`w-3.5 h-3.5 ${summaryLoading ? 'animate-spin' : ''}`} />
                <span>
                  {summaryLoading
                    ? 'Synthesizing Summary...'
                    : summaryType === 'formula_sheet'
                    ? 'Generate Formula Sheet'
                    : summaryType === 'page'
                    ? `Summarize Page ${currentPage}`
                    : 'Summarize Full Document'}
                </span>
              </button>

              {summaryContent ? (
                <div className="p-3.5 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-xs leading-relaxed space-y-3 select-text shadow-xs">
                  <MathMarkdownRenderer content={summaryContent} />
                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-700/80 flex items-center justify-between">
                    <span className="text-[10px] text-slate-400 capitalize">{summaryType.replace('_', ' ')}</span>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={handleCopySummary}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                      >
                        {summaryCopied ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-500" />
                            <span className="text-emerald-500">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      <button
                        onClick={handleDownloadSummaryMarkdown}
                        className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline transition-colors"
                        title="Download Markdown summary file"
                      >
                        <Download className="w-3 h-3" />
                        <span>Export .md</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-xs leading-relaxed space-y-2">
                  <div className="flex items-center space-x-1.5 text-blue-600 dark:text-blue-400 font-medium">
                    <BookOpen className="w-4 h-4" />
                    <span>Executive Overview</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    Document "{currentDocument?.title || 'Active Document'}" contains {currentDocument?.page_count || 1} pages. Click the button above to generate a multi-tier summary or formula cheat sheet.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB: QUESTIONS */}
          {rightSidebarTab === 'questions' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-1.5">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Questions ({questions.length})
                  </span>
                </div>
                <div className="flex items-center space-x-1">
                  <button
                    onClick={handleDetectQuestions}
                    disabled={detectingQuestions || !currentDocument}
                    className="inline-flex items-center space-x-1 px-2 py-1 rounded bg-blue-600 text-white hover:bg-blue-700 text-xs font-medium transition-colors disabled:opacity-40 shadow-xs"
                    title="Automatically scan and detect all questions in this PDF"
                  >
                    <Sparkles className={`w-3 h-3 ${detectingQuestions ? 'animate-spin' : ''}`} />
                    <span>{detectingQuestions ? 'Detecting...' : 'Detect'}</span>
                  </button>
                  {questions.length > 0 && (
                    <button
                      onClick={handleSolveAllQuestions}
                      disabled={solvingAll}
                      className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline px-1 disabled:opacity-50"
                      title="Solve all detected questions with exam-oriented marking scheme"
                    >
                      {solvingAll ? 'Solving All...' : 'Solve All'}
                    </button>
                  )}
                </div>
              </div>

              {/* Question Type Filter Pills */}
              {questions.length > 0 && (
                <div className="flex items-center space-x-1 overflow-x-auto pb-1 no-scrollbar text-[10px]">
                  {(['all', 'theory', 'numerical', 'derivation', 'mcq', 'circuit'] as const).map((filter) => (
                    <button
                      key={filter}
                      onClick={() => setQuestionFilter(filter)}
                      className={`px-2 py-0.5 rounded-full capitalize whitespace-nowrap transition-colors ${
                        questionFilter === filter
                          ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900 font-medium'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                      }`}
                    >
                      {filter}
                    </button>
                  ))}
                </div>
              )}

              {/* Question Cards List */}
              {filteredQuestions.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
                  <p>
                    {questions.length === 0
                      ? 'No questions detected yet. Click "Detect" to extract questions, derivations, and numericals from this document.'
                      : 'No questions match the selected filter.'}
                  </p>
                  {questions.length === 0 && (
                    <button
                      onClick={handleDetectQuestions}
                      disabled={detectingQuestions || !currentDocument}
                      className="px-3 py-1.5 bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 rounded text-xs font-medium hover:bg-blue-100"
                    >
                      Run Question Detector
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredQuestions.map((q) => (
                    <SolutionCard
                      key={q.id}
                      question={q}
                      onSolve={handleSolveQuestion}
                      onEdit={(question) => setEditingQuestion(question)}
                      onDelete={handleDeleteQuestion}
                      isSolving={!!solvingQuestionIds[q.id] || solvingAll}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB: NOTES */}
          {rightSidebarTab === 'notes' && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                  Study Notes & Highlights ({annotations.length})
                </span>
                {currentDocument && (
                  <button
                    onClick={() => setAddingNote(!addingNote)}
                    className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 hover:bg-blue-100 transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Note</span>
                  </button>
                )}
              </div>

              {/* Add Note Form */}
              {addingNote && (
                <form onSubmit={handleCreateNote} className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2.5 shadow-xs">
                  {selectedText && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 italic bg-slate-50 dark:bg-slate-900 p-2 rounded border border-slate-200 dark:border-slate-700 truncate">
                      "{selectedText}"
                    </div>
                  )}

                  <textarea
                    value={newNoteText}
                    onChange={(e) => setNewNoteText(e.target.value)}
                    placeholder={`Write your note for Page ${currentPage}...`}
                    rows={3}
                    className="w-full text-xs p-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    autoFocus
                  />

                  {/* Color Selector */}
                  <div className="flex items-center justify-between pt-1">
                    <div className="flex items-center space-x-1.5">
                      {[
                        { color: '#fef08a', name: 'Yellow' },
                        { color: '#bbf7d0', name: 'Green' },
                        { color: '#bfdbfe', name: 'Blue' },
                        { color: '#fbcfe8', name: 'Pink' },
                      ].map((c) => (
                        <button
                          key={c.color}
                          type="button"
                          onClick={() => setNewNoteColor(c.color)}
                          style={{ backgroundColor: c.color }}
                          className={`w-4 h-4 rounded-full border transition-transform ${
                            newNoteColor === c.color ? 'scale-125 border-slate-800 ring-2 ring-blue-500' : 'border-slate-300'
                          }`}
                          title={c.name}
                        />
                      ))}
                    </div>

                    <div className="flex items-center space-x-1.5">
                      <button
                        type="button"
                        onClick={() => setAddingNote(false)}
                        className="px-2 py-1 text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={!newNoteText.trim()}
                        className="px-3 py-1 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-40 shadow-xs"
                      >
                        Save Note
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Annotations List */}
              {annotations.length === 0 ? (
                <div className="text-center py-8 text-slate-400 dark:text-slate-500 text-xs bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-4">
                  No notes or highlights yet. Use the selection menu in the PDF reader or click "Add Note" to create study notes.
                </div>
              ) : (
                <div className="space-y-2">
                  {annotations.map((ann) => (
                    <div
                      key={ann.id}
                      className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 shadow-xs space-y-2 transition-all hover:border-slate-300 dark:hover:border-slate-600"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => setPage(ann.page_number)}
                            className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 hover:underline"
                          >
                            <BookOpen className="w-2.5 h-2.5" />
                            <span>Page {ann.page_number}</span>
                          </button>
                          <span
                            style={{ backgroundColor: ann.color }}
                            className="text-[9px] uppercase font-bold px-1.5 py-0.2 rounded text-slate-800"
                          >
                            {ann.annotation_type}
                          </span>
                        </div>

                        <button
                          onClick={() => handleDeleteAnnotation(ann.id)}
                          className="p-1 text-slate-400 hover:text-red-500 rounded transition-colors"
                          title="Delete note"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>

                      {ann.selected_text && (
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 italic pl-2 border-l-2 border-slate-300 dark:border-slate-600">
                          "{ann.selected_text}"
                        </div>
                      )}

                      {ann.annotation_content && (
                        <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed font-normal select-text">
                          {ann.annotation_content}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Text Correction Modal */}
      {correctionModalOpen && currentDocument && (
        <TextCorrectionModal
          documentId={currentDocument.id}
          pageNumber={currentPage}
          initialText={pageDetail?.extracted_text || ''}
          confidence={pageDetail?.ocr_confidence || 1.0}
          isUncertain={Boolean(pageDetail && (pageDetail.ocr_confidence || 1.0) < 0.85)}
          onClose={() => setCorrectionModalOpen(false)}
          onSaved={(newText) => {
            if (pageDetail) {
              setPageDetail({ ...pageDetail, extracted_text: newText, ocr_confidence: 1.0 });
            }
          }}
        />
      )}

      {/* Question Edit Modal */}
      {editingQuestion && (
        <QuestionEditModal
          question={editingQuestion}
          onClose={() => setEditingQuestion(null)}
          onSaved={(updated) => {
            setQuestions((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
            setEditingQuestion(null);
          }}
        />
      )}
    </>
  );
};

interface TabButtonProps {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}

const TabButton: React.FC<TabButtonProps> = ({ active, onClick, icon, label }) => {
  return (
    <button
      onClick={onClick}
      className={`flex items-center space-x-1 px-1.5 py-1 rounded-md text-[11px] font-medium transition-colors shrink-0 ${
        active
          ? 'bg-blue-600 text-white shadow-xs'
          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
};
