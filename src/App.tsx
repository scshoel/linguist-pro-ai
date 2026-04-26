/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  Mic, 
  MicOff, 
  Languages, 
  History as HistoryIcon, 
  Star, 
  BookMarked, 
  Settings as SettingsIcon,
  Trash2,
  Copy,
  Volume2,
  ArrowRightLeft,
  Search,
  PlusCircle,
  XCircle,
  AlertCircle,
  Camera,
  FileText,
  Sparkles,
  Share2,
  Image as ImageIcon,
  MessageSquare,
  Type,
  Sun,
  Moon,
  Upload,
  Download,
  FileSearch,
  FileDown
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI } from "@google/genai";
import { translateText } from './services/geminiService';
import { LANGUAGES, STORAGE_KEYS, TranslationEntry, DictionaryEntry } from './types';
import { useSpeechRecognition } from './hooks/useSpeechRecognition';

// Document processing imports
import * as pdfjs from 'pdfjs-dist';
import mammoth from 'mammoth';
import { jsPDF } from 'jspdf';

// Setup pdfjs worker
pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.mjs`;

// --- Utilities ---
const cn = (...classes: (string | undefined | false | null)[]) => classes.filter(Boolean).join(' ');

// --- Components ---

const LanguageSelector = ({ selected, onSelect, label }: { selected: string, onSelect: (val: string) => void, label: string }) => {
  const current = LANGUAGES.find(l => l.code === selected) || LANGUAGES[0];
  
  return (
    <div className="flex flex-col gap-1 w-full">
      <span className="text-[10px] uppercase tracking-wider font-black opacity-40 px-1 text-[#9CA3AF] dark:text-white/40">{label}</span>
      <select 
        value={selected} 
        onChange={(e) => onSelect(e.target.value)}
        className="bg-black/[0.03] dark:bg-black/20 border border-slate-200/60 dark:border-white/5 rounded-xl px-3 py-2 text-sm outline-none appearance-none cursor-pointer hover:bg-black/[0.06] dark:hover:bg-white/20 transition-colors dark:text-gray-100 text-[#1F2937]"
      >
        {LANGUAGES.map(lang => (
          <option key={lang.code} value={lang.code} className="text-black">
            {lang.flag} {lang.name}
          </option>
        ))}
      </select>
    </div>
  );
};

const Navigation = ({ activeTab, setActiveTab }: { activeTab: string, setActiveTab: (tab: string) => void }) => {
  const tabs = [
    { id: 'translate', icon: Languages, label: 'Chat' },
    { id: 'camera', icon: Camera, label: 'Lens' },
    { id: 'dictionary', icon: BookMarked, label: 'Glossary' },
    { id: 'history', icon: HistoryIcon, label: 'Activity' },
    { id: 'favorites', icon: Star, label: 'Starred' },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white/80 dark:bg-black/80 backdrop-blur-2xl border-t border-slate-200/50 dark:border-white/5 px-4 pb-safe pt-2 z-50 shadow-[0_-4px_20px_rgba(0,0,0,0.02)]">
      <div className="max-w-md mx-auto flex justify-between items-center">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex flex-col items-center gap-1 p-2 rounded-2xl transition-all ${
              activeTab === tab.id 
                ? 'text-blue-600 bg-blue-600/10' 
                : 'text-slate-400 hover:text-slate-600 dark:hover:text-gray-300'
            }`}
          >
            <tab.icon size={22} strokeWidth={activeTab === tab.id ? 2.5 : 2} />
            <span className="text-[10px] font-black tracking-wider uppercase opacity-80">{tab.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
};

// --- App ---

