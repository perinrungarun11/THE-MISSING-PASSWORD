import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, HelpCircle, Languages, Loader2, Send, Sparkles, X } from 'lucide-react';
import { api } from '../api';
import type { StudentSessionPayload, UILang } from '../types';

export type AIPromptMode =
  | 'EXPLAIN_WORD'
  | 'EXPLAIN_SENTENCE'
  | 'READING_HINT'
  | 'PRACTICE_QUESTION'
  | 'TRANSLATE_QUESTION'
  | 'CHAT';

interface AITutorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  uiLang: UILang;
  sessionData: StudentSessionPayload;
  onSessionUpdate: (updated: StudentSessionPayload) => void;
  initialQuery?: string;
  initialMode?: AIPromptMode;
  questionContext?: string;
}

interface ChatEntry {
  id: string;
  role: 'student' | 'tutor';
  text: string;
  usedFallback?: boolean;
}

export const AITutorDrawer: React.FC<AITutorDrawerProps> = ({
  isOpen,
  onClose,
  uiLang,
  sessionData,
  onSessionUpdate,
  initialQuery = '',
  initialMode = 'CHAT',
  questionContext,
}) => {
  const th = uiLang === 'th';
  const [promptType, setPromptType] = useState<AIPromptMode>(initialMode);
  const [input, setInput] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: 'welcome',
      role: 'tutor',
      text: th
        ? `สวัสดีครับนักสืบ! ฉันคือผู้ช่วยอ่านภาษาอังกฤษประจำบทเรียน "${sessionData.activity.title}" สามารถถามคำศัพท์ แปลและอธิบายโจทย์ หรือให้ช่วยชี้เบาะแสในย่อหน้าได้ทันที (ฉันจะช่วยอธิบายโดยไม่เฉลยคำตอบตรง ๆ นะ!)`
        : `Hello Detective! I am your Reading Assistant for "${sessionData.activity.title}". Ask me to explain a vocabulary word, break down an English sentence, point you to the right paragraph, or create an extra practice question.`,
    },
  ]);

  const lastAutoSentRef = useRef<string>('');

  const remaining = Math.max(
    0,
    sessionData.aiQuotaLimit - sessionData.session.aiRequestsUsed
  );

  const handleSend = async (customText?: string, customMode?: AIPromptMode) => {
    const query = (customText ?? input).trim();
    const modeToUse = customMode ?? promptType;
    if (!query || loading) return;

    setError(null);
    const userMsg: ChatEntry = { id: `${Date.now()}-u`, role: 'student', text: query };
    setMessages((prev) => [...prev, userMsg]);
    if (!customText) setInput('');
    setLoading(true);

    try {
      const res = await api.askAI({
        sessionId: sessionData.session.sessionId,
        promptType: modeToUse,
        userQuery: query,
        questionContext,
        uiLang,
      });
      onSessionUpdate(res.payload);
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-t`,
          role: 'tutor',
          text: res.reply,
          usedFallback: res.usedFallback,
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : th
          ? 'ไม่สามารถเชื่อมต่อผู้ช่วย AI ได้ในขณะนี้'
          : 'Unable to reach AI Tutor.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialMode) setPromptType(initialMode);
    if (initialQuery) setInput(initialQuery);

    // Automatically trigger translation/explanation when opened via "แปล/อธิบายโจทย์"
    if (
      isOpen &&
      initialMode === 'TRANSLATE_QUESTION' &&
      initialQuery.trim() &&
      remaining > 0
    ) {
      const signature = `${initialMode}::${initialQuery}`;
      if (lastAutoSentRef.current !== signature) {
        lastAutoSentRef.current = signature;
        setInput('');
        void handleSend(initialQuery, 'TRANSLATE_QUESTION');
      }
    }
  }, [isOpen, initialQuery, initialMode]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-md">
      <div
        className="glass-panel flex h-full w-full max-w-md flex-col border-y-0 border-r-0 shadow-2xl"
        role="dialog"
        aria-label={th ? 'ผู้ช่วยอ่านภาษาอังกฤษ AI' : 'AI Reading Assistant'}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.04] px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-slate-100">
                {th ? 'ผู้ช่วย AI อ่านภาษาอังกฤษ' : 'AI Reading Assistant'}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-300 tabular-nums">
              {th
                ? `เหลือสิทธิ์ถามอีก ${remaining} / ${sessionData.aiQuotaLimit} ครั้ง`
                : `${remaining} of ${sessionData.aiQuotaLimit} queries remaining · Passage-grounded tutor`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={th ? 'ปิดผู้ช่วย AI' : 'Close AI Tutor'}
            className="glass-btn rounded-lg p-2 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Selector */}
        <div className="border-b border-white/10 px-5 py-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                {
                  id: 'TRANSLATE_QUESTION',
                  label: th ? 'อธิบายโจทย์' : 'Explain Question',
                },
                {
                  id: 'EXPLAIN_WORD',
                  label: th ? 'ถามคำศัพท์' : 'Explain Word',
                },
                {
                  id: 'EXPLAIN_SENTENCE',
                  label: th ? 'อธิบายประโยค' : 'Explain Sentence',
                },
                {
                  id: 'READING_HINT',
                  label: th ? 'หาเบาะแส' : 'Paragraph Clue',
                },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPromptType(m.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  promptType === m.id
                    ? 'glass-btn-primary font-semibold'
                    : 'glass-btn text-slate-200 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loading || remaining === 0}
              onClick={() =>
                handleSend(
                  questionContext
                    ? th
                      ? `ช่วยบอกว่าควรอ่านย่อหน้าไหนเพื่อหาคำตอบของคำถามนี้: "${questionContext}"`
                      : `Which paragraph should I re-read to investigate: "${questionContext}"?`
                    : th
                    ? 'ช่วยสรุปใจความสำคัญของย่อหน้าแรกแบบเข้าใจง่าย'
                    : 'Summarize the main clue in Paragraph 1 without spoiling answers.',
                  'READING_HINT'
                )
              }
              className="inline-flex items-center gap-1.5 text-xs text-amber-300 hover:text-amber-200 disabled:opacity-40 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{th ? 'แนะนำย่อหน้าที่ควรอ่านซ้ำ' : 'Suggest paragraph'}</span>
            </button>
            <span className="text-slate-500">·</span>
            <button
              type="button"
              disabled={loading || remaining === 0}
              onClick={() =>
                handleSend(
                  th
                    ? 'ช่วยสร้างคำถามฝึกอ่านเพิ่มเติม 1 ข้อจากเนื้อเรื่องนี้ พร้อมคำแนะนำ'
                    : 'Create one extra reading comprehension practice question from the story with no spoilers.',
                  'PRACTICE_QUESTION'
                )
              }
              className="inline-flex items-center gap-1.5 text-xs text-amber-300 hover:text-amber-200 disabled:opacity-40 cursor-pointer"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{th ? 'ขอโจทย์ฝึกเพิ่ม' : 'Extra practice Q'}</span>
            </button>
            {questionContext && (
              <>
                <span className="text-slate-500">·</span>
                <button
                  type="button"
                  disabled={loading || remaining === 0}
                  onClick={() =>
                    handleSend(questionContext, 'TRANSLATE_QUESTION')
                  }
                  className="inline-flex items-center gap-1.5 text-xs text-amber-300 hover:text-amber-200 disabled:opacity-40 cursor-pointer"
                >
                  <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{th ? 'อธิบายโจทย์ข้อนี้' : 'Explain current Q'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Chat Messages */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-xl px-4 py-3 text-sm leading-relaxed ${
                msg.role === 'student'
                  ? 'ml-8 bg-amber-500/15 border border-amber-400/35 text-amber-50 backdrop-blur-md'
                  : 'glass-well mr-4 text-slate-100'
              }`}
            >
              <div className="mb-1 text-[11px] font-medium text-slate-400">
                {msg.role === 'student'
                  ? th
                    ? 'คุณ'
                    : 'You'
                  : msg.usedFallback
                  ? th
                    ? 'คู่มือช่วยอ่าน (Offline Guide)'
                    : 'Reading Guide (Offline Fallback)'
                  : th
                  ? 'ผู้ช่วย AI'
                  : 'AI Reading Tutor'}
              </div>
              <div className="whitespace-pre-wrap">{msg.text}</div>
            </div>
          ))}
          {loading && (
            <div className="glass-well mr-4 flex items-center gap-2 rounded-xl px-4 py-3 text-xs text-slate-200">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
              <span>
                {th ? 'กำลังอ่านเนื้อเรื่องและเตรียมคำอธิบาย...' : 'Reviewing the reading passage...'}
              </span>
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-100">
              {error}
            </div>
          )}
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="border-t border-white/10 bg-white/[0.04] p-4"
        >
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={remaining === 0 || loading}
              placeholder={
                remaining === 0
                  ? th
                    ? 'ใช้โควต้าถาม AI ครบแล้วในคาบนี้'
                    : 'AI quota reached for this session'
                  : th
                  ? 'พิมพ์คำศัพท์ ประโยค หรือคำถามที่อยากให้ช่วยอธิบาย...'
                  : 'Ask about a word, sentence, or clue...'
              }
              className="glass-input flex-1 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading || remaining === 0}
              aria-label={th ? 'ส่งคำถาม' : 'Send question to AI Tutor'}
              className="glass-btn-primary inline-flex items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-40 cursor-pointer"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
