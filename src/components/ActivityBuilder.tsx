import React, { useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import type {
  ActivityStatus,
  AnswerKey,
  FullActivityRecord,
  LessonSoundTheme,
  Mission,
  MissionType,
  Passage,
  Question,
  QuestionType,
  UILang,
  VocabularyItem,
} from '../types';
import { COVER_PRESETS } from '../utils/imageUpload';
import { CoverImagePicker } from './CoverImagePicker';

interface ActivityBuilderProps {
  uiLang?: UILang;
  initialRecord?: FullActivityRecord | null;
  onSave: (record: FullActivityRecord) => Promise<void>;
  onCancel: () => void;
}

function makeEmptyRecord(): FullActivityRecord {
  const id = `ACT-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const now = new Date().toISOString();
  const missionTypes: { title: string; type: MissionType }[] = [
    { title: 'Vocabulary Hunt', type: 'VOCABULARY' },
    { title: 'Main Idea Detective', type: 'MAIN_IDEA' },
    { title: 'Truth or Hoax?', type: 'TRUE_FALSE' },
    { title: 'Evidence Hunter', type: 'EVIDENCE_HUNT' },
    { title: 'Timeline Puzzle', type: 'TIMELINE' },
  ];

  const missions: Mission[] = missionTypes.map((m, idx) => ({
    missionId: `${id}-M0${idx + 1}`,
    activityId: id,
    missionTitle: m.title,
    missionType: m.type,
    order: idx + 1,
    passScore: 10,
    secretCode: String((idx + 2) % 10),
    description: `Stage ${idx + 1} investigative task.`,
  }));

  return {
    activity: {
      activityId: id,
      title: 'New Reading Mystery',
      unit: 'Unit 15',
      level: 'M.5',
      missionCode: `CASE${Math.floor(10 + Math.random() * 89)}`,
      timeLimit: 35,
      finalPassword: '23456',
      status: 'Draft',
      sequentialMissions: true,
      caseNumber: 'CASE FILE NO. 015',
      briefingSummary: 'Investigate the reading evidence and unlock the final cipher.',
      objective: 'Complete all 5 missions to reveal the secret code.',
      coverImage: COVER_PRESETS[0].url,
      soundTheme: 'mystery',
      createdAt: now,
      updatedAt: now,
    },
    passages: [
      {
        passageId: `${id}-P1`,
        activityId: id,
        paragraphNumber: 1,
        englishText: 'Write Paragraph 1 of your English reading passage here.',
        thaiText: 'เขียนคำแปลภาษาไทยสำหรับย่อหน้าที่ 1 ที่นี่',
      },
    ],
    vocabulary: [
      {
        vocabId: `${id}-V1`,
        activityId: id,
        word: 'evidence',
        partOfSpeech: 'noun',
        englishMeaning: 'Facts or signs that help prove something is true.',
        thaiMeaning: 'หลักฐาน',
        exampleSentence: 'The detective examined the evidence carefully.',
        paragraphRef: 1,
      },
    ],
    missions,
    questions: [
      {
        questionId: `${id}-Q1`,
        missionId: missions[0].missionId,
        questionType: 'MULTIPLE_CHOICE',
        questionText: 'What does "evidence" mean?',
        options: [
          'Facts that prove something',
          'A fictional rumor',
          'A locked door',
          'A weather report',
        ],
        points: 10,
        maxAttempts: 3,
        hint1: 'Think about what detectives collect.',
        hint2: 'Check Paragraph 1.',
        hint3: 'It means หลักฐาน.',
        paragraphRef: 1,
      },
    ],
    answerKeys: [
      {
        questionId: `${id}-Q1`,
        correctAnswer: 'Facts that prove something',
        acceptedAnswers: ['Facts that prove something'],
        explanation: 'Evidence refers to facts or information showing whether something is true.',
      },
    ],
  };
}

export const ActivityBuilder: React.FC<ActivityBuilderProps> = ({
  uiLang = 'th',
  initialRecord,
  onSave,
  onCancel,
}) => {
  const [record, setRecord] = useState<FullActivityRecord>(() =>
    initialRecord ? JSON.parse(JSON.stringify(initialRecord)) : makeEmptyRecord()
  );
  const [section, setSection] = useState<'info' | 'passages' | 'vocab' | 'missions'>('info');
  const [selectedMissionId, setSelectedMissionId] = useState<string>(
    record.missions[0]?.missionId || ''
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateActivityField = <K extends keyof FullActivityRecord['activity']>(
    field: K,
    value: FullActivityRecord['activity'][K]
  ) => {
    setRecord((prev) => ({
      ...prev,
      activity: { ...prev.activity, [field]: value },
    }));
  };

  // Passage helpers
  const addParagraph = () => {
    const nextNum = record.passages.length + 1;
    const newP: Passage = {
      passageId: `${record.activity.activityId}-P${Date.now()}`,
      activityId: record.activity.activityId,
      paragraphNumber: nextNum,
      englishText: '',
      thaiText: '',
    };
    setRecord((prev) => ({ ...prev, passages: [...prev.passages, newP] }));
  };

  const updateParagraph = (idx: number, field: 'englishText' | 'thaiText', val: string) => {
    setRecord((prev) => {
      const copy = [...prev.passages];
      copy[idx] = { ...copy[idx], [field]: val };
      return { ...prev, passages: copy };
    });
  };

  const removeParagraph = (idx: number) => {
    setRecord((prev) => ({
      ...prev,
      passages: prev.passages
        .filter((_, i) => i !== idx)
        .map((p, i) => ({ ...p, paragraphNumber: i + 1 })),
    }));
  };

  // Vocabulary helpers
  const addVocab = () => {
    const newV: VocabularyItem = {
      vocabId: `${record.activity.activityId}-V${Date.now()}`,
      activityId: record.activity.activityId,
      word: '',
      partOfSpeech: 'noun',
      englishMeaning: '',
      thaiMeaning: '',
      exampleSentence: '',
      paragraphRef: 1,
    };
    setRecord((prev) => ({ ...prev, vocabulary: [...prev.vocabulary, newV] }));
  };

  const updateVocab = <K extends keyof VocabularyItem>(
    idx: number,
    field: K,
    val: VocabularyItem[K]
  ) => {
    setRecord((prev) => {
      const copy = [...prev.vocabulary];
      copy[idx] = { ...copy[idx], [field]: val };
      return { ...prev, vocabulary: copy };
    });
  };

  const removeVocab = (idx: number) => {
    setRecord((prev) => ({
      ...prev,
      vocabulary: prev.vocabulary.filter((_, i) => i !== idx),
    }));
  };

  // Question & AnswerKey helpers
  const addQuestionToMission = (missionId: string) => {
    const qId = `${record.activity.activityId}-Q${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const newQ: Question = {
      questionId: qId,
      missionId,
      questionType: 'MULTIPLE_CHOICE',
      questionText: 'New question prompt',
      options: ['Option A', 'Option B', 'Option C', 'Option D'],
      points: 10,
      maxAttempts: 3,
      hint1: 'General clue',
      hint2: 'Check Paragraph 1',
      hint3: 'Look at the main verb or noun',
      paragraphRef: 1,
    };
    const newK: AnswerKey = {
      questionId: qId,
      correctAnswer: 'Option A',
      acceptedAnswers: ['Option A'],
      explanation: 'Explain why Option A is supported by the text.',
    };
    setRecord((prev) => ({
      ...prev,
      questions: [...prev.questions, newQ],
      answerKeys: [...prev.answerKeys, newK],
    }));
  };

  const updateQuestion = <K extends keyof Question>(
    qId: string,
    field: K,
    val: Question[K]
  ) => {
    setRecord((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.questionId === qId ? { ...q, [field]: val } : q
      ),
    }));
  };

  const updateAnswerKey = <K extends keyof AnswerKey>(
    qId: string,
    field: K,
    val: AnswerKey[K]
  ) => {
    setRecord((prev) => ({
      ...prev,
      answerKeys: prev.answerKeys.map((k) =>
        k.questionId === qId ? { ...k, [field]: val } : k
      ),
    }));
  };

  const removeQuestion = (qId: string) => {
    setRecord((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => q.questionId !== qId),
      answerKeys: prev.answerKeys.filter((k) => k.questionId !== qId),
    }));
  };

  const handleSave = async (statusOverride?: ActivityStatus) => {
    const trimmedTitle = record.activity.title.trim();
    const normalizedCode = record.activity.missionCode.trim().toUpperCase();
    if (!trimmedTitle) {
      setError('Please enter an Activity Title before saving.');
      setSection('info');
      return;
    }
    if (!normalizedCode) {
      setError('Please enter a Mission Join Code before saving.');
      setSection('info');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const payload: FullActivityRecord = {
        ...record,
        activity: {
          ...record.activity,
          title: trimmedTitle,
          missionCode: normalizedCode,
          status: statusOverride || record.activity.status,
          finalPassword:
            record.missions
              .slice()
              .sort((a, b) => a.order - b.order)
              .map((m) => m.secretCode)
              .join('') || record.activity.finalPassword,
          updatedAt: new Date().toISOString(),
        },
      };
      await onSave(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save activity.');
    } finally {
      setSaving(false);
    }
  };

  const activeMission = record.missions.find((m) => m.missionId === selectedMissionId);
  const missionQuestions = record.questions.filter(
    (q) => q.missionId === selectedMissionId
  );

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-mono text-xs text-amber-400">
            {record.activity.activityId} · ACTIVITY BUILDER
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold text-slate-100">
            {record.activity.title || 'Untitled Unit'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="glass-btn rounded-lg px-4 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('Draft')}
            className="glass-btn rounded-lg px-4 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            Save Draft
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('Published')}
            className="glass-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{saving ? 'Saving...' : 'Publish Activity'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-400/45 bg-red-500/12 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Builder Section Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'info', label: '1. Unit Info & Cipher' },
            { id: 'passages', label: `2. Passages (${record.passages.length})` },
            { id: 'vocab', label: `3. Vocabulary (${record.vocabulary.length})` },
            { id: 'missions', label: `4. Missions & Keys (${record.questions.length} Qs)` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              section === tab.id
                ? 'glass-btn-primary'
                : 'glass-btn text-slate-300 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SECTION 1: UNIT INFO */}
      {section === 'info' && (
        <div className="glass-panel grid grid-cols-1 gap-5 rounded-2xl p-6 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-300">Activity Title</label>
            <input
              type="text"
              value={record.activity.title}
              onChange={(e) => updateActivityField('title', e.target.value)}
              className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300">Unit Name</label>
            <input
              type="text"
              value={record.activity.unit}
              onChange={(e) => updateActivityField('unit', e.target.value)}
              className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300">Grade Level</label>
            <input
              type="text"
              value={record.activity.level}
              onChange={(e) => updateActivityField('level', e.target.value)}
              className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300">
              Student Join Mission Code
            </label>
            <input
              type="text"
              value={record.activity.missionCode}
              onChange={(e) => updateActivityField('missionCode', e.target.value.toUpperCase())}
              className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 font-mono text-sm text-amber-300"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300">
              Time Limit (Minutes)
            </label>
            <input
              type="number"
              min={5}
              max={180}
              value={record.activity.timeLimit}
              onChange={(e) => updateActivityField('timeLimit', Number(e.target.value) || 30)}
              className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 font-mono text-sm text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300">
              Mission Progression Mode
            </label>
            <select
              value={record.activity.sequentialMissions ? 'seq' : 'free'}
              onChange={(e) =>
                updateActivityField('sequentialMissions', e.target.value === 'seq')
              }
              className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-slate-100"
            >
              <option value="seq">Sequential (Unlock 1 → 5 in order)</option>
              <option value="free">Open Access (Any mission anytime)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-300">
              Lesson Sound Theme
            </label>
            <select
              value={record.activity.soundTheme || 'mystery'}
              onChange={(e) =>
                updateActivityField('soundTheme', e.target.value as LessonSoundTheme)
              }
              className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-slate-100"
            >
              <option value="mystery">Mystery & Library (ธีมนักสืบ & ห้องสมุดปริศนา)</option>
              <option value="lighthouse">Lighthouse & Lake Waves (ธีมประภาคาร & คลื่นทะเลสาบ)</option>
              <option value="adventure">Adventure & Crystal (ธีมผจญภัย & คริสตัล)</option>
              <option value="cyber">Cipher & Digital Vault (ธีมรหัสลับ & ตู้เซฟดิจิทัล)</option>
            </select>
          </div>
          <div className="sm:col-span-2 border-t border-white/10 pt-4">
            <CoverImagePicker
              value={record.activity.coverImage}
              onChange={(url) => updateActivityField('coverImage', url)}
              uiLang={uiLang}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-300">
              Case Briefing Summary
            </label>
            <textarea
              rows={2}
              value={record.activity.briefingSummary}
              onChange={(e) => updateActivityField('briefingSummary', e.target.value)}
              className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-slate-100"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-300">
              Mission Objective
            </label>
            <textarea
              rows={2}
              value={record.activity.objective}
              onChange={(e) => updateActivityField('objective', e.target.value)}
              className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-slate-100"
            />
          </div>
        </div>
      )}

      {/* SECTION 2: PASSAGE EDITOR */}
      {section === 'passages' && (
        <div className="space-y-4">
          {record.passages.map((p, idx) => (
            <div
              key={p.passageId}
              className="glass-panel rounded-2xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-amber-400">
                  Paragraph {p.paragraphNumber}
                </span>
                <button
                  type="button"
                  onClick={() => removeParagraph(idx)}
                  className="inline-flex items-center gap-1 text-xs text-red-400 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              </div>
              <div>
                <label className="block text-xs text-slate-300">English Passage</label>
                <textarea
                  rows={3}
                  value={p.englishText}
                  onChange={(e) => updateParagraph(idx, 'englishText', e.target.value)}
                  className="glass-input mt-1 w-full rounded-lg px-3.5 py-2 text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300">Thai Translation</label>
                <textarea
                  rows={2}
                  value={p.thaiText}
                  onChange={(e) => updateParagraph(idx, 'thaiText', e.target.value)}
                  className="glass-input mt-1 w-full rounded-lg px-3.5 py-2 text-sm text-slate-100"
                />
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={addParagraph}
            className="glass-btn inline-flex items-center gap-2 rounded-lg border-dashed px-4 py-2.5 text-xs font-semibold text-amber-300 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Paragraph</span>
          </button>
        </div>
      )}

      {/* SECTION 3: VOCABULARY EDITOR */}
      {section === 'vocab' && (
        <div className="space-y-4">
          {record.vocabulary.map((v, idx) => (
            <div
              key={v.vocabId}
              className="glass-panel grid grid-cols-1 gap-3 rounded-2xl p-5 sm:grid-cols-6"
            >
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-300">Word</label>
                <input
                  type="text"
                  value={v.word}
                  onChange={(e) => updateVocab(idx, 'word', e.target.value)}
                  className="glass-input mt-1 w-full rounded-lg px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300">Part of Speech</label>
                <input
                  type="text"
                  value={v.partOfSpeech}
                  onChange={(e) => updateVocab(idx, 'partOfSpeech', e.target.value)}
                  className="glass-input mt-1 w-full rounded-lg px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-300">Thai Meaning</label>
                <input
                  type="text"
                  value={v.thaiMeaning}
                  onChange={(e) => updateVocab(idx, 'thaiMeaning', e.target.value)}
                  className="glass-input mt-1 w-full rounded-lg px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <div className="flex items-end justify-between gap-2">
                <div className="flex-1">
                  <label className="block text-xs text-slate-300">Para #</label>
                  <input
                    type="number"
                    min={1}
                    value={v.paragraphRef}
                    onChange={(e) => updateVocab(idx, 'paragraphRef', Number(e.target.value) || 1)}
                    className="glass-input mt-1 w-full rounded-lg px-3 py-2 font-mono text-sm text-slate-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => removeVocab(idx)}
                  aria-label="Remove vocabulary word"
                  className="rounded-lg p-2 text-red-400 hover:bg-white/10 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs text-slate-300">English Definition</label>
                <input
                  type="text"
                  value={v.englishMeaning}
                  onChange={(e) => updateVocab(idx, 'englishMeaning', e.target.value)}
                  className="glass-input mt-1 w-full rounded-lg px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs text-slate-300">Example Sentence</label>
                <input
                  type="text"
                  value={v.exampleSentence}
                  onChange={(e) => updateVocab(idx, 'exampleSentence', e.target.value)}
                  className="glass-input mt-1 w-full rounded-lg px-3 py-2 text-sm text-slate-100"
                />
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={addVocab}
            className="glass-btn inline-flex items-center gap-2 rounded-lg border-dashed px-4 py-2.5 text-xs font-semibold text-amber-300 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Vocabulary Word</span>
          </button>
        </div>
      )}

      {/* SECTION 4: MISSIONS, QUESTIONS & ANSWER KEYS */}
      {section === 'missions' && (
        <div className="space-y-6">
          {/* Mission selector */}
          <div className="flex flex-wrap gap-2">
            {record.missions.map((m) => (
              <button
                key={m.missionId}
                type="button"
                onClick={() => setSelectedMissionId(m.missionId)}
                className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  selectedMissionId === m.missionId
                    ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                    : 'glass-btn text-slate-200'
                }`}
              >
                M{m.order}: {m.missionTitle} (Code: {m.secretCode})
              </button>
            ))}
          </div>

          {activeMission && (
            <div className="space-y-5">
              {/* Mission Settings */}
              <div className="glass-panel grid grid-cols-1 gap-4 rounded-2xl p-5 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-300">Mission Title</label>
                  <input
                    type="text"
                    value={activeMission.missionTitle}
                    onChange={(e) =>
                      setRecord((prev) => ({
                        ...prev,
                        missions: prev.missions.map((m) =>
                          m.missionId === activeMission.missionId
                            ? { ...m, missionTitle: e.target.value }
                            : m
                        ),
                      }))
                    }
                    className="glass-input mt-1 w-full rounded-lg px-3 py-2 text-sm text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300">Pass Score</label>
                  <input
                    type="number"
                    min={0}
                    value={activeMission.passScore}
                    onChange={(e) =>
                      setRecord((prev) => ({
                        ...prev,
                        missions: prev.missions.map((m) =>
                          m.missionId === activeMission.missionId
                            ? { ...m, passScore: Number(e.target.value) || 0 }
                            : m
                        ),
                      }))
                    }
                    className="glass-input mt-1 w-full rounded-lg px-3 py-2 font-mono text-sm text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300">Secret Code Digit</label>
                  <input
                    type="text"
                    maxLength={2}
                    value={activeMission.secretCode}
                    onChange={(e) =>
                      setRecord((prev) => ({
                        ...prev,
                        missions: prev.missions.map((m) =>
                          m.missionId === activeMission.missionId
                            ? { ...m, secretCode: e.target.value.toUpperCase() }
                            : m
                        ),
                      }))
                    }
                    className="glass-input mt-1 w-full rounded-lg px-3 py-2 font-mono text-sm font-bold text-amber-300"
                  />
                </div>
              </div>

              {/* Questions in Mission */}
              {missionQuestions.map((q, qIdx) => {
                const key = record.answerKeys.find((k) => k.questionId === q.questionId);
                return (
                  <div
                    key={q.questionId}
                    className="glass-panel rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-amber-400">
                        Question {qIdx + 1} · {q.questionId}
                        {q.isBonus ? ' · BONUS CHALLENGE' : ''}
                      </span>
                      <div className="flex items-center gap-4">
                        <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(q.isBonus)}
                            onChange={(e) =>
                              updateQuestion(q.questionId, 'isBonus', e.target.checked)
                            }
                            className="h-3.5 w-3.5 rounded border-white/20 bg-slate-900 accent-amber-500"
                          />
                          <span>Bonus Challenge</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => removeQuestion(q.questionId)}
                          className="inline-flex items-center gap-1 text-xs text-red-400 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete Question</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label className="block text-xs text-slate-300">Question Type</label>
                        <select
                          value={q.questionType}
                          onChange={(e) =>
                            updateQuestion(
                              q.questionId,
                              'questionType',
                              e.target.value as QuestionType
                            )
                          }
                          className="glass-input mt-1 w-full rounded-lg px-3 py-2 text-sm text-slate-100"
                        >
                          <option value="MULTIPLE_CHOICE">Multiple Choice</option>
                          <option value="TRUE_FALSE">True / False</option>
                          <option value="FILL_BLANKS">Fill in the Blanks</option>
                          <option value="EVIDENCE_SELECTION">Evidence Selection</option>
                          <option value="SHORT_ANSWER">Short Answer</option>
                          <option value="SEQUENCING">Timeline Sequencing</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300">Points</label>
                        <input
                          type="number"
                          min={1}
                          value={q.points}
                          onChange={(e) =>
                            updateQuestion(q.questionId, 'points', Number(e.target.value) || 10)
                          }
                          className="glass-input mt-1 w-full rounded-lg px-3 py-2 font-mono text-sm text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300">Max Attempts</label>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={q.maxAttempts}
                          onChange={(e) =>
                            updateQuestion(
                              q.questionId,
                              'maxAttempts',
                              Number(e.target.value) || 3
                            )
                          }
                          className="glass-input mt-1 w-full rounded-lg px-3 py-2 font-mono text-sm text-slate-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-slate-300">Question Text</label>
                      <input
                        type="text"
                        value={q.questionText}
                        onChange={(e) =>
                          updateQuestion(q.questionId, 'questionText', e.target.value)
                        }
                        className="glass-input mt-1 w-full rounded-lg px-3 py-2 text-sm text-slate-100"
                      />
                    </div>

                    {(q.questionType === 'MULTIPLE_CHOICE' ||
                      q.questionType === 'EVIDENCE_SELECTION' ||
                      q.questionType === 'TRUE_FALSE' ||
                      q.questionType === 'SEQUENCING') && (
                      <div>
                        <label className="block text-xs text-slate-300">
                          Options (one per line)
                        </label>
                        <textarea
                          rows={3}
                          value={q.options.join('\n')}
                          onChange={(e) =>
                            updateQuestion(
                              q.questionId,
                              'options',
                              e.target.value.split('\n').filter(Boolean)
                            )
                          }
                          className="glass-input mt-1 w-full rounded-lg px-3 py-2 text-xs text-slate-100"
                        />
                      </div>
                    )}

                    {key && (
                      <div className="glass-well grid grid-cols-1 gap-4 rounded-xl p-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-semibold text-emerald-400">
                            Server Answer Key (Exact Match / JSON Array for Sequencing)
                          </label>
                          <input
                            type="text"
                            value={key.correctAnswer}
                            onChange={(e) =>
                              updateAnswerKey(q.questionId, 'correctAnswer', e.target.value)
                            }
                            className="glass-input mt-1 w-full rounded-lg px-3 py-2 text-xs text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-300">
                            Accepted Keywords (comma-separated for Short Answer / Blanks)
                          </label>
                          <input
                            type="text"
                            value={key.acceptedAnswers.join(', ')}
                            onChange={(e) =>
                              updateAnswerKey(
                                q.questionId,
                                'acceptedAnswers',
                                e.target.value
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean)
                              )
                            }
                            className="glass-input mt-1 w-full rounded-lg px-3 py-2 text-xs text-slate-100"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs text-slate-300">
                            Post-Answer Explanation
                          </label>
                          <input
                            type="text"
                            value={key.explanation}
                            onChange={(e) =>
                              updateAnswerKey(q.questionId, 'explanation', e.target.value)
                            }
                            className="glass-input mt-1 w-full rounded-lg px-3 py-2 text-xs text-slate-100"
                          />
                        </div>
                      </div>
                    )}

                    {/* 3-Tier Hints */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block text-xs text-slate-300">Hint 1 (Concept)</label>
                        <input
                          type="text"
                          value={q.hint1}
                          onChange={(e) => updateQuestion(q.questionId, 'hint1', e.target.value)}
                          className="glass-input mt-1 w-full rounded-lg px-3 py-1.5 text-xs text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300">Hint 2 (Paragraph)</label>
                        <input
                          type="text"
                          value={q.hint2}
                          onChange={(e) => updateQuestion(q.questionId, 'hint2', e.target.value)}
                          className="glass-input mt-1 w-full rounded-lg px-3 py-1.5 text-xs text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300">Hint 3 (Key Clue)</label>
                        <input
                          type="text"
                          value={q.hint3}
                          onChange={(e) => updateQuestion(q.questionId, 'hint3', e.target.value)}
                          className="glass-input mt-1 w-full rounded-lg px-3 py-1.5 text-xs text-slate-100"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => addQuestionToMission(activeMission.missionId)}
                className="glass-btn inline-flex items-center gap-2 rounded-lg border-dashed px-4 py-2.5 text-xs font-semibold text-amber-300 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Add Question to {activeMission.missionTitle}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
