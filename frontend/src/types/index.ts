export type DocumentType = 'digital' | 'scanned' | 'handwritten' | 'mixed';

export interface DocumentPage {
  id: string;
  page_number: number;
  extracted_text?: string;
  original_page_image_path?: string;
  extraction_method: string;
  ocr_confidence?: number;
  classification: string;
  processing_status: string;
}

export interface DocumentItem {
  id: string;
  user_id?: string;
  title: string;
  file_name: string;
  file_size: number;
  storage_path: string;
  page_count: number;
  processing_status: string;
  ocr_status: string;
  document_type: DocumentType;
  created_at: string;
  updated_at: string;
  pages?: DocumentPage[];
}

export interface Annotation {
  id: string;
  document_id: string;
  user_id?: string;
  page_number: number;
  annotation_type: 'highlight' | 'underline' | 'note' | 'ink';
  color: string;
  selected_text?: string;
  bounding_box?: any;
  annotation_content?: string;
  created_at: string;
  updated_at: string;
}

export interface Bookmark {
  id: string;
  document_id: string;
  page_number: number;
  title: string;
  created_at: string;
}

export interface Solution {
  id: string;
  question_id: string;
  explanation_style: string;
  answer_content: string;
  sympy_verification?: any;
  status: string;
  created_at: string;
}

export interface DetectedQuestion {
  id: string;
  document_id: string;
  question_number: string;
  parent_question_id?: string;
  question_text: string;
  question_type: 'theory' | 'numerical' | 'derivation' | 'mcq' | 'circuit' | 'diagram';
  page_number: number;
  bounding_box?: any;
  confidence?: number;
  created_at: string;
  solutions?: Solution[];
}

export interface Citation {
  document_title?: string;
  page_number: number;
  snippet?: string;
  relevance?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  citations?: Citation[];
  created_at: string;
}

export interface SummaryData {
  id: string;
  document_id: string;
  summary_type: 'full_document' | 'page' | 'chapter' | 'revision_notes';
  page_number?: number;
  title?: string;
  content: string;
  key_points?: string[];
  formulas?: string[];
  created_at: string;
}

export interface OutlineItem {
  level: number;
  title: string;
  page: number;
}

export interface OCRResultData {
  document_id: string;
  page_number: number;
  provider: string;
  extracted_text: string;
  latex_equations: string[];
  confidence: number;
  is_uncertain: boolean;
  warning_message?: string;
}

export interface ExtractedEquationData {
  raw_expression: string;
  latex: string;
  equation_type: string;
  bbox?: number[];
}

export interface PageDetailData {
  id: string;
  document_id: string;
  page_number: number;
  extracted_text?: string;
  original_page_image_path?: string;
  extraction_method: string;
  ocr_confidence?: number;
  classification: string;
  processing_status: string;
  equations: ExtractedEquationData[];
}
