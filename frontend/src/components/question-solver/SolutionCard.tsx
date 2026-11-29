import React, { useState } from 'react';
import { 
  Sparkles, 
  ShieldCheck, 
  Copy, 
  Check, 
  BookOpen, 
  Edit3, 
  Trash2, 
  ChevronDown, 
  ChevronUp, 
  Loader2
} from 'lucide-react';
import type { DetectedQuestion, Solution } from '../../types';
import { MathMarkdownRenderer } from '../common/MathMarkdownRenderer';
import { useReaderStore } from '../../stores/useReaderStore';

interface SolutionCardProps {
  question: DetectedQuestion;
  onSolve: (questionId: string, style: string) => Promise<void>;
  onEdit: (question: DetectedQuestion) => void;
  onDelete: (questionId: string) => void;
  isSolving?: boolean;
}

const STYLES = [
  { id: 'exam_oriented', label: 'Exam Format' },
  { id: 'detailed', label: 'Detailed' },
  { id: 'simple', label: 'Simple' },
  { id: 'step_by_step', label: 'Step-by-Step' },
];

export const SolutionCard: React.FC<SolutionCardProps> = ({
  question,
  onSolve,
  onEdit,
  onDelete,
  isSolving = false,
}) => {
  const { setPage } = useReaderStore();
  const [selectedStyle, setSelectedStyle] = useState<string>('exam_oriented');
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);
  const [showSymPyDetails, setShowSymPyDetails] = useState<boolean>(false);

  // Find solution matching current style or latest solution
  const currentSolution: Solution | undefined = 
    question.solutions?.find(s => s.explanation_style === selectedStyle) ||
    question.solutions?.[question.solutions.length - 1];

  const handleCopy = () => {
    if (!currentSolution) return;
    navigator.clipboard.writeText(currentSolution.answer_content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleJumpToPage = () => {
    setPage(question.page_number);
  };

  const typeColors: Record<string, string> = {
    theory: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
    numerical: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    derivation: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
    mcq: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    circuit: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
    diagram: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300',
  };

  const sympy = currentSolution?.sympy_verification;

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 shadow-xs overflow-hidden transition-all duration-200 hover:border-slate-300 dark:hover:border-slate-700">
      {/* Header */}
      <div className="p-3.5 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800/80 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-xs px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200">
            Q {question.question_number}
          </span>
          <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full capitalize ${typeColors[question.question_type] || typeColors.theory}`}>
            {question.question_type}
          </span>
          <button
            onClick={handleJumpToPage}
            className="flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
            title="Jump to question location in PDF"
          >
            <BookOpen className="w-3 h-3" />
            <span>p. {question.page_number}</span>
          </button>
        </div>

        <div className="flex items-center gap-1 text-slate-400">
          <button
            onClick={() => onEdit(question)}
            className="p-1 hover:text-slate-700 dark:hover:text-slate-200 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            title="Edit question text or type"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onDelete(question.id)}
            className="p-1 hover:text-red-600 dark:hover:text-red-400 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            title="Delete question"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1 hover:text-slate-700 dark:hover:text-slate-200 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Question Text */}
      <div className="p-3.5">
        <p className="text-xs font-medium text-slate-800 dark:text-slate-200 leading-relaxed">
          {question.question_text}
        </p>

        {/* Style Selection & Solve Action */}
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          {/* Style pills */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {STYLES.map(style => (
              <button
                key={style.id}
                onClick={() => setSelectedStyle(style.id)}
                className={`text-[10px] px-2 py-1 rounded-md font-medium transition-colors ${
                  selectedStyle === style.id
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {style.label}
              </button>
            ))}
          </div>

          {/* Solve Button */}
          <button
            onClick={() => onSolve(question.id, selectedStyle)}
            disabled={isSolving}
            className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg bg-linear-to-r from-blue-600 to-indigo-600 text-white hover:opacity-90 disabled:opacity-50 transition-opacity shadow-xs"
          >
            {isSolving ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>Solving...</span>
              </>
            ) : currentSolution ? (
              <>
                <Sparkles className="w-3 h-3" />
                <span>Re-solve</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3 h-3" />
                <span>Solve</span>
              </>
            )}
          </button>
        </div>

        {/* Solution Body */}
        {isExpanded && currentSolution && (
          <div className="mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            {/* SymPy Verification Badge */}
            {sympy && sympy.verified && (
              <div className="mb-2.5">
                <button
                  onClick={() => setShowSymPyDetails(!showSymPyDetails)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>SymPy Math Verified</span>
                  <ChevronDown className={`w-3 h-3 transition-transform ${showSymPyDetails ? 'rotate-180' : ''}`} />
                </button>

                {showSymPyDetails && (
                  <div className="mt-1.5 p-2.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40 text-[11px] text-emerald-800 dark:text-emerald-200 space-y-1">
                    <p className="font-semibold">{sympy.method || 'Symbolic calculation'}</p>
                    {sympy.operation && <p className="font-mono text-[10px] opacity-80">{sympy.operation}</p>}
                    {sympy.computed_value !== undefined && (
                      <p>Result: <span className="font-bold">{sympy.computed_value}</span></p>
                    )}
                    {sympy.solutions && (
                      <p>Solutions: <span className="font-bold">{sympy.solutions.join(', ')}</span></p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Markdown & KaTeX content */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-800/80">
              <MathMarkdownRenderer content={currentSolution.answer_content} />
            </div>

            {/* Footer action tools */}
            <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="text-[10px] capitalize">Style: {currentSolution.explanation_style.replace('_', ' ')}</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-500" />
                      <span className="text-emerald-500 text-[11px]">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span className="text-[11px]">Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
