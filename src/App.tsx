/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { GoogleGenAI, Modality } from "@google/genai";
import { 
  Volume2, 
  Play, 
  Square, 
  Loader2, 
  Languages, 
  Settings2,
  History,
  Trash2,
  Download
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

// Prebuilt voices available in Gemini TTS
const VOICES = [
  { id: 'Kore', name: 'Kore (女声 - 温柔)', gender: 'Female' },
  { id: 'Puck', name: 'Puck (男声 - 稳重)', gender: 'Male' },
  { id: 'Charon', name: 'Charon (男声 - 深沉)', gender: 'Male' },
  { id: 'Fenrir', name: 'Fenrir (男声 - 磁性)', gender: 'Male' },
  { id: 'Zephyr', name: 'Zephyr (女声 - 清亮)', gender: 'Female' },
];

interface HistoryItem {
  id: string;
  text: string;
  voice: string;
  timestamp: number;
  audioUrl: string;
}

export default function App() {
  const [text, setText] = useState('');
  const [selectedVoice, setSelectedVoice] = useState('Kore');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const generateSpeech = async () => {
    if (!text.trim()) return;

    setIsGenerating(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: `请用中文朗读：${text}` }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: selectedVoice },
            },
          },
        },
      });

      const part = response.candidates?.[0]?.content?.parts?.[0];
      const base64Audio = part?.inlineData?.data;
      const responseMimeType = part?.inlineData?.mimeType || 'audio/mpeg';

      if (base64Audio) {
        let blob: Blob;
        // If the response is raw PCM, we need to wrap it in a WAV header for the browser to play it
        if (responseMimeType.includes('pcm')) {
          blob = pcmToWavBlob(base64Audio, 24000);
        } else {
          blob = base64ToBlob(base64Audio, responseMimeType);
        }
        
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        
        // Add to history
        const newItem: HistoryItem = {
          id: Date.now().toString(),
          text: text.slice(0, 50) + (text.length > 50 ? '...' : ''),
          voice: selectedVoice,
          timestamp: Date.now(),
          audioUrl: url,
        };
        setHistory(prev => [newItem, ...prev].slice(0, 10));
      }
    } catch (error) {
      console.error("Speech generation failed:", error);
      alert("语音合成失败，请稍后重试。");
    } finally {
      setIsGenerating(false);
    }
  };

  const base64ToUint8Array = (base64: string) => {
    const byteCharacters = atob(base64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    return new Uint8Array(byteNumbers);
  };

  const pcmToWavBlob = (base64Pcm: string, sampleRate: number) => {
    const pcmData = base64ToUint8Array(base64Pcm);
    const wavHeader = new ArrayBuffer(44);
    const view = new DataView(wavHeader);

    const writeString = (offset: number, string: string) => {
      for (let i = 0; i < string.length; i++) {
        view.setUint8(offset + i, string.charCodeAt(i));
      }
    };

    // RIFF identifier
    writeString(0, 'RIFF');
    // file length
    view.setUint32(4, 36 + pcmData.length, true);
    // RIFF type
    writeString(8, 'WAVE');
    // format chunk identifier
    writeString(12, 'fmt ');
    // format chunk length
    view.setUint32(16, 16, true);
    // sample format (1 for PCM)
    view.setUint16(20, 1, true);
    // channel count (1 for mono)
    view.setUint16(22, 1, true);
    // sample rate
    view.setUint32(24, sampleRate, true);
    // byte rate (sample rate * block align)
    view.setUint32(28, sampleRate * 2, true);
    // block align (channel count * bytes per sample)
    view.setUint16(32, 2, true);
    // bits per sample
    view.setUint16(34, 16, true);
    // data chunk identifier
    writeString(36, 'data');
    // data chunk length
    view.setUint32(40, pcmData.length, true);

    return new Blob([wavHeader, pcmData], { type: 'audio/wav' });
  };

  const base64ToBlob = (base64: string, mimeType: string) => {
    const byteArray = base64ToUint8Array(base64);
    return new Blob([byteArray], { type: mimeType });
  };

  const togglePlay = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        audioRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const downloadAudio = (url: string, fileName: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName}.mp3`;
    a.click();
  };

  const clearHistory = () => {
    history.forEach(item => URL.revokeObjectURL(item.audioUrl));
    setHistory([]);
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#202124] font-sans selection:bg-blue-100">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-blue-600 p-2 rounded-lg">
              <Volume2 className="text-white w-5 h-5" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">中文语音合成</h1>
          </div>
          <div className="flex items-center gap-4 text-sm text-gray-500">
            <span className="flex items-center gap-1">
              <Languages className="w-4 h-4" />
              中文 (简体)
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Input Section */}
        <div className="lg:col-span-2 space-y-6">
          <section className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-gray-700 flex items-center gap-2">
                  <Settings2 className="w-4 h-4" />
                  文本输入
                </label>
                <span className="text-xs text-gray-400">
                  {text.length} / 1000 字符
                </span>
              </div>
              
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value.slice(0, 1000))}
                placeholder="在此输入您想要转换为语音的中文文本..."
                className="w-full h-64 p-4 bg-gray-50 rounded-xl border-none focus:ring-2 focus:ring-blue-500 resize-none text-lg leading-relaxed placeholder:text-gray-400 transition-all"
              />

              <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-gray-100">
                <div className="flex-1 min-w-[200px]">
                  <select
                    value={selectedVoice}
                    onChange={(e) => setSelectedVoice(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    {VOICES.map(voice => (
                      <option key={voice.id} value={voice.id}>
                        {voice.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  onClick={generateSpeech}
                  disabled={isGenerating || !text.trim()}
                  className={`flex items-center gap-2 px-8 py-2.5 rounded-full font-medium transition-all ${
                    isGenerating || !text.trim()
                      ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                      : 'bg-blue-600 text-white hover:bg-blue-700 shadow-md hover:shadow-lg active:scale-95'
                  }`}
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      正在合成...
                    </>
                  ) : (
                    <>
                      <Play className="w-5 h-5 fill-current" />
                      立即合成
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Audio Player Section */}
            <AnimatePresence>
              {audioUrl && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="bg-blue-50 border-t border-blue-100 p-6"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <button
                        onClick={togglePlay}
                        className="w-12 h-12 bg-blue-600 rounded-full flex items-center justify-center text-white hover:bg-blue-700 transition-colors shadow-sm"
                      >
                        {isPlaying ? <Square className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-1" />}
                      </button>
                      <div>
                        <p className="text-sm font-medium text-blue-900">语音合成完成</p>
                        <p className="text-xs text-blue-700 opacity-75">点击播放试听效果</p>
                      </div>
                    </div>
                    
                    <button
                      onClick={() => downloadAudio(audioUrl, 'speech')}
                      className="p-2 text-blue-600 hover:bg-blue-100 rounded-lg transition-colors"
                      title="下载音频"
                    >
                      <Download className="w-5 h-5" />
                    </button>
                  </div>
                  
                  <audio
                    ref={audioRef}
                    src={audioUrl}
                    onEnded={() => setIsPlaying(false)}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    className="hidden"
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* Tips */}
          <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 flex gap-3">
            <div className="text-amber-600">
              <Settings2 className="w-5 h-5" />
            </div>
            <div className="text-sm text-amber-800 leading-relaxed">
              <p className="font-medium mb-1">使用技巧：</p>
              <ul className="list-disc list-inside space-y-1 opacity-90">
                <li>输入标点符号（如逗号、句号）可以增加停顿，使语音更自然。</li>
                <li>尝试不同的发音人，以找到最适合您内容的音色。</li>
                <li>单次合成建议不超过 1000 个字符以获得最佳体验。</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Sidebar / History */}
        <div className="space-y-6">
          <section className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 h-full min-h-[400px] flex flex-col">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-semibold flex items-center gap-2">
                <History className="w-5 h-5 text-gray-400" />
                最近记录
              </h2>
              {history.length > 0 && (
                <button
                  onClick={clearHistory}
                  className="text-xs text-red-500 hover:text-red-600 flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  清空
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-2 custom-scrollbar">
              {history.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-gray-400 text-center p-8">
                  <div className="bg-gray-50 p-4 rounded-full mb-4">
                    <History className="w-8 h-8 opacity-20" />
                  </div>
                  <p className="text-sm">暂无历史记录</p>
                  <p className="text-xs mt-1">合成后的语音将显示在这里</p>
                </div>
              ) : (
                history.map((item) => (
                  <motion.div
                    key={item.id}
                    initial={{ x: 20, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    className="p-3 bg-gray-50 rounded-xl border border-transparent hover:border-blue-200 transition-all group"
                  >
                    <p className="text-sm text-gray-700 line-clamp-2 mb-2 leading-snug">
                      {item.text}
                    </p>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-gray-400 bg-white px-2 py-0.5 rounded border border-gray-100">
                        {VOICES.find(v => v.id === item.voice)?.name.split(' ')[0]}
                      </span>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => {
                            setAudioUrl(item.audioUrl);
                            setTimeout(() => audioRef.current?.play(), 100);
                          }}
                          className="p-1.5 text-blue-600 hover:bg-blue-100 rounded-md"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                        </button>
                        <button
                          onClick={() => downloadAudio(item.audioUrl, 'history-speech')}
                          className="p-1.5 text-gray-500 hover:bg-gray-200 rounded-md"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </section>
        </div>
      </main>

      <style dangerouslySetInnerHTML={{ __html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #E5E7EB;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #D1D5DB;
        }
      `}} />
    </div>
  );
}