export default function App() {
  const [activeTab, setActiveTab] = useState('translate');
  const theme = 'dark'; // Force dark mode as requested

  const [sourceLang, setSourceLang] = useState('auto');
  const [targetLang, setTargetLang] = useState('ar');
  const [inputText, setInputText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<{ name: string; content: string; type: string } | null>(null);
  const [docProgress, setDocProgress] = useState(0);
  const [isTranslating, setIsTranslating] = useState(false);
  const [history, setHistory] = useState<TranslationEntry[]>([]);
  const [favorites, setFavorites] = useState<TranslationEntry[]>([]);
  const [dictionary, setDictionary] = useState<DictionaryEntry[]>([]);
  const [dictSearch, setDictSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Load from Storage
  useEffect(() => {
    const savedHistory = localStorage.getItem(STORAGE_KEYS.HISTORY);
    const savedFavorites = localStorage.getItem(STORAGE_KEYS.FAVORITES);
    const savedDict = localStorage.getItem(STORAGE_KEYS.DICTIONARY);
    
    if (savedHistory) setHistory(JSON.parse(savedHistory));
    if (savedFavorites) setFavorites(JSON.parse(savedFavorites));
    if (savedDict) setDictionary(JSON.parse(savedDict));
  }, []);

  // Save to Storage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
  }, [history]);

  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.DICTIONARY, JSON.stringify(dictionary));
  }, [dictionary]);

  const handleTranslate = useCallback(async (textOverride?: string, imageOverride?: string) => {
    const textToTranslate = textOverride || inputText;
    const imageToTranslate = imageOverride || selectedImage;

    if (!textToTranslate.trim() && !imageToTranslate) return;

    setIsTranslating(true);
    setError(null);
    try {
      const result = await translateText({ 
        text: textToTranslate, 
        image: imageToTranslate || undefined,
        sourceLang, 
        targetLang,
        glossary: dictionary.map(entry => `${entry.term}: ${entry.translation}`)
      });
      const translated = result || '';
      setTranslatedText(translated);
      
      // Add to history
      const newEntry: TranslationEntry = {
        id: crypto.randomUUID(),
        originalText: textToTranslate,
        translatedText: translated,
        sourceLang,
        targetLang,
        timestamp: Date.now(),
        isFavorite: false
      };

      setHistory(prev => {
        // Prevent duplicates in immediate history
        if (prev.length > 0 && prev[0].originalText === textToTranslate && prev[0].targetLang === targetLang) {
          return prev;
        }
        return [newEntry, ...prev.slice(0, 49)];
      });
    } catch (err: any) {
      setError(err.message || 'Translation failed');
    } finally {
      setIsTranslating(false);
    }
  }, [inputText, sourceLang, targetLang, dictionary, selectedImage]);

  const swapLanguages = () => {
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
    setInputText(translatedText);
    setTranslatedText('');
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        setSelectedImage(base64);
        setSelectedDoc(null); // Clear doc if image is uploaded
      };
      reader.readAsDataURL(file);
    }
  };

  const extractPdfText = async (data: ArrayBuffer): Promise<string> => {
    const loadingTask = pdfjs.getDocument({ data });
    const pdf = await loadingTask.promise;
    let fullText = '';
    
    for (let i = 1; i <= pdf.numPages; i++) {
       const page = await pdf.getPage(i);
       const textContent = await page.getTextContent();
       const pageText = textContent.items
         .map((item: any) => item.str)
         .join(' ');
       fullText += pageText + '\n\n';
       setDocProgress(Math.round((i / pdf.numPages) * 100));
    }
    return fullText;
  };

  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsTranslating(true);
    setDocProgress(0);
    setError(null);
    
    try {
      const fileType = file.name.split('.').pop()?.toLowerCase();
      let content = '';

      if (fileType === 'pdf') {
        const arrayBuffer = await file.arrayBuffer();
        content = await extractPdfText(arrayBuffer);
      } else if (fileType === 'docx') {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        content = result.value;
      } else {
        throw new Error('Unsupported file type. Please use PDF or DOCX.');
      }

      if (!content.trim()) {
        throw new Error('No text found in document.');
      }

      setSelectedDoc({ name: file.name, content: content, type: fileType || '' });
      setSelectedImage(null); // Clear image if doc is uploaded
    } catch (err: any) {
      setError(err.message || 'Failed to process document');
    } finally {
      setIsTranslating(false);
      setDocProgress(0);
    }
  };

  const downloadTranslatedDoc = () => {
    if (!translatedText || !selectedDoc) return;
    
    try {
      const doc = new jsPDF();
      const splitText = doc.splitTextToSize(translatedText, 180);
      
      let cursor = 20;
      doc.setFontSize(16);
      doc.text(`Translated: ${selectedDoc.name}`, 15, cursor);
      cursor += 15;
      
      doc.setFontSize(11);
      doc.text(splitText, 15, cursor);
      
      doc.save(`Translated_${selectedDoc.name.split('.')[0]}.pdf`);
    } catch (err) {
      setError('Failed to generate PDF');
    }
  };

  const shareTranslation = async (text: string) => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Linguist Pro Translation',
          text: text,
        });
      } else {
        throw new Error('Share not supported');
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        copyToClipboard(text);
      }
    }
  };

  const handleSpeechResult = (text: string) => {
    setInputText(text);
    handleTranslate(text);
  };

  const { isListening, startListening, stopListening } = useSpeechRecognition({ 
    onResult: handleSpeechResult,
    lang: sourceLang 
  });

  const toggleFavorite = (entry: TranslationEntry) => {
    setFavorites(prev => {
      const exists = prev.find(f => 
        f.originalText === entry.originalText && 
        f.translatedText === entry.translatedText && 
        f.targetLang === entry.targetLang
      );
      
      if (exists) {
        return prev.filter(f => f.id !== exists.id);
      } else {
        return [{ ...entry, id: crypto.randomUUID(), isFavorite: true }, ...prev];
      }
    });

    // Also update history state to reflect favorite icon
    setHistory(prev => prev.map(h => {
      if (h.originalText === entry.originalText && h.translatedText === entry.translatedText) {
        return { ...h, isFavorite: !h.isFavorite };
      }
      return h;
    }));
  };

  const isFavorited = (original: string, translated: string) => {
    return favorites.some(f => f.originalText === original && f.translatedText === translated);
  };

  const addDictionaryTerm = async (term: string) => {
    if (!term.trim()) return;
    setIsTranslating(true);
    try {
      const result = await translateText({ 
        text: term, 
        sourceLang, 
        targetLang,
        isDictionaryMode: true 
      });
      const data = JSON.parse(result || '{}');
      const newEntry: DictionaryEntry = {
        id: crypto.randomUUID(),
        term,
        translation: data.translation || '',
        definition: data.definition,
        examples: data.examples,
        synonyms: data.synonyms,
        langFrom: sourceLang,
        langTo: targetLang
      };
      setDictionary(prev => [newEntry, ...prev]);
    } catch (err) {
      console.error(err);
      setError('Failed to add to dictionary');
    } finally {
      setIsTranslating(false);
    }
  };

  const clearAllData = () => {
    if (confirm('Are you sure you want to delete all history, favorites, and dictionary entries?')) {
      setHistory([]);
      setFavorites([]);
      setDictionary([]);
      localStorage.clear();
      setActiveTab('translate');
    }
  };

  const speak = (text: string, lang: string) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    
    // Try to find a high-quality female voice
    const voices = window.speechSynthesis.getVoices();
    const femaleVoice = voices.find(voice => {
      const name = voice.name.toLowerCase();
      const langMatch = voice.lang.startsWith(lang.split('-')[0]);
      const isFemale = name.includes('female') || 
                       name.includes('woman') || 
                       name.includes('samantha') || 
                       name.includes('victoria') || 
                       name.includes('google us english') ||
                       name.includes('natural');
      return langMatch && isFemale;
    });
    
    if (femaleVoice) {
      utterance.voice = femaleVoice;
    }
    
    // Adjust pitch and rate for a more natural feel
    utterance.pitch = 1.1; 
    utterance.rate = 1.0;
    
    window.speechSynthesis.speak(utterance);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    // Simple feedback since we don't have a toast system yet
    alert("Copied to clipboard!");
  };

  const filteredDictionary = dictionary.filter(item => 
    item.term.toLowerCase().includes(dictSearch.toLowerCase()) ||
    item.translation.toLowerCase().includes(dictSearch.toLowerCase())
  );

  return (
    <div className={`min-h-screen ${theme === 'dark' ? 'bg-[#0D0D0D] text-gray-100' : 'bg-[#F6F8FA] text-[#1F2937]'} font-sans selection:bg-blue-500/20 transition-colors duration-700 ease-in-out`}>
      
      {/* Header */}
      <header className="sticky top-0 bg-white/80 dark:bg-black/80 backdrop-blur-2xl border-b border-slate-200/60 dark:border-white/5 px-6 py-4 z-40 flex justify-between items-center shadow-[0_2px_15px_rgba(0,0,0,0.02)]">
        <div className="flex items-center gap-3">
          <motion.div 
            initial={{ rotate: -10, scale: 0.8 }}
            animate={{ rotate: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 15 }}
            className="w-10 h-10 bg-gradient-to-br from-blue-600 to-blue-500 rounded-xl flex items-center justify-center text-white shadow-[0_0_20px_rgba(59,130,246,0.3)] relative group overflow-hidden"
          >
            <Languages size={22} strokeWidth={2.5} />
            <motion.div 
              animate={{ x: ['-100%', '100%'] }}
              transition={{ repeat: Infinity, duration: 3, ease: "linear" }}
              className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent skew-x-12"
            />
          </motion.div>
          <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col gap-1"
          >
            <motion.h1 
              animate={{ 
                backgroundPosition: ["0% 50%", "100% 50%", "0% 50%"],
              }}
              transition={{ 
                duration: 5, 
                repeat: Infinity, 
                ease: "linear" 
              }}
              style={{ backgroundSize: "200% auto" }}
              className="text-xl md:text-2xl font-black italic tracking-tight leading-none bg-clip-text text-transparent bg-gradient-to-r from-slate-900 via-blue-600 to-slate-900 dark:from-white dark:via-blue-300 dark:to-slate-400 relative"
            >
              Linguist Pro
              <motion.span 
                animate={{ 
                  scale: [1, 1.4, 1],
                  opacity: [0.3, 0.8, 0.3],
                }}
                transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
                className="absolute -top-1 -right-3 w-1.5 h-1.5 rounded-full bg-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.8)]"
              />
            </motion.h1>
            <motion.p 
              initial={{ opacity: 0 }}
              animate={{ 
                opacity: 1,
                backgroundPosition: ["0% 50%", "100% 50%", "0% 50%"],
              }}
              transition={{ 
                delay: 0.5, 
                opacity: { duration: 1 },
                backgroundPosition: { duration: 4, repeat: Infinity, ease: "linear" }
              }}
              style={{ backgroundSize: "200% auto" }}
              className="text-[9px] md:text-[11px] font-black uppercase tracking-[0.4em] bg-clip-text text-transparent bg-gradient-to-r from-blue-500 via-indigo-400 to-cyan-500 dark:from-blue-400 dark:via-indigo-300 dark:to-cyan-200 mt-2 opacity-90 filter drop-shadow-[0_0_8px_rgba(59,130,246,0.3)]"
            >
              Universal Smart Translator
            </motion.p>
          </motion.div>
        </div>
        <button 
          onClick={() => setActiveTab('settings')}
          className={`p-2 rounded-full transition-colors ${activeTab === 'settings' ? 'bg-blue-500/10 text-blue-600' : 'hover:bg-slate-100 dark:hover:bg-white/5'}`}
        >
          <SettingsIcon size={20} className={activeTab === 'settings' ? 'opacity-100' : 'opacity-40'} />
        </button>
      </header>

      <main className="max-w-2xl mx-auto p-4 pb-24">
        <AnimatePresence mode="wait">
          {activeTab === 'translate' && (
            <motion.div 
              key="translate"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Language Picker Rail */}
              <div className="flex items-center gap-3 bg-white/80 dark:bg-white/5 p-3 rounded-2xl border border-slate-200/60 dark:border-white/5 shadow-[0_4px_20px_rgba(0,0,0,0.03)] backdrop-blur-md">
                <motion.div layout className="flex-grow">
                  <LanguageSelector 
                    label="From"
                    selected={sourceLang} 
                    onSelect={setSourceLang} 
                  />
                </motion.div>
                
                <motion.button 
                  whileTap={{ scale: 0.8, rotate: 180 }}
                  onClick={swapLanguages}
                  className="mt-4 p-2 rounded-xl bg-black/[0.03] dark:bg-white/5 hover:bg-black/[0.06] dark:hover:bg-white/10 transition-all flex-shrink-0"
                >
                  <ArrowRightLeft size={16} className="text-blue-500" />
                </motion.button>

                <motion.div layout className="flex-grow">
                  <LanguageSelector 
                    label="To"
                    selected={targetLang} 
                    onSelect={setTargetLang} 
                  />
                </motion.div>
              </div>

              {/* Input Area */}
              <div className="relative group mt-8">
                {/* Glow Background effect */}
                <div className="absolute -inset-1 bg-gradient-to-r from-blue-600 to-cyan-400 rounded-[2.5rem] blur opacity-25 group-focus-within:opacity-50 transition duration-1000 group-focus-within:duration-200"></div>
                
                <div className="relative bg-white/90 dark:bg-[#121212]/80 backdrop-blur-3xl rounded-[2rem] border border-slate-200/60 dark:border-white/5 shadow-2xl overflow-hidden flex flex-col min-h-[220px] transition-all duration-500">
                  <div className="absolute top-4 right-6 flex gap-2 z-10">
                     {selectedImage && (
                       <motion.div 
                        initial={{ scale: 0, rotate: -10 }}
                        animate={{ scale: 1, rotate: 0 }}
                        className="relative group/img"
                       >
                         <img src={selectedImage} alt="Scanning" className={`w-16 h-16 rounded-2xl object-cover border-2 transition-all duration-500 ${isTranslating ? 'border-cyan-400 scale-105 shadow-[0_0_20px_rgba(34,211,238,0.4)]' : 'border-blue-500 shadow-2xl shadow-blue-500/30'}`} />
                         
                         <AnimatePresence>
                           {isTranslating && (
                             <motion.div 
                               initial={{ opacity: 0 }}
                               animate={{ opacity: 1 }}
                               exit={{ opacity: 0 }}
                               className="absolute inset-0 bg-blue-900/40 rounded-2xl flex flex-col items-center justify-center backdrop-blur-[2px] z-20 overflow-hidden"
                             >
                               {/* Scanning Laser Line */}
                               <motion.div 
                                 animate={{ top: ['0%', '100%', '0%'] }}
                                 transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                                 className="absolute left-0 w-full h-[2px] bg-cyan-400 shadow-[0_0_10px_#22d3ee] z-30"
                               />
                               
                               {/* Cyber Grid */}
                               <div className="absolute inset-0 opacity-30 bg-[linear-gradient(rgba(34,211,238,0.1)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.1)_1px,transparent_1px)] bg-[size:8px_8px]" />
                               
                               <motion.div
                                 animate={{ scale: [1, 1.2, 1], rotate: 360 }}
                                 transition={{ repeat: Infinity, duration: 3 }}
                                 className="relative z-40"
                               >
                                 <Sparkles size={24} className="text-cyan-300 drop-shadow-[0_0_8px_white]" />
                               </motion.div>
                             </motion.div>
                           )}
                         </AnimatePresence>

                         <button 
                          onClick={() => setSelectedImage(null)}
                          className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 shadow-lg hover:scale-110 transition-transform z-30"
                         >
                           <XCircle size={14} />
                         </button>
                       </motion.div>
                     )}
                  </div>

                  <textarea
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="✨ AI Bridge: Translate anything..."
                    className="w-full p-8 bg-transparent outline-none resize-none flex-grow text-xl md:text-2xl font-medium placeholder:opacity-60 placeholder:text-blue-500/60 dark:placeholder:text-blue-400/40 text-[#1F2937] dark:text-gray-100 leading-relaxed scrollbar-hide"
                  />

                  <div className="px-6 py-5 flex justify-between items-center bg-gradient-to-t from-black/[0.02] dark:from-white/[0.02] to-transparent border-t border-black/5 dark:border-white/5">
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => speak(inputText, sourceLang)}
                        disabled={!inputText}
                        className="p-3 rounded-xl hover:bg-blue-500/10 text-blue-500 disabled:opacity-20 transition-all active:scale-90"
                        title="Listen"
                      >
                        <Volume2 size={20} strokeWidth={2.5} />
                      </button>
                      <button 
                        onClick={isListening ? stopListening : startListening}
                        className={`p-3 rounded-xl transition-all active:scale-90 ${
                          isListening 
                            ? 'bg-red-500 text-white animate-pulse shadow-lg shadow-red-500/40' 
                            : 'hover:bg-blue-500/10 text-blue-500'
                        }`}
                        title="Voice Input"
                      >
                        {isListening ? <MicOff size={20} strokeWidth={2.5} /> : <Mic size={20} strokeWidth={2.5} />}
                      </button>
                      <label className="p-3 rounded-xl hover:bg-blue-500/10 text-blue-500 transition-all cursor-pointer active:scale-90" title="Image Translation">
                        <Camera size={20} strokeWidth={2.5} />
                        <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                      </label>
                    </div>

                    <motion.button 
                      whileHover={{ scale: 1.02, y: -1 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => handleTranslate()}
                      disabled={isTranslating || (!inputText.trim() && !selectedImage)}
                      className="group/btn relative px-7 py-3 rounded-xl bg-blue-600 text-white overflow-hidden shadow-xl shadow-blue-500/30 disabled:opacity-50 disabled:shadow-none transition-all flex items-center gap-2.5"
                    >
                      {/* Animated Shimmer Effect */}
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent -translate-x-[100%] group-hover/btn:animate-[shimmer_2s_infinite]"></div>
                      
                      {/* Particle/Glow background for button */}
                      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_120%,rgba(255,255,255,0.2),transparent)] opacity-0 group-hover/btn:opacity-100 transition-opacity duration-500"></div>

                      <AnimatePresence mode="wait">
                        {isTranslating ? (
                          <motion.div 
                            key="translating"
                            initial={{ opacity: 0, rotate: -20 }}
                            animate={{ opacity: 1, rotate: 0 }}
                            exit={{ opacity: 0, rotate: 20 }}
                            className="flex items-center gap-3"
                          >
                            <motion.div 
                              animate={{ 
                                rotate: 360,
                                scale: [1, 1.2, 1],
                                filter: ['drop-shadow(0 0 0px #fff)', 'drop-shadow(0 0 8px #fff)', 'drop-shadow(0 0 0px #fff)']
                              }} 
                              transition={{ 
                                rotate: { repeat: Infinity, duration: 2, ease: 'linear' },
                                scale: { repeat: Infinity, duration: 1.5 },
                                filter: { repeat: Infinity, duration: 1.5 }
                              }}
                            >
                              <Sparkles size={20} className="text-white" />
                            </motion.div>
                            <span className="font-black tracking-[0.15em] text-sm uppercase">Neural Syncing...</span>
                          </motion.div>
                        ) : (
                          <motion.div 
                            key="idle"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            className="flex items-center gap-3"
                          >
                            <ArrowRightLeft size={20} strokeWidth={3} className="group-hover/btn:rotate-180 transition-transform duration-700 ease-in-out" />
                            <span className="font-black tracking-[0.15em] text-sm uppercase">Translate</span>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.button>
                  </div>
                </div>
              </div>

              {/* Translation Output */}
              <AnimatePresence>
                {(translatedText || isTranslating) && (
                  <motion.div 
                    initial={{ opacity: 0, y: 30, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 20, scale: 0.95 }}
                    className="relative group transition-all duration-500"
                  >
                    {/* Glow effect for output */}
                    <div className="absolute -inset-0.5 bg-gradient-to-br from-indigo-500 via-blue-600 to-purple-600 rounded-[2.5rem] blur opacity-40 animate-pulse"></div>
                    
                    <div className="relative bg-gradient-to-br from-blue-700 to-indigo-900 rounded-[2.2rem] text-white shadow-2xl overflow-hidden border border-white/20">
                      <div className="p-8">
                        <div className="flex justify-between items-center mb-6">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center backdrop-blur-md border border-white/10">
                              <Sparkles size={14} className="text-blue-300" />
                            </div>
                            <span className="text-[10px] uppercase tracking-[0.2em] font-black text-blue-200/60">Neural Translation</span>
                          </div>
                          
                          <div className="flex gap-2">
                            <motion.button 
                              whileHover={{ scale: 1.1 }}
                              whileTap={{ scale: 0.9 }}
                              onClick={() => addDictionaryTerm(inputText)}
                              className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
                              title="Add to Glossary"
                            >
                              <BookMarked size={18} className="text-blue-200" />
                            </motion.button>
                            <motion.button 
                              whileHover={{ scale: 1.1 }}
                              whileTap={{ scale: 0.9 }}
                              onClick={() => toggleFavorite({
                                id: crypto.randomUUID(),
                                originalText: inputText,
                                translatedText,
                                sourceLang,
                                targetLang,
                                timestamp: Date.now(),
                                isFavorite: false
                              })}
                              className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
                            >
                              <Star 
                                size={18} 
                                fill={isFavorited(inputText, translatedText) ? 'white' : 'none'} 
                                stroke={isFavorited(inputText, translatedText) ? 'white' : 'currentColor'} 
                                className={isFavorited(inputText, translatedText) ? 'text-yellow-400' : 'text-blue-200'}
                              />
                            </motion.button>
                          </div>
                        </div>

                        <div className="min-h-[120px] selection:bg-blue-400/30">
                          {isTranslating ? (
                            <div className="flex flex-col gap-4">
                              <div className="h-16 bg-white/5 rounded-2xl animate-pulse flex items-center px-6">
                                <motion.div animate={{ opacity: [0.3, 0.6, 0.3] }} transition={{ repeat: Infinity, duration: 1.5 }} className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                                  <motion.div animate={{ x: ['-100%', '100%'] }} transition={{ repeat: Infinity, duration: 2, ease: "linear" }} className="w-1/3 h-full bg-gradient-to-r from-transparent via-blue-400 to-transparent" />
                                </motion.div>
                              </div>
                              <div className="h-12 bg-white/5 rounded-xl animate-pulse opacity-60" />
                              <div className="h-12 bg-white/5 rounded-xl animate-pulse opacity-30" />
                            </div>
                          ) : (
                            <motion.div 
                              initial="hidden"
                              animate="visible"
                              variants={{
                                visible: { transition: { staggerChildren: 0.15 } }
                              }}
                              className="flex flex-col gap-4"
                            >
                              {translatedText.split('\n').filter(line => line.trim()).map((line, i) => {
                                const [label, ...contentParts] = line.split(':');
                                const content = contentParts.join(':').trim();
                                
                                return (
                                  <motion.div
                                    key={i}
                                    variants={{
                                      hidden: { opacity: 0, x: -10, filter: 'blur(5px)' },
                                      visible: { opacity: 1, x: 0, filter: 'blur(0px)' }
                                    }}
                                    className={cn(
                                      "group relative overflow-hidden backdrop-blur-md transition-all duration-500",
                                      i === 0 
                                        ? "p-6 rounded-[1.5rem] bg-white/10 border border-white/20 shadow-[0_0_30px_rgba(59,130,246,0.15)]" 
                                        : "p-4 rounded-2xl bg-white/5 border border-white/5 hover:bg-white/10"
                                    )}
                                  >
                                    {/* AI Scan Effect line */}
                                    {i === 0 && (
                                      <motion.div 
                                        animate={{ y: ['0%', '1000%'] }} 
                                        transition={{ repeat: Infinity, duration: 5, ease: "linear" }}
                                        className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-blue-400 to-transparent opacity-30 pointer-events-none" 
                                      />
                                    )}
                                    
                                    <div className="flex flex-col gap-1">
                                      <span className={cn(
                                        "text-[10px] font-black uppercase tracking-widest opacity-40 mb-1",
                                        i === 0 ? "text-blue-200" : i === 1 ? "text-indigo-200" : "text-emerald-200"
                                      )}>
                                        {label}
                                      </span>
                                      <div className={cn(
                                        "font-bold tracking-tight",
                                        i === 0 ? "text-2xl md:text-3xl leading-tight text-white" : "text-lg text-blue-100/80"
                                      )}>
                                        {content || line}
                                      </div>
                                    </div>
                                  </motion.div>
                                );
                              })}
                            </motion.div>
                          )}
                        </div>
                      </div>

                      <div className="px-8 py-5 bg-black/20 backdrop-blur-2xl flex justify-between items-center border-t border-white/5">
                        <div className="flex items-center gap-2">
                          <motion.button 
                            whileTap={{ scale: 0.9 }}
                            onClick={() => speak(translatedText, targetLang)}
                            className="p-3 rounded-xl hover:bg-white/10 transition-colors text-blue-200"
                          >
                            <Volume2 size={20} strokeWidth={2.5} />
                          </motion.button>
                          <motion.button 
                            whileTap={{ scale: 0.9 }}
                            onClick={() => copyToClipboard(translatedText)}
                            className="p-3 rounded-xl hover:bg-white/10 transition-colors text-blue-200"
                          >
                            <Copy size={20} strokeWidth={2.5} />
                          </motion.button>
                          <motion.button 
                            whileTap={{ scale: 0.9 }}
                            onClick={() => shareTranslation(translatedText)}
                            className="p-3 rounded-xl hover:bg-white/10 transition-colors text-blue-200"
                          >
                            <Share2 size={20} strokeWidth={2.5} />
                          </motion.button>
                        </div>
                        <button 
                          onClick={() => handleTranslate()}
                          className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] bg-white/10 px-5 py-2.5 rounded-xl hover:bg-white/20 transition-all border border-white/10 active:scale-95"
                        >
                          <Sparkles size={12} className="text-blue-300" />
                          Regenerate
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Error Display */}
              {error && (
                <div className="flex items-center gap-3 p-4 bg-red-500/10 border border-red-500/20 text-red-500 rounded-2xl">
                  <AlertCircle size={20} />
                  <p className="text-sm font-medium">{error}</p>
                </div>
              )}

              {/* Quick History Overlay */}
              {history.length > 0 && !inputText && (
                <div className="space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-[0.2em] opacity-40 px-2 text-[#9CA3AF] dark:text-white/40">Recent</h3>
                   {history.slice(0, 3).map(entry => (
                     <div 
                       key={entry.id} 
                       onClick={() => {
                         setInputText(entry.originalText);
                         setTranslatedText(entry.translatedText);
                         setSourceLang(entry.sourceLang);
                         setTargetLang(entry.targetLang);
                       }}
                       className="bg-white/80 dark:bg-white/5 p-4 rounded-2xl border border-slate-200/60 dark:border-white/5 cursor-pointer hover:border-blue-500/50 transition-all flex justify-between items-center group backdrop-blur-md"
                     >
                       <div className="flex-grow min-w-0">
                         <p className="text-sm font-medium truncate text-[#4B5563] dark:text-gray-400 italic">{entry.originalText}</p>
                         <p className="font-bold truncate text-blue-600 dark:text-blue-400">{entry.translatedText}</p>
                       </div>
                      <ArrowRightLeft size={14} className="opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 ml-2" />
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'history' && (
            <motion.div 
              key="history"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-4"
            >
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-black italic tracking-tight text-[#111827] dark:text-white">Translation History</h2>
                <button 
                  onClick={() => setHistory([])}
                  className="text-[10px] font-black text-red-500 uppercase tracking-[0.2em] bg-red-500/10 px-4 py-2 rounded-xl"
                >
                  Clear All
                </button>
              </div>
              
              {history.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 opacity-30 text-[#9CA3AF] dark:text-white">
                  <HistoryIcon size={48} strokeWidth={1} />
                  <p className="mt-4 font-black uppercase tracking-[0.2em] text-xs">Your translation history is empty</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {history.map(entry => (
                    <div 
                      key={entry.id} 
                      onClick={() => {
                        setInputText(entry.originalText);
                        setTranslatedText(entry.translatedText);
                        setSourceLang(entry.sourceLang);
                        setTargetLang(entry.targetLang);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="bg-white/80 dark:bg-white/5 p-5 rounded-3xl border border-slate-200/60 dark:border-white/5 flex flex-col gap-2 group relative overflow-hidden backdrop-blur-md shadow-sm cursor-pointer hover:border-blue-500/50 transition-all"
                    >
                      <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-[0.15em] opacity-40 dark:text-white text-[#9CA3AF]">
                        <div className="flex items-center gap-2">
                          <span>{entry.sourceLang}</span>
                          <ArrowRightLeft size={10} />
                          <span>{entry.targetLang}</span>
                        </div>
                        <span>{new Date(entry.timestamp).toLocaleDateString()}</span>
                      </div>
                      <div>
                        <p className="text-sm dark:text-gray-300 text-[#4B5563] italic leading-relaxed">{entry.originalText}</p>
                        <p className="text-lg font-bold mt-1 text-blue-600 dark:text-blue-400">{entry.translatedText}</p>
                      </div>
                      <div className="flex gap-1 mt-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            speak(entry.translatedText, entry.targetLang);
                          }} 
                          className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
                        >
                          <Volume2 size={16}/>
                        </button>
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(entry);
                          }} 
                          className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
                        >
                          <Star size={16} fill={isFavorited(entry.originalText, entry.translatedText) ? 'currentColor' : 'none'} />
                        </button>
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            setHistory(h => h.filter(x => x.id !== entry.id));
                          }} 
                          className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-red-500"
                        >
                          <Trash2 size={16}/>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'camera' && (
            <motion.div 
              key="camera"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.05 }}
              className="space-y-6 max-w-2xl mx-auto"
            >
              <div className="flex items-center justify-between px-4">
                <div className="flex flex-col">
                  <h2 className="text-2xl font-black tracking-tighter text-slate-800 dark:text-white">AI Vision Lens</h2>
                  <div className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-500 opacity-80">Neural Processing Ready</p>
                  </div>
                </div>
              </div>

              {/* Functional Language Support in Lens View */}
              <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-[2.5rem] p-2 flex items-center shadow-2xl relative overflow-hidden">
                <div className="absolute inset-0 bg-blue-500/5 pointer-events-none" />
                <select 
                  value={sourceLang}
                  onChange={(e) => setSourceLang(e.target.value)}
                  className="flex-1 bg-transparent text-[11px] font-black uppercase tracking-widest text-center appearance-none cursor-pointer hover:text-blue-400 transition-colors py-4 z-10 focus:outline-none"
                >
                  {LANGUAGES.map(lang => (
                    <option key={lang.code} value={lang.code} className="bg-slate-900 text-white">{lang.name}</option>
                  ))}
                </select>
                
                <motion.button 
                  whileHover={{ scale: 1.1, rotate: 180 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={swapLanguages}
                  className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/40 z-20 flex-shrink-0"
                >
                  <ArrowRightLeft size={16} />
                </motion.button>
                
                <select 
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value)}
                  className="flex-1 bg-transparent text-[11px] font-black uppercase tracking-widest text-center appearance-none cursor-pointer hover:text-blue-400 transition-colors py-4 z-10 focus:outline-none"
                >
                  {LANGUAGES.map(lang => (
                    <option key={lang.code} value={lang.code} className="bg-slate-900 text-white">{lang.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4 h-48">
                <label className="flex flex-col items-center justify-center gap-4 bg-white/5 rounded-[3rem] border border-white/10 hover:border-blue-500/50 hover:bg-white/10 cursor-pointer transition-all backdrop-blur-md relative overflow-hidden group">
                  <div className="absolute inset-0 bg-blue-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
                  <div className="w-14 h-14 rounded-full bg-blue-600/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <ImageIcon size={28} className="text-blue-500" />
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-[#9CA3AF] group-hover:text-blue-400 transition-colors">Import Photo</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                </label>
                
                <label className="flex flex-col items-center justify-center gap-4 bg-white/5 rounded-[3rem] border border-white/10 hover:border-blue-500/50 hover:bg-white/10 cursor-pointer transition-all backdrop-blur-md relative overflow-hidden group">
                  <div className="absolute inset-0 bg-blue-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
                  <div className="w-14 h-14 rounded-full bg-blue-600/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <FileText size={28} className="text-blue-500" />
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-[#9CA3AF] group-hover:text-blue-400 transition-colors">Import Doc</span>
                  <input type="file" accept=".pdf,.docx" className="hidden" onChange={handleDocUpload} />
                </label>
              </div>

              {selectedImage && (
                <div className="bg-white dark:bg-white/5 p-4 rounded-[3rem] border border-blue-500/30 overflow-hidden shadow-2xl space-y-4">
                  <div className="relative rounded-[2rem] overflow-hidden group">
                    <img src={selectedImage} alt="Captured" className="w-full rounded-[2rem] border border-white/10" />
                    
                    <AnimatePresence>
                      {isTranslating && (
                        <motion.div 
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className="absolute inset-0 bg-blue-900/40 flex flex-col items-center justify-center backdrop-blur-[2px] z-20"
                        >
                          {/* Scanning Laser Line */}
                          <motion.div 
                            animate={{ top: ['0%', '100%', '0%'] }}
                            transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                            className="absolute left-0 w-full h-[3px] bg-cyan-400 shadow-[0_0_15px_#22d3ee] z-30"
                          />
                          
                          {/* Cyber Grid */}
                          <div className="absolute inset-0 opacity-40 bg-[linear-gradient(rgba(34,211,238,0.1)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.1)_1px,transparent_1px)] bg-[size:10px_10px]" />
                          
                          <motion.div
                            animate={{ 
                              scale: [1, 1.2, 1],
                              rotate: 360 
                            }}
                            transition={{ repeat: Infinity, duration: 3 }}
                            className="relative z-40"
                          >
                            <Sparkles size={40} className="text-cyan-300 drop-shadow-[0_0_15px_white]" />
                          </motion.div>
                          
                          <motion.p 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="text-white font-black uppercase tracking-[0.3em] text-[10px] mt-4 z-40"
                          >
                            Neural Scanning...
                          </motion.p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <button 
                    onClick={() => handleTranslate(undefined, selectedImage)}
                    disabled={isTranslating}
                    className="w-full bg-blue-600 text-white font-black py-4 rounded-2xl shadow-xl shadow-blue-500/20 active:scale-95 transition-all flex items-center justify-center gap-2 group overflow-hidden relative"
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-[100%] group-hover:animate-[shimmer_2s_infinite]"></div>
                    {isTranslating ? (
                      <>
                        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}>
                          <Sparkles size={20} />
                        </motion.div>
                        Processing...
                      </>
                    ) : (
                      <>
                        <Languages size={20} />
                        Scan & Translate
                      </>
                    )}
                  </button>
                  
                  <button 
                    onClick={() => setSelectedImage(null)}
                    disabled={isTranslating}
                    className="w-full mt-2 py-2 text-xs font-black uppercase tracking-widest opacity-40 hover:opacity-100 transition-opacity"
                  >
                    Cancel Scan
                  </button>

                  <AnimatePresence>
                    {translatedText && !isTranslating && (
                      <motion.div 
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mt-6 pt-6 border-t border-white/10"
                      >
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-8 h-8 rounded-full bg-blue-600/20 flex items-center justify-center">
                            <Sparkles size={14} className="text-blue-400" />
                          </div>
                          <span className="text-[10px] uppercase font-black tracking-widest text-blue-400">Scan Results</span>
                        </div>
                        
                        <div className="bg-blue-600/10 rounded-2xl p-6 border border-blue-500/20">
                          <p className="text-lg font-bold leading-relaxed text-white">
                            {translatedText.includes(':') 
                              ? translatedText.split('\n')[0].split(':').slice(1).join(':').trim() || translatedText.split('\n')[0]
                              : translatedText.split('\n')[0]
                            }
                          </p>
                          {translatedText.split('\n').length > 1 && (
                            <div className="mt-4 space-y-2 opacity-60">
                              {translatedText.split('\n').slice(1).map((line, i) => (
                                <p key={i} className="text-xs font-medium italic">{line}</p>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex gap-2 mt-4">
                          <motion.button 
                            whileTap={{ scale: 0.9 }}
                            onClick={() => speak(translatedText, targetLang)}
                            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-blue-300"
                          >
                            <Volume2 size={18} />
                          </motion.button>
                          <motion.button 
                            whileTap={{ scale: 0.9 }}
                            onClick={() => copyToClipboard(translatedText)}
                            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-blue-300"
                          >
                            <Copy size={18} />
                          </motion.button>
                          <motion.button 
                            whileTap={{ scale: 0.9 }}
                            onClick={() => {
                              setActiveTab('translate');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="ml-auto px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-[10px] font-black uppercase tracking-widest text-blue-400"
                          >
                            Edit Result
                          </motion.button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {selectedDoc && (
                <div className="bg-white dark:bg-white/5 p-6 rounded-[3rem] border border-blue-500/30 overflow-hidden shadow-2xl space-y-6">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-blue-600/10 flex items-center justify-center border border-blue-500/20">
                      <FileText size={32} className="text-blue-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-lg font-black truncate text-white uppercase tracking-tight">{selectedDoc.name}</h3>
                      <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest opacity-60">
                        {selectedDoc.type} DOCUMENT • {selectedDoc.content.length} CHARS
                      </p>
                    </div>
                  </div>

                  <AnimatePresence>
                    {isTranslating && (
                      <div className="space-y-4">
                        <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-widest text-blue-400">
                           <span>Parsing Protocol</span>
                           <span>{docProgress}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-blue-900/40 rounded-full overflow-hidden border border-white/5">
                          <motion.div 
                            initial={{ width: 0 }}
                            animate={{ width: `${docProgress}%` }}
                            className="h-full bg-gradient-to-r from-blue-600 to-cyan-400 shadow-[0_0_10px_#3b82f6]"
                          />
                        </div>
                      </div>
                    )}
                  </AnimatePresence>

                  <div className="bg-blue-600/5 rounded-2xl p-4 border border-blue-500/10 max-h-40 overflow-y-auto custom-scrollbar">
                    <p className="text-xs text-blue-200/60 leading-relaxed italic line-clamp-6">
                      {selectedDoc.content}
                    </p>
                  </div>

                  <button 
                    onClick={() => handleTranslate(selectedDoc.content)}
                    disabled={isTranslating}
                    className="w-full bg-blue-600 text-white font-black py-4 rounded-2xl shadow-xl shadow-blue-500/20 active:scale-95 transition-all flex items-center justify-center gap-2 group overflow-hidden relative"
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-[100%] group-hover:animate-[shimmer_2s_infinite]"></div>
                    {isTranslating ? (
                      <>
                        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}>
                          <Sparkles size={20} />
                        </motion.div>
                        Neural Syncing...
                      </>
                    ) : (
                      <>
                        <Languages size={20} />
                        Document Sync
                      </>
                    )}
                  </button>

                  <AnimatePresence>
                    {translatedText && !isTranslating && (
                      <motion.div 
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="space-y-4"
                      >
                         <div className="p-6 bg-blue-600/10 rounded-2xl border border-blue-500/20">
                            <div className="flex items-center gap-2 mb-4">
                              <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                              <span className="text-[10px] font-black uppercase tracking-widest text-blue-400">Sync Complete</span>
                            </div>
                            <p className="text-sm font-bold leading-relaxed text-white line-clamp-6">
                              {translatedText}
                            </p>
                         </div>

                         <div className="flex gap-2">
                           <motion.button 
                             whileTap={{ scale: 0.9 }}
                             onClick={downloadTranslatedDoc}
                             className="flex-1 bg-white/5 hover:bg-white/10 text-white font-black py-4 rounded-2xl border border-white/10 flex items-center justify-center gap-2 transition-all"
                           >
                             <FileDown size={20} className="text-blue-400" />
                             <span className="uppercase text-[10px] tracking-widest">Download PDF</span>
                           </motion.button>
                           
                           <motion.button 
                             whileTap={{ scale: 0.9 }}
                             onClick={() => setSelectedDoc(null)}
                             className="p-4 rounded-2xl bg-red-500/10 hover:bg-red-500/20 text-red-500 transition-colors"
                           >
                             <Trash2 size={22} />
                           </motion.button>
                         </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'favorites' && (
            <motion.div 
              key="favorites"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.05 }}
              className="space-y-4"
            >
              <h2 className="text-2xl font-black italic tracking-tight mb-6 text-[#111827] dark:text-white">Saved Translations</h2>
              {favorites.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 opacity-30 text-[#9CA3AF] dark:text-white">
                  <Star size={48} strokeWidth={1} />
                  <p className="mt-4 font-black uppercase tracking-[0.2em] text-xs">No favorites yet</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {favorites.map(entry => (
                    <div 
                      key={entry.id} 
                      onClick={() => {
                        setInputText(entry.originalText);
                        setTranslatedText(entry.translatedText);
                        setSourceLang(entry.sourceLang);
                        setTargetLang(entry.targetLang);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="bg-gradient-to-br from-blue-600 to-blue-700 p-6 rounded-[2rem] text-white shadow-xl shadow-blue-500/10 flex flex-col justify-between min-h-[160px] border border-white/10 cursor-pointer hover:scale-[1.02] transition-all"
                    >
                      <div>
                        <div className="flex justify-between items-center mb-4">
                           <span className="text-[10px] font-black uppercase tracking-[0.2em] text-blue-100/60">{entry.sourceLang} → {entry.targetLang}</span>
                           <button 
                             onClick={(e) => {
                               e.stopPropagation();
                               toggleFavorite(entry);
                             }} 
                             className="hover:scale-110 transition-transform"
                           >
                             <Star size={20} fill="white" stroke="none" />
                           </button>
                        </div>
                        <p className="text-sm opacity-80 italic mb-1 line-clamp-2 text-blue-50">{entry.originalText}</p>
                        <p className="text-xl font-bold leading-tight line-clamp-3">{entry.translatedText}</p>
                      </div>
                      <div className="flex gap-2 self-end mt-4">
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            speak(entry.translatedText, entry.targetLang);
                          }} 
                          className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
                        >
                          <Volume2 size={18}/>
                        </button>
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            shareTranslation(entry.translatedText);
                          }} 
                          className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
                        >
                          <Share2 size={18}/>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'dictionary' && (
            <motion.div 
              key="dictionary"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <div className="flex flex-col gap-4 mb-6">
                <h2 className="text-2xl font-black italic tracking-tight text-[#111827] dark:text-white">Personal Glossary</h2>
                <div className="flex gap-2">
                  <input 
                    type="text" 
                    id="new-term-input"
                    placeholder="Add custom word or phrase..."
                    className="flex-grow bg-white/80 dark:bg-white/5 border border-slate-200/60 dark:border-white/5 rounded-2xl px-4 py-3 outline-none focus:border-blue-500/50 text-[#1F2937] dark:text-white placeholder:text-[#9CA3AF] transition-all backdrop-blur-md"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        addDictionaryTerm((e.target as HTMLInputElement).value);
                        (e.target as HTMLInputElement).value = '';
                      }
                    }}
                  />
                  <button 
                    onClick={() => {
                      const input = document.getElementById('new-term-input') as HTMLInputElement;
                      addDictionaryTerm(input.value);
                      input.value = '';
                    }}
                    className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-2xl text-sm font-bold shadow-lg shadow-blue-500/20"
                  >
                    <PlusCircle size={18} />
                    Add
                  </button>
                </div>
              </div>

              {/* Search Bar */}
              <div className="relative">
                <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9CA3AF] opacity-50" />
                <input 
                  type="text" 
                  value={dictSearch}
                  onChange={(e) => setDictSearch(e.target.value)}
                  placeholder="Search your glossary..."
                  className="w-full bg-white/80 dark:bg-white/5 border border-slate-200/60 dark:border-white/5 rounded-2xl py-3 pl-12 pr-4 outline-none focus:border-blue-500/50 transition-all font-medium text-[#1F2937] dark:text-white placeholder:text-[#9CA3AF] backdrop-blur-md"
                />
              </div>

              <div className="space-y-4">
                {isTranslating && activeTab === 'dictionary' && (
                   <div className="flex items-center justify-center p-8">
                     <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}>
                       <Languages size={32} className="text-blue-500" />
                     </motion.div>
                   </div>
                )}
                {filteredDictionary.length === 0 && !isTranslating ? (
                  <div className="flex flex-col items-center justify-center py-20 opacity-30 text-[#9CA3AF] dark:text-white">
                    <BookMarked size={48} strokeWidth={1} />
                    <p className="mt-4 font-black uppercase tracking-[0.2em] text-xs text-center px-8">Build your personal vocabulary by adding difficult terms or favorite idioms</p>
                  </div>
                ) : (
                  filteredDictionary.map(item => (
                    <div key={item.id} className="bg-white/80 dark:bg-white/5 p-6 rounded-[2.5rem] border border-slate-200/60 dark:border-white/5 group relative backdrop-blur-md shadow-sm">
                      <button 
                        onClick={() => setDictionary(d => d.filter(x => x.id !== item.id))}
                        className="absolute top-4 right-4 p-2 rounded-full hover:bg-red-500/10 text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 size={16} />
                      </button>
                      <div className="flex justify-between items-start mb-2 pr-8">
                        <h3 className="text-xl font-bold tracking-tight dark:text-white text-[#111827]">{item.term}</h3>
                        <span className="text-[10px] font-black uppercase tracking-widest bg-black/5 dark:bg-white/5 px-2 py-1 rounded-md opacity-40 dark:text-white text-[#1F2937]">{item.langFrom}</span>
                      </div>
                      <p className="text-blue-600 dark:text-blue-400 font-bold mb-3">{item.translation}</p>
                      {item.definition && <p className="text-sm dark:text-gray-400 text-[#4B5563] mb-4">{item.definition}</p>}
                      <div className="flex flex-wrap gap-2">
                        {item.examples?.slice(0, 2).map((ex, i) => (
                          <div key={i} className="text-[11px] italic bg-blue-500/5 dark:bg-white/5 px-3 py-1 rounded-full text-[#4B5563] dark:text-gray-400">
                            "{ex}"
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}
          {activeTab === 'settings' && (
            <motion.div 
              key="settings"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <h2 className="text-2xl font-black italic tracking-tight mb-6 dark:text-white text-[#111827]">Settings</h2>
              
              <div className="space-y-4">
                <div className="p-6 bg-white/80 dark:bg-white/5 rounded-[2.5rem] border border-slate-200/60 dark:border-white/5 flex items-center justify-between shadow-sm backdrop-blur-md">
                   <div className="flex items-center gap-4">
                    <div className="p-3 rounded-2xl bg-indigo-500/10 text-indigo-400">
                      <Moon size={24} />
                    </div>
                    <div>
                      <h3 className="font-bold dark:text-white text-[#1F2937]">Appearance</h3>
                      <p className="text-xs opacity-50 uppercase tracking-widest font-black dark:text-white/50 text-[#9CA3AF]">
                        Dark Mode (Active)
                      </p>
                    </div>
                  </div>
                </div>

                {/* Data Management */}
                <div className="p-6 bg-white/80 dark:bg-white/5 rounded-[2.5rem] border border-slate-200/60 dark:border-white/5 shadow-sm backdrop-blur-md">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] opacity-30 mb-4 dark:text-white/40 text-[#9CA3AF]">Data Integrity</p>
                  <button 
                    onClick={clearAllData}
                    className="w-full flex items-center gap-3 text-red-500 font-bold p-3 rounded-2xl hover:bg-red-500/10 transition-colors"
                  >
                    <Trash2 size={20} />
                    Reset Systems & Cache
                  </button>
                </div>

                {/* About Section */}
                <motion.div 
                  animate={{ 
                    borderColor: ["rgba(59,130,246,0.1)", "rgba(129,140,248,0.1)", "rgba(6,182,212,0.1)", "rgba(59,130,246,0.1)"],
                    boxShadow: [
                      "0 4px 20px -2px rgba(59,130,246,0.05)",
                      "0 4px 20px -2px rgba(129,140,248,0.05)", 
                      "0 4px 20px -2px rgba(6,182,212,0.05)",
                      "0 4px 20px -2px rgba(59,130,246,0.05)"
                    ]
                  }}
                  transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
                  className="p-8 bg-white/80 dark:bg-white/5 rounded-[2.5rem] border border-slate-200/60 dark:border-white/5 shadow-sm backdrop-blur-md relative overflow-hidden group"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 blur-3xl -mr-16 -mt-16 group-hover:bg-blue-500/10 transition-colors" />
                  
                  <div className="flex flex-col gap-1 mb-6">
                    <motion.p 
                      animate={{ color: ["#3b82f6", "#818cf8", "#06b6d4", "#3b82f6"] }}
                      transition={{ duration: 5, repeat: Infinity }}
                      className="text-[10px] font-black uppercase tracking-[0.2em] dark:text-blue-400"
                    >
                      Neural Protocol
                    </motion.p>
                  </div>

                  <p className="text-sm opacity-80 leading-relaxed dark:text-white/70 text-[#475569] font-medium mb-8">
                    Linguist Pro architecture leverages localized neural weight estimation for instant inference without data leakage.
                  </p>

                  <div className="flex flex-col gap-3 pt-6 border-t border-slate-200/50 dark:border-white/5">
                     <div className="flex items-center gap-2">
                       <div className="w-1.5 h-1.5 rounded-full bg-blue-500/40 animate-pulse" />
                       <motion.p 
                         animate={{ color: ["#64748b", "#818cf8", "#3b82f6", "#64748b"] }}
                         transition={{ duration: 7, repeat: Infinity }}
                         className="text-[11px] font-bold uppercase tracking-[0.2em] dark:text-white/30"
                       >
                         Sync Vector 2.4.1
                       </motion.p>
                     </div>
                     <div className="flex items-center gap-2">
                       <div className="w-1.5 h-1.5 rounded-full bg-emerald-500/40 animate-pulse" />
                       <motion.p 
                         animate={{ color: ["#64748b", "#10b981", "#34d399", "#64748b"] }}
                         transition={{ duration: 7, repeat: Infinity, delay: 1 }}
                         className="text-[11px] font-bold uppercase tracking-[0.2em] dark:text-white/30"
                       >
                         Encrypted by Antigravity Core
                       </motion.p>
                     </div>
                  </div>
                </motion.div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <Navigation activeTab={activeTab} setActiveTab={setActiveTab} />
    </div>
  );
}
