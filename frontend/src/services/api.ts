import type { DocumentItem, Annotation, Bookmark } from '../types';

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

      if (onProgress && xhr.upload) {
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            const pct = Math.round((e.loaded / e.total) * 100);
            onProgress(pct);
          }
        };
      }

      xhr.onload = () => {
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
    return res.json();
  },

  async deleteAnnotation(annotationId: string): Promise<void> {
    const res = await fetch(`${API_BASE}/annotations/${annotationId}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) throw new Error('Failed to delete annotation');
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
};
