import React, { useState } from 'react';
import { X, Check, AlertTriangle, RefreshCw, Eye, Edit3 } from 'lucide-react';
import { api } from '../../services/api';

interface TextCorrectionModalProps {
  documentId: string;
  pageNumber: number;
  initialText: string;
  confidence?: number;
  isUncertain?: boolean;
  warningMessage?: string;
  onClose: () => void;
  onSaved: (newText: string) => void;
}

export const TextCorrectionModal: React.FC<TextCorrectionModalProps> = ({
  documentId,
  pageNumber,
  initialText,
  confidence = 1.0,
  isUncertain = false,
  warningMessage,
  onClose,
  onSaved,
}) => {
  const [text, setText] = useState(initialText);
  const [saving, setSaving] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [activeProvider, setActiveProvider] = useState<'mathpix' | 'vision' | 'mock'>('mathpix');

  const pageImageUrl = api.getPageImageUrl(documentId, pageNumber);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.correctPageText(documentId, pageNumber, text);
      onSaved(text);
      onClose();
    } catch (err: any) {
      alert(`Failed to save correction: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleRetryOCR = async () => {
    setRetrying(true);
    try {
      const res = await api.runPageOCR(documentId, pageNumber, activeProvider);
      setText(res.extracted_text);
    } catch (err: any) {
      alert(`OCR Retry failed: ${err.message}`);
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div role="dialog" aria-modal="true" aria-label="Review extracted text" className="spatial-dialog bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <div className="flex items-center space-x-2">
            <Edit3 className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Review & Correct Page {pageNumber} Text
            </h3>
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                confidence >= 0.85
                  ? 'bg-gold-100 text-gold-700 dark:bg-gold-950/60 dark:text-gold-400'
                  : 'bg-gold-100 text-gold-700 dark:bg-gold-950/60 dark:text-gold-400'
              }`}
            >
              {Math.round(confidence * 100)}% Confidence
            </span>
          </div>

          <button
            aria-label="Close dialog"
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Warning Banner if confidence is low */}
        {(isUncertain || confidence < 0.85 || warningMessage) && (
          <div className="bg-gold-50 dark:bg-gold-950/40 border-b border-gold-200 dark:border-gold-900/60 px-4 py-2 flex items-center space-x-2 text-xs text-gold-800 dark:text-gold-300">
            <AlertTriangle className="w-4 h-4 shrink-0 text-gold-600 dark:text-gold-400" />
            <span>
              {warningMessage || 'Low OCR confidence. Please compare the extracted text with the original page.'}
            </span>
          </div>
        )}

        {/* Split View: Left = Original Page Image, Right = Editable Extracted Text */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 p-4 overflow-y-auto">
          {/* Left: Original Page Preview */}
          <div className="flex flex-col space-y-2">
            <div className="flex items-center space-x-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
              <Eye className="w-3.5 h-3.5" />
              <span>Original Source Page</span>
            </div>
            <div className="flex-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2 overflow-auto max-h-[50vh] flex items-center justify-center">
              <img
                src={pageImageUrl}
                alt={`Page ${pageNumber} Preview`}
                className="max-w-full h-auto object-contain rounded shadow-xs"
              />
            </div>
          </div>

          {/* Right: Editable Textarea */}
          <div className="flex flex-col space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
              <span>Extracted & Recognized Text</span>
              <div className="flex items-center space-x-1">
                <select
                  value={activeProvider}
                  onChange={(e) => setActiveProvider(e.target.value as any)}
                  className="text-[11px] py-0.5 px-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded"
                >
                  <option value="mathpix">Mathpix OCR</option>
                  <option value="vision">OpenAI Vision</option>
                  <option value="mock">Local Mock</option>
                </select>
                <button
                  onClick={handleRetryOCR}
                  disabled={retrying}
                  className="p-1 rounded text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-900/30"
                  title="Retry OCR with selected provider"
                >
                  <RefreshCw className={`w-3 h-3 ${retrying ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Extracted text will appear here. You can manually edit or correct mathematical expressions and words."
              className="flex-1 w-full p-3 font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-brand-500 resize-none min-h-[45vh]"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <span className="text-[11px] text-slate-400">
            Manual edits will update study assistance and question detection grounding.
          </span>
          <div className="flex items-center space-x-2">
            <button
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-1.5 bg-action text-white rounded-lg text-xs font-medium hover:bg-action-hover disabled:opacity-40 transition-colors flex items-center space-x-1.5 shadow-sm"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Verified Text'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
