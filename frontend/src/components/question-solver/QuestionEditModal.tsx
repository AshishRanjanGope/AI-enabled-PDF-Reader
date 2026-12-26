import React, { useState } from 'react';
import { X, Check, HelpCircle } from 'lucide-react';
import { api } from '../../services/api';
import type { DetectedQuestion } from '../../types';

interface QuestionEditModalProps {
  question: DetectedQuestion;
  onClose: () => void;
  onSaved: (updated: DetectedQuestion) => void;
}

export const QuestionEditModal: React.FC<QuestionEditModalProps> = ({
  question,
  onClose,
  onSaved,
}) => {
  const [qNumber, setQNumber] = useState(question.question_number);
  const [qType, setQType] = useState(question.question_type);
  const [qText, setQText] = useState(question.question_text);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await api.updateQuestion(question.id, {
        question_number: qNumber,
        question_type: qType as any,
        question_text: qText,
      });
      onSaved(updated);
      onClose();
    } catch (err: any) {
      alert(`Failed to update question: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div role="dialog" aria-modal="true" aria-label="Edit detected question" className="spatial-dialog bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-lg w-full flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <div className="flex items-center space-x-2">
            <HelpCircle className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Edit Detected Question
            </h3>
          </div>
          <button
            aria-label="Close dialog"
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-4 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Question Number
              </label>
              <input
                type="text"
                value={qNumber}
                onChange={(e) => setQNumber(e.target.value)}
                className="w-full text-xs p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Question Type
              </label>
              <select
                value={qType}
                onChange={(e) => setQType(e.target.value as any)}
                className="w-full text-xs p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-brand-500"
              >
                <option value="theory">Theory</option>
                <option value="numerical">Numerical Problem</option>
                <option value="derivation">Mathematical Derivation</option>
                <option value="mcq">Multiple Choice (MCQ)</option>
                <option value="circuit">Circuit / Diagram</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
              Question Statement
            </label>
            <textarea
              rows={5}
              value={qText}
              onChange={(e) => setQText(e.target.value)}
              className="w-full text-xs p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-brand-500 resize-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end space-x-2 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <button
            aria-label="Close dialog"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-md transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !qText.trim()}
            className="px-4 py-1.5 bg-action text-white rounded-md text-xs font-medium hover:bg-action-hover disabled:opacity-40 transition-colors flex items-center space-x-1.5"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Question'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
