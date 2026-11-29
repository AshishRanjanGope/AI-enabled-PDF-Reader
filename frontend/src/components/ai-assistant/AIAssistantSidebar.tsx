import React, { useState, useEffect } from 'react';
import {
  MessageSquare,
  Sparkles,
  FileText,
  HelpCircle,
  StickyNote,
  X,
  Send,
  ExternalLink,
  BookOpen,
  ScanText,
  Edit3,
  Calculator,
  Trash2,
} from 'lucide-react';
import { useReaderStore } from '../../stores/useReaderStore';
import { useDocumentStore } from '../../stores/useDocumentStore';
import { api } from '../../services/api';
import { KaTeXMath } from '../common/KaTeXMath';
import { TextCorrectionModal } from '../pdf-reader/TextCorrectionModal';
import { QuestionEditModal } from '../question-solver/QuestionEditModal';
import type { ChatMessage, PageDetailData, DetectedQuestion } from '../../types';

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
  const [explainStyle, setExplainStyle] = useState<'simple' | 'detailed' | 'example'>('simple');
  const [explanation, setExplanation] = useState<string | null>(null);
  const [explaining, setExplaining] = useState(false);

  // Page Intelligence & OCR State
  const [pageDetail, setPageDetail] = useState<PageDetailData | null>(null);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [correctionModalOpen, setCorrectionModalOpen] = useState(false);

  // Question Detection State
  const [questions, setQuestions] = useState<DetectedQuestion[]>([]);
  const [detectingQuestions, setDetectingQuestions] = useState(false);
  const [questionFilter, setQuestionFilter] = useState<'all' | 'theory' | 'numerical' | 'derivation' | 'mcq' | 'circuit'>('all');
  const [editingQuestion, setEditingQuestion] = useState<DetectedQuestion | null>(null);

  // Fetch questions when document changes or questions tab is active
  useEffect(() => {
    if (!currentDocument) {
      setQuestions([]);
      return;
    }
    api.getQuestions(currentDocument.id).then(setQuestions).catch(() => {});
  }, [currentDocument?.id]);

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

    setTimeout(() => {
      const assistantMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `Based on page ${currentPage} of "${currentDocument?.title || 'the document'}":\n\nThis section discusses foundational principles relevant to your query: "${userMsg.content}". In subsequent sections, detailed step-by-step methodologies and mathematical derivations are systematically developed.`,
        citations: [
          {
            document_title: currentDocument?.title,
            page_number: currentPage,
            snippet: 'Source reference from active page context',
            relevance: 0.95,
          },
        ],
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      setChatLoading(false);
    }, 800);
  };

  const handleGenerateExplanation = () => {
    if (!selectedText) return;
    setExplaining(true);
    setTimeout(() => {
      setExplanation(
        `### Explanation (${explainStyle.toUpperCase()} MODE)\n\n**Concept / Selected Snippet:**\n> "${selectedText}"\n\n**Intuitive Breakdown:**\n1. **Core Meaning:** This represents a fundamental concept where key properties remain invariant.\n2. **Practical Analogy:** Imagine a self-balancing system adjusting in real-time to preserve stability.\n3. **Key Takeaway:** Always evaluate units and boundary conditions when working with this relationship.`
      );
      setExplaining(false);
    }, 700);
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

  const filteredQuestions = questions.filter((q) => {
    if (questionFilter === 'all') return true;
    return q.question_type.toLowerCase() === questionFilter.toLowerCase();
  });

  return (
    <>
      <aside className="w-84 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col h-[calc(100vh-3rem)] z-10 select-none transition-colors">
        {/* Top Header & Tabs */}
        <div className="border-b border-slate-200 dark:border-slate-800 px-3 py-2 bg-slate-50 dark:bg-slate-900 flex items-center justify-between">
          <div className="flex items-center space-x-1 overflow-x-auto no-scrollbar">
            <TabButton
              active={rightSidebarTab === 'chat'}
              onClick={() => setRightSidebarTab('chat')}
              icon={<MessageSquare className="w-3.5 h-3.5" />}
              label="Chat"
            />
            <TabButton
              active={rightSidebarTab === 'explain'}
              onClick={() => setRightSidebarTab('explain')}
              icon={<Sparkles className="w-3.5 h-3.5" />}
              label="Explain"
            />
            <TabButton
              active={rightSidebarTab === 'summary'}
              onClick={() => setRightSidebarTab('summary')}
              icon={<FileText className="w-3.5 h-3.5" />}
              label="Summary"
            />
            <TabButton
              active={rightSidebarTab === 'questions'}
              onClick={() => setRightSidebarTab('questions')}
              icon={<HelpCircle className="w-3.5 h-3.5" />}
              label="Questions"
            />
            <TabButton
              active={rightSidebarTab === 'notes'}
              onClick={() => setRightSidebarTab('notes')}
              icon={<StickyNote className="w-3.5 h-3.5" />}
              label="Notes"
            />
          </div>

          <button
            onClick={toggleRightSidebar}
            className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0"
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
                onClick={handleTriggerPageOCR}
                disabled={ocrRunning}
                className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 hover:bg-blue-100 text-[10px] font-medium transition-colors disabled:opacity-40"
                title="Run OCR on active page"
              >
                <ScanText className={`w-3 h-3 ${ocrRunning ? 'animate-spin' : ''}`} />
                <span>{ocrRunning ? 'Scanning...' : 'OCR'}</span>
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
              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[90%] rounded-lg px-3 py-2 text-xs leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700/60'
                      }`}
                    >
                      <p className="whitespace-pre-line select-text">{msg.content}</p>

                      {/* Citations Pill */}
                      {msg.citations && msg.citations.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap gap-1">
                          {msg.citations.map((cite, idx) => (
                            <button
                              key={idx}
                              onClick={() => setPage(cite.page_number)}
                              className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-200 transition-colors"
                            >
                              <ExternalLink className="w-2.5 h-2.5" />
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
                <div className="grid grid-cols-3 gap-1.5">
                  {(['simple', 'detailed', 'example'] as const).map((style) => (
                    <button
                      key={style}
                      onClick={() => setExplainStyle(style)}
                      className={`py-1 text-xs font-medium rounded-md capitalize border transition-all ${
                        explainStyle === style
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {style}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={handleGenerateExplanation}
                disabled={!selectedText || explaining}
                className="w-full py-2 px-3 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 disabled:opacity-40 transition-colors flex items-center justify-center space-x-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{explaining ? 'Analyzing Concept...' : 'Explain Selected Concept'}</span>
              </button>

              {explanation && (
                <div className="p-3 rounded-lg bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-xs leading-relaxed space-y-2 select-text shadow-xs">
                  <div className="whitespace-pre-line">{explanation}</div>
                </div>
              )}
            </div>
          )}

          {/* TAB: SUMMARY */}
          {rightSidebarTab === 'summary' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Summary Options
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-left hover:border-blue-400 transition-colors">
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200">Current Page</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">Page {currentPage} breakdown</p>
                </button>
                <button className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-left hover:border-blue-400 transition-colors">
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200">Entire Document</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">Hierarchical overview</p>
                </button>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs leading-relaxed space-y-2">
                <div className="flex items-center space-x-1.5 text-blue-600 dark:text-blue-400 font-medium">
                  <BookOpen className="w-4 h-4" />
                  <span>Executive Overview</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Document "{currentDocument?.title || 'Active Document'}" contains {currentDocument?.page_count || 1} pages. It has been classified as a {currentDocument?.document_type || 'digital'} document.
                </p>
              </div>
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
                      onClick={() => alert('Batch question solver will process all detected questions.')}
                      className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline px-1"
                    >
                      Solve All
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
                <div className="space-y-2.5">
                  {filteredQuestions.map((q) => {
                    const typeColor =
                      q.question_type === 'numerical'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400 border-amber-200'
                        : q.question_type === 'derivation'
                        ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-400 border-purple-200'
                        : q.question_type === 'mcq'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400 border-emerald-200'
                        : q.question_type === 'circuit'
                        ? 'bg-pink-100 text-pink-800 dark:bg-pink-950/60 dark:text-pink-400 border-pink-200'
                        : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-400 border-blue-200';

                    return (
                      <div
                        key={q.id}
                        className="p-3 bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 rounded-lg shadow-2xs hover:border-slate-300 dark:hover:border-slate-600 transition-all space-y-2"
                      >
                        {/* Header: Number, Type Badge, Page Jump */}
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-1.5">
                            <span className="font-bold text-xs text-slate-800 dark:text-slate-100">
                              Q{q.question_number}
                            </span>
                            <span
                              className={`text-[9px] font-semibold uppercase px-1.5 py-0.2 rounded border ${typeColor}`}
                            >
                              {q.question_type}
                            </span>
                          </div>

                          <button
                            onClick={() => setPage(q.page_number)}
                            className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors"
                            title="Scroll PDF to this question"
                          >
                            <ExternalLink className="w-2.5 h-2.5" />
                            <span>P. {q.page_number}</span>
                          </button>
                        </div>

                        {/* Statement */}
                        <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed select-text font-normal">
                          {q.question_text}
                        </p>

                        {/* Bottom Actions */}
                        <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-700/50 text-xs">
                          <div className="flex items-center space-x-1">
                            <button
                              onClick={() => setEditingQuestion(q)}
                              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
                              title="Edit question text or type"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => handleDeleteQuestion(q.id)}
                              className="p-1 text-slate-400 hover:text-red-500 rounded"
                              title="Delete question"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>

                          <button
                            onClick={() =>
                              alert(`Solve Question Q${q.question_number}: Solver will be activated in Phase 4.`)
                            }
                            className="px-2.5 py-1 bg-blue-600 text-white rounded text-[11px] font-medium hover:bg-blue-700 transition-colors shadow-2xs"
                          >
                            Solve
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB: NOTES */}
          {rightSidebarTab === 'notes' && (
            <div className="space-y-3">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                Study Notes & Highlights
              </span>
              <div className="text-center py-8 text-slate-400 text-xs">
                Use the text selection menu or highlight tool to attach study notes to this document.
              </div>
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
      className={`flex items-center space-x-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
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
