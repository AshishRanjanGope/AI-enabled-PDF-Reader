import { create } from 'zustand';
import type { DocumentItem } from '../types';
import { api } from '../services/api';

interface DocumentState {
  documents: DocumentItem[];
  currentDocument: DocumentItem | null;
  loading: boolean;
  uploading: boolean;
  uploadProgress: number;
  error: string | null;

  fetchDocuments: () => Promise<void>;
  selectDocument: (doc: DocumentItem | null) => Promise<void>;
  uploadFile: (file: File) => Promise<DocumentItem>;
  deleteDocument: (id: string) => Promise<void>;
}

export const useDocumentStore = create<DocumentState>((set, get) => ({
  documents: [],
  currentDocument: null,
  loading: false,
  uploading: false,
  uploadProgress: 0,
  error: null,

  fetchDocuments: async () => {
    set({ loading: true, error: null });
    try {
      const docs = await api.listDocuments();
      set({ documents: docs, loading: false });
      if (!get().currentDocument && docs.length > 0) {
        await get().selectDocument(docs[0]);
      }
    } catch (err: any) {
      set({ error: err.message || 'Failed to list documents', loading: false });
    }
  },

  selectDocument: async (doc: DocumentItem | null) => {
    if (!doc) {
      set({ currentDocument: null });
      return;
    }
    try {
      // Fetch full details with pages
      const detailed = await api.getDocument(doc.id);
      set({ currentDocument: detailed });
    } catch {
      set({ currentDocument: doc });
    }
  },

  uploadFile: async (file: File) => {
    set({ uploading: true, uploadProgress: 0, error: null });
    try {
      const created = await api.uploadDocument(file, (pct) => {
        set({ uploadProgress: pct });
      });
      set((state) => ({
        documents: [created, ...state.documents],
        currentDocument: created,
        uploading: false,
        uploadProgress: 100,
      }));
      return created;
    } catch (err: any) {
      set({ error: err.message || 'Upload failed', uploading: false });
      throw err;
    }
  },

  deleteDocument: async (id: string) => {
    try {
      await api.deleteDocument(id);
      set((state) => {
        const remaining = state.documents.filter((d) => d.id !== id);
        return {
          documents: remaining,
          currentDocument: state.currentDocument?.id === id ? (remaining[0] || null) : state.currentDocument,
        };
      });
    } catch (err: any) {
      set({ error: err.message || 'Failed to delete' });
    }
  },
}));
