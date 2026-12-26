import { privateFetch as fetch, accountId } from './session';
import { notifyAnnotationsChanged } from '../utils/pdfAnnotations';
import type { Conversation, Citation, DocumentItem, Annotation, Bookmark, OCRResultData, PageDetailData, DetectedQuestion } from '../types';

const API_BASE = '/api';

export const api = {
  // Documents
  async listDocuments(): Promise<DocumentItem[]> {
    const res = await fetch(`${API_BASE}/documents`);
    if (!res.ok) throw new Error('Failed to fetch documents');
    return res.json();
  },

  async getDocument(id: string): Promise<DocumentItem> {
    const res = await fetch(`${API_BASE}/documents/${id}`);
    if (!res.ok) throw new Error('Failed to load document');
    return res.json();
  },

  async uploadDocument(file: File, onProgress?: (percent: number) => void): Promise<DocumentItem> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const formData = new FormData();
      formData.append('file', file);

      xhr.open('POST', `${API_BASE}/documents/upload`);

      xhr.setRequestHeader('X-Reader-Account', accountId());
      if (onProgress && xhr.upload) {
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            const pct = Math.round((e.loaded / e.total) * 100);
            onProgress(pct);
          }
        };
      }

      xhr.onload = () => {
        if (xhr.status === 401) window.location.reload();
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch {
            reject(new Error('Invalid JSON response'));
          }
        } else {
          try {
            const err = JSON.parse(xhr.responseText);
            reject(new Error(err.detail || 'Upload failed'));
          } catch {
            reject(new Error(`Upload failed with status ${xhr.status}`));
          }
        }
      };

      xhr.onerror = () => reject(new Error('Network error during upload'));
      xhr.send(formData);
    });
  },

  async deleteDocument(id: string): Promise<void> {
    const res = await fetch(`${API_BASE}/documents/${id}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) throw new Error('Failed to delete document');
  },

  getDocumentFileUrl(id: string): string {
    return `${API_BASE}/documents/${id}/file`;
  },

  getPageImageUrl(id: string, pageNumber: number): string {
    return `${API_BASE}/documents/${id}/pages/${pageNumber}/image`;
  },

  // Annotations
  async getAnnotations(documentId: string): Promise<Annotation[]> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/annotations`);
    if (!res.ok) return [];
    return res.json();
  },

  async createAnnotation(documentId: string, data: Partial<Annotation>): Promise<Annotation> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/annotations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Failed to save annotation');
    const annotation = await res.json();
    notifyAnnotationsChanged(documentId);
    return annotation;
  },

  async deleteAnnotation(annotationId: string): Promise<void> {
    const res = await fetch(`${API_BASE}/annotations/${annotationId}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) throw new Error('Failed to delete annotation');
    notifyAnnotationsChanged('');
  },

  // Bookmarks
  async getBookmarks(documentId: string): Promise<Bookmark[]> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/bookmarks`);
    if (!res.ok) return [];
    return res.json();
  },

  async createBookmark(documentId: string, pageNumber: number, title: string): Promise<Bookmark> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/bookmarks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ page_number: pageNumber, title }),
    });
    if (!res.ok) throw new Error('Failed to create bookmark');
    return res.json();
  },

  async deleteBookmark(bookmarkId: string): Promise<void> {
    const res = await fetch(`${API_BASE}/bookmarks/${bookmarkId}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) throw new Error('Failed to delete bookmark');
  },

  // Document Processing & OCR
  async getPageDetail(documentId: string, pageNumber: number): Promise<PageDetailData> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/pages/${pageNumber}`);
    if (!res.ok) throw new Error('Failed to fetch page detail');
    return res.json();
  },

  async runPageOCR(documentId: string, pageNumber: number, provider?: string): Promise<OCRResultData> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/ocr/${pageNumber}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: provider || null }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'OCR failed');
    }
    return res.json();
  },

  async runDocumentOCR(documentId: string, provider?: string): Promise<any> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/ocr-all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: provider || null }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Full Document OCR failed');
    }
    return res.json();
  },

  async correctPageText(documentId: string, pageNumber: number, correctedText: string): Promise<PageDetailData> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/pages/${pageNumber}/correct`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ corrected_text: correctedText }),
    });
    if (!res.ok) throw new Error('Failed to save corrected text');
    return res.json();
  },

  async getProcessingStatus(documentId: string): Promise<any> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/processing-status`);
    if (!res.ok) throw new Error('Failed to fetch processing status');
    return res.json();
  },

  // Question Detection
  async detectQuestions(documentId: string): Promise<DetectedQuestion[]> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/detect-questions`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error('Failed to detect questions');
    return res.json();
  },

  async getQuestions(documentId: string): Promise<DetectedQuestion[]> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/questions`);
    if (!res.ok) return [];
    return res.json();
  },

  async updateQuestion(questionId: string, data: Partial<DetectedQuestion>): Promise<DetectedQuestion> {
    const res = await fetch(`${API_BASE}/questions/${questionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Failed to update question');
    return res.json();
  },

  async deleteQuestion(questionId: string): Promise<void> {
    const res = await fetch(`${API_BASE}/questions/${questionId}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) throw new Error('Failed to delete question');
  },

  // Question Solver
  async solveQuestion(questionId: string, explanationStyle: string = 'exam_oriented'): Promise<DetectedQuestion> {
    const res = await fetch(`${API_BASE}/questions/${questionId}/solve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ explanation_style: explanationStyle }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to solve question');
    }
    return res.json();
  },

  async solveAllQuestions(documentId: string, explanationStyle: string = 'exam_oriented'): Promise<DetectedQuestion[]> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/solve-all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ explanation_style: explanationStyle }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to solve questions');
    }
    return res.json();
  },

  // RAG Chat
  async getConversations(documentId: string): Promise<Conversation[]> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/conversations`);
    if (!res.ok) throw new Error('Failed to load chat history');
    return res.json();
  },

  async clearConversation(documentId: string, id: string): Promise<void> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/conversations/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Failed to clear chat');
  },

  async sendChatMessage(
    documentId: string,
    message: string,
    conversationId?: string
  ): Promise<{ conversation_id: string; answer: string; citations: Citation[]; grounded: boolean }> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        conversation_id: conversationId,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Chat request failed');
    }
    return res.json();
  },

  async indexDocument(documentId: string): Promise<{ chunks_indexed: number; message: string }> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/index`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error('Failed to index document');
    return res.json();
  },

  async getIndexStatus(documentId: string): Promise<{ is_indexed: boolean; chunk_count: number }> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/index-status`);
    if (!res.ok) return { is_indexed: false, chunk_count: 0 };
    return res.json();
  },

  // AI Explainer & Summarizer
  async explainText(
    selectedText: string,
    context?: string,
    style: string = 'simple'
  ): Promise<{ explanation: string; style: string; concepts: string[]; formulas: string[] }> {
    const res = await fetch(`${API_BASE}/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        selected_text: selectedText,
        context,
        style,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Explanation failed');
    }
    return res.json();
  },

  async generateSummary(
    documentId: string,
    summaryType: string = 'full_document',
    pageNumber?: number
  ): Promise<{
    id: string;
    document_id: string;
    summary_type: string;
    page_number?: number;
    title?: string;
    content: string;
    key_points?: string[];
    formulas?: string[];
    created_at: string;
  }> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/summary`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary_type: summaryType,
        page_number: pageNumber,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Summary generation failed');
    }
    return res.json();
  },

  async getSummaries(documentId: string): Promise<any[]> {
    const res = await fetch(`${API_BASE}/documents/${documentId}/summaries`);
    if (!res.ok) return [];
    return res.json();
  },
};
