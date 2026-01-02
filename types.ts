
export interface ExtractionResult {
  tripNumber: string | null;
  transportadora?: string;
  data?: string;
  placa?: string;
  error?: string;
}

export interface FileEntry {
  id: string;
  file: File;
  previewUrl: string;
  status: 'idle' | 'processing' | 'success' | 'error';
  extractedData?: ExtractionResult;
  renamedFileName?: string;
  errorMessage?: string;
}

export interface FileState {
  entries: FileEntry[];
}

export enum ProcessingStep {
  READING_PDF = 'Lendo PDF...',
  OCR_ANALYSIS = 'Analisando com IA...',
  DONE = 'Concluído'
}
