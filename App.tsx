
import React, { useState, useEffect } from 'react';
import { 
  FileUp, FileText, Download, RefreshCw, CheckCircle2, 
  AlertCircle, Loader2, Info, Trash2, Files, Key, 
  ExternalLink, Sun, Moon, Copy, Check, FileArchive
} from 'lucide-react';
import JSZip from 'jszip';
import { FileEntry } from './types';
import { extractTripInfo } from './services/gemini';

// Configuração do Worker do PDF.js
declare const pdfjsLib: any;
declare const window: any;

const setupPdfWorker = () => {
  if (typeof window !== 'undefined' && typeof pdfjsLib !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
};

const App: React.FC = () => {
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [isProcessingAll, setIsProcessingAll] = useState(false);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [totalToProcess, setTotalToProcess] = useState(0);
  const [isZipping, setIsZipping] = useState(false);
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('theme');
    return saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
  });

  useEffect(() => {
    setupPdfWorker();
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [darkMode]);

  // Verificação de Chave conforme diretrizes do AI Studio / Vercel
  useEffect(() => {
    const checkKey = async () => {
      // 1. Verifica se a chave foi injetada no build (Vercel) e não é apenas uma string vazia
      if (process.env.API_KEY && process.env.API_KEY.length > 5) {
        setHasKey(true);
        return;
      }
      
      // 2. Se não houver chave de ambiente, verifica se o usuário já selecionou uma via seletor
      try {
        if (window.aistudio && typeof window.aistudio.hasSelectedApiKey === 'function') {
          const selected = await window.aistudio.hasSelectedApiKey();
          setHasKey(selected);
        } else {
          setHasKey(false);
        }
      } catch {
        setHasKey(false);
      }
    };
    checkKey();
  }, []);

  const handleOpenKeySelector = async () => {
    if (window.aistudio && typeof window.aistudio.openSelectKey === 'function') {
      await window.aistudio.openSelectKey();
      // Assume sucesso após acionar o seletor para evitar race condition
      setHasKey(true);
    } else {
      alert("Seletor de chave não disponível. Adicione a variável API_KEY nas configurações da Vercel e realize um novo Deploy.");
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = event.target.files;
    if (!selectedFiles || selectedFiles.length === 0) return;

    const newEntries: FileEntry[] = (Array.from(selectedFiles) as File[])
      .filter(file => file.type === 'application/pdf')
      .map(file => ({
        id: Math.random().toString(36).substring(7),
        file,
        previewUrl: URL.createObjectURL(file),
        status: 'idle' as const
      }));

    setFiles(prev => [...prev, ...newEntries]);
    event.target.value = '';
  };

  const pdfToImage = async (file: File): Promise<string> => {
    try {
      if (typeof pdfjsLib === 'undefined') throw new Error("Biblioteca PDF não carregada.");
      const arrayBuffer = await file.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 3.5 }); 
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (!context) throw new Error("Contexto 2D indisponível");
      canvas.height = viewport.height;
      canvas.width = viewport.width;
      await page.render({ canvasContext: context, viewport }).promise;
      return canvas.toDataURL('image/png');
    } catch (err) {
      throw new Error("Erro ao ler o PDF.");
    }
  };

  const processSingleFile = async (id: string) => {
    const entry = files.find(f => f.id === id);
    if (!entry || entry.status === 'processing') return;

    setFiles(prev => prev.map(f => f.id === id ? { ...f, status: 'processing', errorMessage: undefined } : f));

    try {
      const imageData = await pdfToImage(entry.file);
      const result = await extractTripInfo(imageData);
      
      setFiles(prev => prev.map(f => f.id === id ? { 
        ...f, 
        status: 'success', 
        extractedData: result,
        renamedFileName: `${result.tripNumber}.pdf`
      } : f));
    } catch (err: any) {
      const errorMsg = err?.message || 'Erro inesperado.';
      
      // CRITICAL: If the request fails with authentication errors, reset key state
      // This forces the user to provide a new key via the dialog.
      if (
        errorMsg.includes("Requested entity was not found") || 
        errorMsg.includes("403") || 
        errorMsg.includes("API key") ||
        errorMsg.includes("invalid")
      ) {
        setHasKey(false);
      }

      setFiles(prev => prev.map(f => f.id === id ? { 
        ...f, 
        status: 'error', 
        errorMessage: errorMsg.includes("Requested entity") ? "Chave de API inválida para este projeto." : errorMsg
      } : f));
    }
  };

  const processAll = async () => {
    const idleFiles = files.filter(f => f.status === 'idle' || f.status === 'error');
    if (idleFiles.length === 0) return;

    setTotalToProcess(idleFiles.length);
    setProcessingProgress(0);
    setIsProcessingAll(true);
    
    for (let i = 0; i < idleFiles.length; i++) {
      setProcessingProgress(i + 1);
      await processSingleFile(idleFiles[i].id);
      // Se durante o processo a chave for invalidada, paramos
      if (hasKey === false) break;
    }
    
    setIsProcessingAll(false);
  };

  const removeFile = (id: string) => {
    setFiles(prev => {
      const file = prev.find(f => f.id === id);
      if (file) URL.revokeObjectURL(file.previewUrl);
      return prev.filter(f => f.id !== id);
    });
  };

  const downloadFile = (entry: FileEntry) => {
    if (!entry.renamedFileName) return;
    const link = document.createElement('a');
    link.href = entry.previewUrl;
    link.download = entry.renamedFileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const downloadAllAsZip = async () => {
    const successfulFiles = files.filter(f => f.status === 'success' && f.renamedFileName);
    if (successfulFiles.length === 0) return;

    setIsZipping(true);
    try {
      const zip = new JSZip();
      for (const entry of successfulFiles) {
        const response = await fetch(entry.previewUrl);
        const blob = await response.blob();
        zip.file(entry.renamedFileName!, blob);
      }
      const content = await zip.generateAsync({ type: 'blob' });
      const zipUrl = URL.createObjectURL(content);
      const link = document.createElement('a');
      link.href = zipUrl;
      link.download = `VT_Renomeados_${new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(zipUrl);
    } catch (error) {
      alert("Erro ao criar pacote ZIP.");
    } finally {
      setIsZipping(false);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const clearAll = () => {
    files.forEach(f => URL.revokeObjectURL(f.previewUrl));
    setFiles([]);
  };

  if (hasKey === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 transition-colors duration-300">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
      </div>
    );
  }

  if (hasKey === false) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6 transition-colors duration-300">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl shadow-xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-6">
          <div className="w-20 h-20 bg-amber-50 dark:bg-amber-900/20 rounded-full flex items-center justify-center mx-auto">
            <Key className="w-10 h-10 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-slate-800 dark:text-white">Chave de API Necessária</h2>
            <p className="text-slate-500 dark:text-slate-400">
              Para usar o processamento via Gemini 3, é necessário configurar uma chave de API paga. 
              <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noreferrer" className="text-blue-600 ml-1 underline">Saiba mais sobre faturamento.</a>
            </p>
          </div>
          <button 
            onClick={handleOpenKeySelector}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-2xl shadow-lg transition-all active:scale-[0.98]"
          >
            Selecionar Chave de API
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-200 transition-colors duration-300">
      {/* Progress Overlay */}
      {isProcessingAll && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-2xl flex flex-col items-center gap-6 border border-slate-200 dark:border-slate-800 max-w-xs w-full">
            <RefreshCw className="w-12 h-12 text-blue-600 animate-spin" />
            <div className="text-center">
              <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-1">Processando...</h3>
              <p className="text-sm font-medium text-blue-600">{processingProgress} de {totalToProcess}</p>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden relative">
              <div 
                className="bg-blue-600 h-full transition-all duration-500 ease-out"
                style={{ width: `${(processingProgress / totalToProcess) * 100}%` }}
              ></div>
            </div>
          </div>
        </div>
      )}

      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-4 px-6 sticky top-0 z-20 shadow-sm">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-blue-600 p-2 rounded-lg">
              <RefreshCw className="text-white w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-slate-800 dark:text-white tracking-tight">
              VTRenamer <span className="text-blue-600">Logística</span>
            </h1>
          </div>
          
          <div className="flex items-center gap-2">
            <button 
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all"
            >
              {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            {files.length > 0 && (
              <button onClick={clearAll} className="text-slate-400 hover:text-red-500 p-2 rounded-xl transition-all">
                <Trash2 className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full p-6 space-y-8">
        <section className={`${files.length > 0 ? 'py-4' : 'py-12'}`}>
          <label className="block group cursor-pointer">
            <div className={`border-2 border-dashed border-slate-300 dark:border-slate-700 group-hover:border-blue-500 dark:group-hover:border-blue-400 bg-white dark:bg-slate-900 rounded-3xl transition-all duration-300 flex flex-col items-center justify-center gap-4 text-center shadow-sm ${files.length > 0 ? 'p-8' : 'p-20'}`}>
              <FileUp className={`${files.length > 0 ? 'w-8 h-8' : 'w-16 h-16'} text-slate-400 group-hover:text-blue-600`} />
              <div>
                <p className="font-bold text-slate-700 dark:text-white">Selecionar PDFs de Viagem</p>
                <p className="text-slate-400 text-sm mt-1">Extração automática via IA Gemini 3</p>
              </div>
              <input type="file" className="hidden" accept="application/pdf" multiple onChange={handleFileChange} />
            </div>
          </label>
        </section>

        {files.length > 0 && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Files className="w-5 h-5 text-blue-600" />
                Arquivos ({files.length})
              </h2>
              <div className="flex items-center gap-3">
                {files.filter(f => f.status === 'success').length > 0 && (
                  <button 
                    onClick={downloadAllAsZip}
                    disabled={isZipping}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl font-bold transition-all flex items-center gap-2"
                  >
                    {isZipping ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileArchive className="w-4 h-4" />}
                    Baixar ZIP
                  </button>
                )}
                <button 
                  onClick={processAll}
                  disabled={isProcessingAll}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-bold transition-all flex items-center gap-2"
                >
                  <RefreshCw className={`w-4 h-4 ${isProcessingAll ? 'animate-spin' : ''}`} />
                  Processar Tudo
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {files.map((entry) => (
                <div key={entry.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                  <div className="p-4 border-b border-slate-50 dark:border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <FileText className="w-5 h-5 text-blue-600 shrink-0" />
                      <p className="font-bold text-sm truncate" title={entry.file.name}>{entry.file.name}</p>
                    </div>
                    <button onClick={() => removeFile(entry.id)} className="text-slate-300 hover:text-red-500">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-4">
                    {entry.status === 'idle' && (
                      <button onClick={() => processSingleFile(entry.id)} className="w-full text-xs font-bold text-blue-600 border border-blue-100 dark:border-blue-900 py-2 rounded-lg hover:bg-blue-50 transition-colors">
                        Analisar com IA
                      </button>
                    )}

                    {entry.status === 'processing' && (
                      <div className="flex flex-col items-center py-2 gap-2">
                        <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Processando...</p>
                      </div>
                    )}

                    {entry.status === 'success' && entry.extractedData && (
                      <div className="space-y-3">
                        <div className="bg-green-50 dark:bg-green-900/10 p-3 rounded-xl border border-green-100 dark:border-green-900/30 flex items-center justify-between">
                          <div>
                            <p className="text-[9px] uppercase font-black text-green-600/60">Nº Viagem</p>
                            <p className="font-black text-green-700 dark:text-green-400 text-lg leading-none">{entry.extractedData.tripNumber}</p>
                          </div>
                          <button onClick={() => copyToClipboard(entry.extractedData?.tripNumber || '', entry.id)} className="p-2 hover:bg-green-100 rounded-lg transition-all">
                            {copiedId === entry.id ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4 text-green-600" />}
                          </button>
                        </div>
                        <button onClick={() => downloadFile(entry)} className="w-full bg-slate-900 dark:bg-blue-600 text-white py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2">
                          <Download className="w-3.5 h-3.5" />
                          Baixar PDF
                        </button>
                      </div>
                    )}

                    {entry.status === 'error' && (
                      <div className="space-y-2">
                        <div className="bg-red-50 dark:bg-red-900/10 text-red-600 p-3 rounded-xl border border-red-100 text-[10px] font-bold">
                          {entry.errorMessage}
                        </div>
                        <button onClick={() => processSingleFile(entry.id)} className="w-full text-xs font-bold text-slate-500 underline">Tentar novamente</button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      <footer className="py-8 border-t border-slate-200 dark:border-slate-800 text-center space-y-4">
        <p className="text-xs text-slate-500">&copy; {new Date().getFullYear()} VTRenamer - Inteligência Logística.</p>
        <button 
          onClick={handleOpenKeySelector}
          className="text-[10px] text-blue-600 hover:underline flex items-center gap-1 mx-auto"
        >
          <Key className="w-3 h-3" /> Gerenciar Chave de API
        </button>
      </footer>
    </div>
  );
};

export default App;
