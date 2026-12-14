import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Globe,
  Languages,
  MessageSquareText,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { StudentSessionPayload, UILang, VocabularyItem } from '../types';
import { isSpeechSupported, speakEnglish, stopSpeaking } from '../utils/speech';
import { playVocabTap, resolveLessonTheme } from '../utils/soundEffects';
import { SoundControls } from './SoundControls';

interface ReadingRoomProps {
  sessionData: StudentSessionPayload;
  uiLang: UILang;
  onChangeUiLang: (lang: UILang) => void;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  ambientEnabled: boolean;
  onToggleAmbient: () => void;
  onGoToMissions: () => void;
  onAskAIWithPrompt: (
    promptType: 'EXPLAIN_WORD' | 'EXPLAIN_SENTENCE' | 'READING_HINT',
    query: string
  ) => void;
}

export const ReadingRoom: React.FC<ReadingRoomProps> = ({
  sessionData,
  uiLang,
  onChangeUiLang,
  sfxEnabled,
  onToggleSfx,
  ambientEnabled,
  onToggleAmbient,
  onGoToMissions,
  onAskAIWithPrompt,
}) => {
  const { activity, passages, vocabulary } = sessionData;
  // Easy Mode default: read 1 short paragraph at a time!
  const [viewMode, setViewMode] = useState<'single' | 'all'>('single');
  const [activeParaIdx, setActiveParaIdx] = useState(0);
  const [showThai, setShowThai] = useState(false);
  const [activeTab, setActiveTab] = useState<'passage' | 'vocab'>('passage');
  const [selectedVocab, setSelectedVocab] = useState<VocabularyItem | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [slowAudio, setSlowAudio] = useState(false);

  const th = uiLang === 'th';
  const speechOk = isSpeechSupported();
  const lessonTheme = resolveLessonTheme(activity);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  const sortedPassages = useMemo(
    () => [...passages].sort((a, b) => a.paragraphNumber - b.paragraphNumber),
    [passages]
  );

  // Build regex to highlight target vocabulary words interactively inside the English passage
  const vocabRegex = useMemo(() => {
    if (vocabulary.length === 0) return null;
    const escaped = [...vocabulary]
      .sort((a, b) => b.word.length - a.word.length)
      .map((v) => v.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp(`\\b(${escaped.join('|')})\\b`, 'gi');
  }, [vocabulary]);

  const handleToggleSpeak = (id: string, text: string) => {
    if (speakingId === id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    speakEnglish(text, {
      rate: slowAudio ? 0.72 : 0.94,
      onStart: () => setSpeakingId(id),
      onEnd: () => setSpeakingId(null),
    });
  };

  const handleSelectVocab = (v: VocabularyItem | null) => {
    setSelectedVocab(v);
    if (v) {
      playVocabTap(lessonTheme);
    }
  };

  const renderHighlightedEnglish = (text: string) => {
    if (!vocabRegex) return text;
    const parts = text.split(vocabRegex);
    return parts.map((part, idx) => {
      const matched = vocabulary.find(
        (v) => v.word.toLowerCase() === part.toLowerCase()
      );
      if (!matched) {
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      }
      const isSelected = selectedVocab?.vocabId === matched.vocabId;
      return (
        <button
          key={idx}
          type="button"
          data-sfx="none"
          onClick={() => handleSelectVocab(matched)}
          className={`mx-0.5 inline rounded border-b border-dashed px-1.5 py-0.5 font-medium transition-colors cursor-pointer ${
            isSelected
              ? 'border-amber-300 bg-amber-400 text-slate-950'
              : 'border-amber-400/80 bg-amber-400/15 text-amber-200 hover:bg-amber-400/30'
          }`}
        >
          {part}
        </button>
      );
    });
  };

  const displayedPassages =
    viewMode === 'all'
      ? sortedPassages
      : sortedPassages[activeParaIdx]
      ? [sortedPassages[activeParaIdx]]
      : [];

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 border-b border-white/10 pb-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
            <span className="font-medium text-amber-300">{activity.unit}</span>
            <span aria-hidden="true">·</span>
            <span>{th ? 'ห้องอ่านเรื่อง' : 'Reading Room'}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {sortedPassages.length} {th ? 'ย่อหน้า' : 'Paragraphs'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {vocabulary.length} {th ? 'คำศัพท์ช่วยอ่าน' : 'Key Terms'}
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
            {activity.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SoundControls
            uiLang={uiLang}
            sfxEnabled={sfxEnabled}
            onToggleSfx={onToggleSfx}
            ambientEnabled={ambientEnabled}
            onToggleAmbient={onToggleAmbient}
            lessonTheme={lessonTheme}
          />

          {/* UI Language Switch */}
          <div className="glass-well inline-flex items-center gap-1 rounded-lg p-1">
            <Globe className="ml-1.5 h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            <button
              type="button"
              onClick={() => onChangeUiLang('th')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                th ? 'glass-btn-primary' : 'text-slate-300'
              }`}
            >
              ไทย
            </button>
            <button
              type="button"
              onClick={() => onChangeUiLang('en')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                !th ? 'glass-btn-primary' : 'text-slate-300'
              }`}
            >
              EN
            </button>
          </div>

          {/* Segmented Tab: Passage vs Vocabulary Bank */}
          <div className="glass-well flex items-center rounded-lg p-1">
            <button
              type="button"
              onClick={() => setActiveTab('passage')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'passage'
                  ? 'glass-btn-primary'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {th ? 'อ่านเนื้อเรื่อง' : 'Reading Passage'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('vocab')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'vocab'
                  ? 'glass-btn-primary'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {th ? `คลังคำศัพท์ (${vocabulary.length})` : `Vocabulary (${vocabulary.length})`}
            </button>
          </div>

          {activeTab === 'passage' && (
            <>
              <button
                type="button"
                onClick={() => setViewMode(viewMode === 'single' ? 'all' : 'single')}
                className="glass-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-100 whitespace-nowrap cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span>
                  {viewMode === 'single'
                    ? th
                      ? 'ดูเรื่องทั้งหมด'
                      : 'Full Story'
                    : th
                    ? 'อ่านทีละย่อหน้า'
                    : 'One Paragraph'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setShowThai((v) => !v)}
                className={`glass-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  showThai ? 'border-amber-400/60 text-amber-300' : 'text-slate-100'
                }`}
              >
                <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {showThai
                    ? th
                      ? 'ซ่อนคำแปลไทย'
                      : 'Hide Thai'
                    : th
                    ? 'ดูคำแปลภาษาไทย'
                    : 'Thai Translation'}
                </span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              onGoToMissions();
            }}
            className="glass-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <span>{th ? 'ไปทำด่านภารกิจ' : 'Go to Missions'}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      {activeTab === 'passage' ? (
        <div className="mt-7 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            {/* Helper bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>
                {th
                  ? 'แตะคำศัพท์สีเหลืองในเนื้อเรื่องเพื่อดูคำแปลภาษาไทยทันที หรือกดฟังเสียงอ่านภาษาอังกฤษได้ซ้ำ'
                  : 'Tap any highlighted word inside the passage for instant Thai meaning, or listen to English audio.'}
              </span>
              {speechOk && (
                <button
                  type="button"
                  onClick={() => setSlowAudio((s) => !s)}
                  className={`glass-btn rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    slowAudio ? 'border-amber-400/60 text-amber-300' : 'text-slate-200'
                  }`}
                >
                  {th
                    ? slowAudio
                      ? 'ความเร็วเสียง: ช้า (0.7x)'
                      : 'ความเร็วเสียง: ปกติ (0.9x)'
                    : slowAudio
                    ? 'Speed: Slow (0.7x)'
                    : 'Speed: Normal (0.9x)'}
                </button>
              )}
            </div>

            {displayedPassages.map((p) => {
              const paraVocab = vocabulary.filter(
                (v) =>
                  v.paragraphRef === p.paragraphNumber ||
                  p.englishText.toLowerCase().includes(v.word.toLowerCase())
              );
              const isSpeakingThis = speakingId === p.passageId;
              return (
                <article
                  key={p.passageId}
                  className="glass-panel rounded-2xl p-6 sm:p-7"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-mono text-xs font-semibold text-amber-300 tabular-nums">
                      {th
                        ? `ย่อหน้าที่ ${p.paragraphNumber} จาก ${sortedPassages.length}`
                        : `Paragraph ${p.paragraphNumber} of ${sortedPassages.length}`}
                    </h2>

                    <div className="flex flex-wrap items-center gap-3">
                      {speechOk && (
                        <button
                          type="button"
                          onClick={() => handleToggleSpeak(p.passageId, p.englishText)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                            isSpeakingThis
                              ? 'glass-btn-primary'
                              : 'glass-btn text-amber-300'
                          }`}
                        >
                          {isSpeakingThis ? (
                            <>
                              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                              <span>{th ? 'หยุดเสียง' : 'Stop'}</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{th ? 'ฟังเสียงอ่าน' : 'Listen'}</span>
                            </>
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          onAskAIWithPrompt(
                            'EXPLAIN_SENTENCE',
                            th
                              ? `ช่วยอธิบายใจความสำคัญและไวยากรณ์ของย่อหน้าที่ ${p.paragraphNumber} เป็นภาษาไทยง่าย ๆ: "${p.englishText}"`
                              : `Please explain the key ideas and grammar of Paragraph ${p.paragraphNumber}: "${p.englishText}"`
                          )
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200 hover:text-amber-300 transition-colors cursor-pointer"
                      >
                        <MessageSquareText className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                        <span>{th ? 'ให้ AI ช่วยอธิบาย' : 'Ask AI to Explain'}</span>
                      </button>
                    </div>
                  </div>

                  <p className="mt-4 text-base leading-relaxed text-slate-100 sm:text-lg">
                    {renderHighlightedEnglish(p.englishText)}
                  </p>

                  {/* Quick Tap Vocabulary Strip directly under the paragraph */}
                  {paraVocab.length > 0 && (
                    <div className="mt-5 border-t border-white/10 pt-4">
                      <p className="text-xs font-medium text-slate-300">
                        {th
                          ? 'แตะคำศัพท์เพื่อเรียนรู้ความหมายทันที:'
                          : 'Tap vocabulary to inspect meaning:'}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {paraVocab.map((v) => {
                          const active = selectedVocab?.vocabId === v.vocabId;
                          return (
                            <button
                              key={v.vocabId}
                              type="button"
                              data-sfx="none"
                              onClick={() => handleSelectVocab(active ? null : v)}
                              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'glass-btn-primary font-semibold'
                                  : 'glass-btn text-slate-100'
                              }`}
                            >
                              {v.word} = {v.thaiMeaning}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Instant Inline Vocab Popover Card when tapped */}
                  {selectedVocab && (
                    <div className="glass-well mt-4 rounded-xl border-amber-400/45 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-lg font-bold text-white">
                              {selectedVocab.word}
                            </span>
                            <span className="text-xs text-slate-300">
                              ({selectedVocab.partOfSpeech})
                            </span>
                            <span className="text-sm font-semibold text-amber-300">
                              = {selectedVocab.thaiMeaning}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-200">
                            {selectedVocab.englishMeaning}
                          </p>
                          <p className="mt-1.5 text-xs italic text-slate-300">
                            “{selectedVocab.exampleSentence}”
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {speechOk && (
                            <button
                              type="button"
                              onClick={() =>
                                handleToggleSpeak(
                                  `v-${selectedVocab.vocabId}`,
                                  `${selectedVocab.word}. ${selectedVocab.exampleSentence}`
                                )
                              }
                              aria-label="Listen to vocabulary word"
                              className="glass-btn rounded-lg p-1.5 text-amber-300 cursor-pointer"
                            >
                              <Volume2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedVocab(null)}
                            aria-label="Close vocabulary helper"
                            className="rounded-lg p-1.5 text-slate-300 hover:text-white cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {showThai && (
                    <div className="mt-5 border-t border-white/10 pt-4">
                      <p className="text-xs font-semibold text-amber-300">
                        {th ? 'คำแปลภาษาไทย' : 'Thai Translation'}
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
                        {p.thaiText}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}

            {viewMode === 'single' && sortedPassages.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  disabled={activeParaIdx === 0}
                  onClick={() => {
                    stopSpeaking();
                    setActiveParaIdx((i) => Math.max(0, i - 1));
                  }}
                  className="glass-btn inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-semibold text-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>{th ? 'ย่อหน้าก่อนหน้า' : 'Previous Paragraph'}</span>
                </button>

                <span className="font-mono text-xs text-slate-300 tabular-nums">
                  {activeParaIdx + 1} / {sortedPassages.length}
                </span>

                {activeParaIdx < sortedPassages.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      stopSpeaking();
                      setActiveParaIdx((i) => Math.min(sortedPassages.length - 1, i + 1));
                    }}
                    className="glass-btn-primary inline-flex items-center gap-1.5 rounded-lg px-5 py-2.5 text-xs font-semibold cursor-pointer"
                  >
                    <span>{th ? 'อ่านจบแล้ว → ย่อหน้าถัดไป' : 'Next Paragraph'}</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      stopSpeaking();
                      onGoToMissions();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/50 bg-emerald-400 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-300 transition-colors cursor-pointer"
                  >
                    <span>{th ? 'อ่านครบแล้ว → ไปทำภารกิจ' : 'Done Reading → Start Missions'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Right Sidebar: Quick Vocab Index */}
          <aside className="space-y-6 lg:col-span-4">
            <div className="glass-panel rounded-2xl p-6">
              <h3 className="font-display text-base font-semibold text-white">
                {th
                  ? `คำศัพท์ทั้งหมดในเรื่อง (${vocabulary.length})`
                  : `Case Vocabulary (${vocabulary.length})`}
              </h3>
              <p className="mt-1 text-xs text-slate-300">
                {th
                  ? 'แตะคำศัพท์เพื่อดูตัวอย่างประโยคและกดฟังเสียง'
                  : 'Tap any word to view example sentence and pronunciation.'}
              </p>
              <ul className="mt-3 divide-y divide-white/10">
                {vocabulary.map((v) => (
                  <li key={v.vocabId}>
                    <button
                      type="button"
                      data-sfx="none"
                      onClick={() => handleSelectVocab(v)}
                      className={`flex w-full items-center justify-between py-2.5 text-left text-sm transition-colors cursor-pointer ${
                        selectedVocab?.vocabId === v.vocabId
                          ? 'text-amber-300 font-semibold'
                          : 'text-slate-100 hover:text-amber-300'
                      }`}
                    >
                      <span>{v.word}</span>
                      <span className="text-xs text-slate-300">{v.thaiMeaning}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      ) : (
        /* Dedicated Vocabulary Bank Tab */
        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {vocabulary.map((v) => (
            <div
              key={v.vocabId}
              className="glass-card flex flex-col justify-between rounded-xl p-5"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>{v.partOfSpeech}</span>
                  <span>
                    {th ? `ย่อหน้าที่ ${v.paragraphRef}` : `Paragraph ${v.paragraphRef}`}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <h3 className="font-display text-xl font-bold text-white">
                    {v.word}
                  </h3>
                  {speechOk && (
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleSpeak(`bank-${v.vocabId}`, `${v.word}. ${v.exampleSentence}`)
                      }
                      aria-label={`Listen to ${v.word}`}
                      className="glass-btn rounded-lg p-2 text-amber-300 cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="mt-1 text-sm font-medium text-amber-300">
                  {v.thaiMeaning}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-slate-200">
                  {v.englishMeaning}
                </p>
                <p className="mt-3 text-xs italic text-slate-300">
                  “{v.exampleSentence}”
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onAskAIWithPrompt(
                    'EXPLAIN_WORD',
                    th
                      ? `ช่วยอธิบายคำว่า "${v.word}" และยกตัวอย่างประโยคภาษาอังกฤษสั้น ๆ พร้อมคำแปลภาษาไทย`
                      : `Give me an extra example and tips for using "${v.word}".`
                  )
                }
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{th ? 'ให้ AI ยกตัวอย่างเพิ่ม' : 'Ask AI for examples'}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </main>
  );
};
