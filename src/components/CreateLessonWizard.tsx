import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  FileUp,
  Loader2,
  Music,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Volume2,
  Wand2,
} from 'lucide-react';
import { api } from '../api';
import type {
  ActivityStatus,
  AnswerKey,
  DifficultyMode,
  FullActivityRecord,
  LessonSoundTheme,
  Mission,
  Passage,
  Question,
  QuestionType,
  UILang,
  VocabularyItem,
} from '../types';
import {
  getThemeLabel,
  playMissionEnterSound,
  playSuccessSound,
  playVocabTap,
  resolveLessonTheme,
} from '../utils/soundEffects';
import { COVER_PRESETS } from '../utils/imageUpload';
import { isSpeechSupported, speakEnglish, stopSpeaking } from '../utils/speech';
import { CoverImagePicker } from './CoverImagePicker';

interface CreateLessonWizardProps {
  token: string;
  uiLang: UILang;
  initialRecord?: FullActivityRecord | null;
  onSave: (record: FullActivityRecord) => Promise<void>;
  onCancel: () => void;
  onSwitchToAdvanced?: () => void;
}

function generateRandomCode(prefix = 'READ') {
  const num = Math.floor(10 + Math.random() * 89);
  return `${prefix}${num}`;
}

function splitTextIntoParagraphs(raw: string): string[] {
  const cleaned = raw.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  const byBlankLine = cleaned
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n+/g, ' ').trim())
    .filter((p) => p.length > 15);
  if (byBlankLine.length >= 2) return byBlankLine;

  // Fallback: split sentences into chunks of ~3 sentences per paragraph
  const sentences = cleaned
    .replace(/\n+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length <= 3) return [cleaned.replace(/\n+/g, ' ')];
  const chunks: string[] = [];
  for (let i = 0; i < sentences.length; i += 3) {
    chunks.push(sentences.slice(i, i + 3).join(' '));
  }
  return chunks;
}

function createStarterRecord(): FullActivityRecord {
  const actId = `act-${Date.now()}`;
  const m1 = `${actId}-m1`;
  const m2 = `${actId}-m2`;
  const m3 = `${actId}-m3`;
  const q1 = `${actId}-q1`;
  const q2 = `${actId}-q2`;
  const q3 = `${actId}-q3`;
  return {
    activity: {
      activityId: actId,
      title: 'The Midnight Library Clue',
      unit: 'Unit 15',
      level: 'Grade 8 (CEFR A2-B1)',
      missionCode: generateRandomCode('LIB'),
      timeLimit: 25,
      finalPassword: 'KEY',
      status: 'Draft',
      sequentialMissions: false,
      caseNumber: 'CASE #150',
      briefingSummary:
        'Read the short mystery story paragraph by paragraph, learn key vocabulary, and unlock the 3-letter secret password.',
      objective: 'Identify main ideas, key vocabulary, and supporting clues from the passage.',
      difficultyMode: 'easy',
      coverImage: COVER_PRESETS[0].url,
      soundTheme: 'mystery',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    passages: [
      {
        passageId: `${actId}-p1`,
        activityId: actId,
        paragraphNumber: 1,
        englishText:
          'At midnight, the library light suddenly flickered. Nora walked quietly toward the old wooden desk and noticed a folded map inside a silver box.',
        thaiText:
          'ตอนเที่ยงคืน ไฟในห้องสมุดกะพริบขึ้นมาอย่างกะทันหัน โนราเดินอย่างเงียบ ๆ ไปที่โต๊ะไม้เก่า และสังเกตเห็นแผนที่ที่พับไว้ในกล่องสีเงิน',
      },
      {
        passageId: `${actId}-p2`,
        activityId: actId,
        paragraphNumber: 2,
        englishText:
          'The map showed a hidden staircase behind the history shelf. Nora called her teammate Leo so they could check the clue together before sunrise.',
        thaiText:
          'แผนที่แสดงบันไดลับหลังชั้นหนังสือประวัติศาสตร์ โนราจึงเรียกลีโอเพื่อนร่วมทีมมาช่วยกันตรวจสอบเบาะแสก่อนพระอาทิตย์ขึ้น',
      },
    ],
    vocabulary: [
      {
        vocabId: `${actId}-v1`,
        activityId: actId,
        word: 'midnight',
        partOfSpeech: 'noun',
        englishMeaning: 'twelve o’clock at night',
        thaiMeaning: 'เที่ยงคืน',
        exampleSentence: 'The library clock struck midnight.',
        paragraphRef: 1,
      },
      {
        vocabId: `${actId}-v2`,
        activityId: actId,
        word: 'noticed',
        partOfSpeech: 'verb',
        englishMeaning: 'saw or became aware of something',
        thaiMeaning: 'สังเกตเห็น',
        exampleSentence: 'She noticed a silver box on the desk.',
        paragraphRef: 1,
      },
      {
        vocabId: `${actId}-v3`,
        activityId: actId,
        word: 'hidden',
        partOfSpeech: 'adjective',
        englishMeaning: 'kept out of sight; secret',
        thaiMeaning: 'ที่ซ่อนอยู่ / ลับ',
        exampleSentence: 'They found a hidden staircase behind the shelf.',
        paragraphRef: 2,
      },
    ],
    missions: [
      {
        missionId: m1,
        activityId: actId,
        missionTitle: 'Mission 1: Vocabulary Clues',
        missionType: 'VOCABULARY',
        order: 1,
        passScore: 10,
        secretCode: 'K',
        description: 'Check key words from Paragraph 1.',
      },
      {
        missionId: m2,
        activityId: actId,
        missionTitle: 'Mission 2: Story Details',
        missionType: 'TRUE_FALSE',
        order: 2,
        passScore: 10,
        secretCode: 'E',
        description: 'Identify true facts from the passage.',
      },
      {
        missionId: m3,
        activityId: actId,
        missionTitle: 'Mission 3: Evidence Hunt',
        missionType: 'EVIDENCE_HUNT',
        order: 3,
        passScore: 10,
        secretCode: 'Y',
        description: 'Find the key evidence behind the shelf.',
      },
    ],
    questions: [
      {
        questionId: q1,
        missionId: m1,
        questionType: 'MULTIPLE_CHOICE',
        questionText: 'What did Nora find inside the silver box?',
        options: ['A folded map', 'A broken key', 'An old clock'],
        points: 10,
        maxAttempts: 3,
        hint1: 'Check Paragraph 1.',
        hint2: 'Look at the end of the second sentence.',
        hint3: 'She noticed a folded map inside the box.',
        paragraphRef: 1,
      },
      {
        questionId: q2,
        missionId: m2,
        questionType: 'TRUE_FALSE',
        questionText: 'The library light flickered at noon.',
        options: ['True', 'False'],
        points: 10,
        maxAttempts: 3,
        hint1: 'Check the time mentioned in Paragraph 1.',
        hint2: 'Midnight means 12:00 AM, not noon.',
        hint3: 'The light flickered at midnight, so the statement is False.',
        paragraphRef: 1,
      },
      {
        questionId: q3,
        missionId: m3,
        questionType: 'MULTIPLE_CHOICE',
        questionText: 'Where was the hidden staircase located?',
        options: [
          'Behind the history shelf',
          'Under the wooden desk',
          'Outside the library door',
        ],
        points: 10,
        maxAttempts: 3,
        hint1: 'Read Paragraph 2 carefully.',
        hint2: 'The map showed where the staircase was.',
        hint3: 'It was behind the history shelf.',
        paragraphRef: 2,
      },
    ],
    answerKeys: [
      {
        questionId: q1,
        correctAnswer: 'A folded map',
        acceptedAnswers: ['A folded map'],
        explanation: 'Paragraph 1 states Nora noticed a folded map inside a silver box.',
      },
      {
        questionId: q2,
        correctAnswer: 'False',
        acceptedAnswers: ['False'],
        explanation: 'Paragraph 1 says "At midnight", not at noon.',
      },
      {
        questionId: q3,
        correctAnswer: 'Behind the history shelf',
        acceptedAnswers: ['Behind the history shelf'],
        explanation: 'Paragraph 2 explains the hidden staircase was behind the history shelf.',
      },
    ],
  };
}

export const CreateLessonWizard: React.FC<CreateLessonWizardProps> = ({
  token,
  uiLang,
  initialRecord,
  onSave,
  onCancel,
  onSwitchToAdvanced,
}) => {
  const th = uiLang === 'th';
  const speechOk = isSpeechSupported();

  const draftStorageKey = `tmp_lesson_wizard_draft_${initialRecord?.activity.activityId || 'new'}`;

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [restoredFromBackup, setRestoredFromBackup] = useState(false);
  const baselineRecord = useMemo(
    () => (initialRecord ? structuredClone(initialRecord) : createStarterRecord()),
    [initialRecord]
  );
  const baselineJsonRef = useRef<string>(JSON.stringify(baselineRecord));

  const [record, setRecord] = useState<FullActivityRecord>(() => {
    try {
      const savedDraft = localStorage.getItem(draftStorageKey);
      if (savedDraft) {
        const parsed = JSON.parse(savedDraft) as FullActivityRecord;
        if (parsed?.activity?.activityId && Array.isArray(parsed.missions)) {
          return parsed;
        }
      }
    } catch {
      // Ignore invalid localStorage draft
    }
    return baselineRecord;
  });

  useEffect(() => {
    try {
      const savedDraft = localStorage.getItem(draftStorageKey);
      if (savedDraft) {
        const parsed = JSON.parse(savedDraft) as FullActivityRecord;
        if (parsed?.activity?.activityId) {
          setRestoredFromBackup(true);
        }
      }
    } catch {
      // Ignore
    }
  }, [draftStorageKey]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const serialized = JSON.stringify(record);
        if (serialized !== baselineJsonRef.current) {
          localStorage.setItem(draftStorageKey, serialized);
        }
      } catch {
        // Ignore storage quota errors (e.g. very large cover images)
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [draftStorageKey, record]);

  // Step 2 states
  const [rawPasteText, setRawPasteText] = useState('');
  const [busyPdf, setBusyPdf] = useState(false);
  const [busyTranslate, setBusyTranslate] = useState(false);

  // Step 3 states
  const [busyVocab, setBusyVocab] = useState(false);

  // Step 4 states
  const [genMissionCount, setGenMissionCount] = useState(
    Math.min(5, Math.max(2, initialRecord?.missions.length || 3))
  );
  const [genQPerMission, setGenQPerMission] = useState(2);
  const [busyQuestions, setBusyQuestions] = useState(false);
  const [activeStageIdx, setActiveStageIdx] = useState(0);

  // Step 6 preview states
  const [previewParaIdx, setPreviewParaIdx] = useState(0);
  const [previewVocab, setPreviewVocab] = useState<VocabularyItem | null>(null);
  const [previewSpeaking, setPreviewSpeaking] = useState(false);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'info' | 'error'; text: string } | null>(null);

  const actId = record.activity.activityId;
  const difficulty: DifficultyMode = record.activity.difficultyMode || 'easy';
  const activeSoundTheme: LessonSoundTheme =
    record.activity.soundTheme || resolveLessonTheme(record.activity);

  const STEPS = [
    { num: 1 as const, label: th ? '1. ข้อมูลบทเรียน' : '1. Lesson Info' },
    { num: 2 as const, label: th ? '2. เพิ่มบทอ่าน' : '2. Passage' },
    { num: 3 as const, label: th ? '3. คำศัพท์' : '3. Vocabulary' },
    { num: 4 as const, label: th ? '4. คำถาม' : '4. Questions' },
    { num: 5 as const, label: th ? '5. ระดับความยาก' : '5. Difficulty' },
    { num: 6 as const, label: th ? '6. ตรวจ & เผยแพร่' : '6. Preview' },
  ];

  // =====================================
  // STEP 2 HANDLERS: PASTE, PDF, AI TRANSLATE
  // =====================================
  const handleAutoSplitText = () => {
    const chunks = splitTextIntoParagraphs(rawPasteText);
    if (chunks.length === 0) {
      setNotice({
        type: 'error',
        text: th ? 'กรุณาวางข้อความภาษาอังกฤษก่อนแบ่งย่อหน้า' : 'Paste English text first.',
      });
      return;
    }
    const nextPassages: Passage[] = chunks.map((text, idx) => ({
      passageId: `${actId}-p${idx + 1}-${Date.now()}`,
      activityId: actId,
      paragraphNumber: idx + 1,
      englishText: text,
      thaiText: record.passages[idx]?.thaiText || '',
    }));
    setRecord((prev) => ({ ...prev, passages: nextPassages }));
    setNotice({
      type: 'info',
      text: th
        ? `แบ่งบทอ่านออกเป็น ${nextPassages.length} ย่อหน้าเรียบร้อยแล้ว`
        : `Split passage into ${nextPassages.length} paragraphs.`,
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setNotice(null);
    if (file.name.toLowerCase().endsWith('.txt')) {
      const text = await file.text();
      setRawPasteText(text);
      const chunks = splitTextIntoParagraphs(text);
      if (chunks.length > 0) {
        setRecord((prev) => ({
          ...prev,
          passages: chunks.map((p, idx) => ({
            passageId: `${actId}-p${idx + 1}-${Date.now()}`,
            activityId: actId,
            paragraphNumber: idx + 1,
            englishText: p,
            thaiText: '',
          })),
        }));
      }
      return;
    }

    // PDF upload via backend parser
    setBusyPdf(true);
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64Data = btoa(binary);
      const res = await api.extractPdf(token, { base64Data, fileName: file.name });
      setRawPasteText(res.rawText);
      const nextPassages: Passage[] = res.paragraphs.map((p, idx) => ({
        passageId: `${actId}-p${idx + 1}-${Date.now()}`,
        activityId: actId,
        paragraphNumber: idx + 1,
        englishText: p,
        thaiText: '',
      }));
      setRecord((prev) => ({ ...prev, passages: nextPassages }));
      setNotice({
        type: 'info',
        text: th
          ? `ดึงข้อความจากไฟล์ PDF สำเร็จ (${nextPassages.length} ย่อหน้า)`
          : `Extracted ${nextPassages.length} paragraphs from PDF.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : th
            ? 'ไม่สามารถอ่านไฟล์ PDF นี้ได้ กรุณาลองคัดลอกข้อความมาวางแทน'
            : 'Could not read PDF.',
      });
    } finally {
      setBusyPdf(false);
    }
  };

  const handleAiTranslate = async () => {
    if (record.passages.length === 0) return;
    setBusyTranslate(true);
    setNotice(null);
    try {
      const res = await api.aiTranslatePassages(token, {
        englishParagraphs: record.passages.map((p) => p.englishText),
      });
      setRecord((prev) => ({
        ...prev,
        passages: prev.passages.map((p, idx) => ({
          ...p,
          thaiText: res.translations[idx] || p.thaiText,
        })),
      }));
      setNotice({
        type: 'info',
        text: th
          ? 'สร้างคำแปลภาษาไทยของทุกย่อหน้าเรียบร้อยแล้ว (สามารถแก้ไขเพิ่มเติมได้)'
          : 'Generated Thai translations for all paragraphs.',
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Translation failed.',
      });
    } finally {
      setBusyTranslate(false);
    }
  };

  // =====================================
  // STEP 3 HANDLERS: AI SUGGEST VOCAB
  // =====================================
  const handleAiSuggestVocab = async () => {
    if (record.passages.length === 0) return;
    setBusyVocab(true);
    setNotice(null);
    try {
      const res = await api.aiSuggestVocab(token, {
        title: record.activity.title,
        level: record.activity.level,
        passages: record.passages.map((p) => ({
          paragraphNumber: p.paragraphNumber,
          englishText: p.englishText,
        })),
      });
      const nextVocab: VocabularyItem[] = res.vocabulary.map((v, idx) => ({
        vocabId: `${actId}-v${idx + 1}-${Date.now()}`,
        activityId: actId,
        word: v.word,
        partOfSpeech: v.partOfSpeech,
        englishMeaning: v.englishMeaning,
        thaiMeaning: v.thaiMeaning,
        exampleSentence: v.exampleSentence,
        paragraphRef: v.paragraphRef,
      }));
      setRecord((prev) => ({ ...prev, vocabulary: nextVocab }));
      setNotice({
        type: 'info',
        text: th
          ? `AI เสนอคำศัพท์ให้แล้ว ${nextVocab.length} คำ สามารถแก้ไขหรือลบได้ตามต้องการ`
          : `Suggested ${nextVocab.length} vocabulary items.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to suggest vocabulary.',
      });
    } finally {
      setBusyVocab(false);
    }
  };

  // =====================================
  // STEP 4 HANDLERS: AI GENERATE QUESTIONS
  // =====================================
  const handleAiGenerateQuestions = async () => {
    if (record.passages.length === 0) return;
    setBusyQuestions(true);
    setNotice(null);
    try {
      const res = await api.aiGenerateQuestions(token, {
        title: record.activity.title,
        level: record.activity.level,
        difficultyMode: difficulty,
        missionCount: genMissionCount,
        questionsPerMission: genQPerMission,
        passages: record.passages.map((p) => ({
          paragraphNumber: p.paragraphNumber,
          englishText: p.englishText,
        })),
        vocabulary: record.vocabulary.map((v) => ({
          word: v.word,
          thaiMeaning: v.thaiMeaning,
          paragraphRef: v.paragraphRef,
        })),
      });

      const nextMissions: Mission[] = [];
      const nextQuestions: Question[] = [];
      const nextKeys: AnswerKey[] = [];
      const ts = Date.now();

      res.missions.forEach((gm, mIdx) => {
        const missionId = `${actId}-m${mIdx + 1}-${ts}`;
        nextMissions.push({
          missionId,
          activityId: actId,
          missionTitle: gm.missionTitle,
          missionType: gm.missionType,
          order: mIdx + 1,
          passScore: gm.passScore,
          secretCode: (gm.secretCode || String(mIdx + 1)).slice(0, 1).toUpperCase(),
          description: gm.description,
        });

        gm.questions.forEach((gq, qIdx) => {
          const questionId = `${actId}-m${mIdx + 1}-q${qIdx + 1}-${ts}`;
          nextQuestions.push({
            questionId,
            missionId,
            questionType: gq.questionType,
            questionText: gq.questionText,
            options: gq.options,
            points: gq.points,
            maxAttempts: gq.maxAttempts,
            hint1: gq.hint1,
            hint2: gq.hint2,
            hint3: gq.hint3,
            paragraphRef: gq.paragraphRef,
            isBonus: gq.isBonus,
          });
          nextKeys.push({
            questionId,
            correctAnswer: gq.correctAnswer,
            acceptedAnswers:
              gq.acceptedAnswers.length > 0 ? gq.acceptedAnswers : [gq.correctAnswer],
            explanation: gq.explanation,
          });
        });
      });

      const combinedPassword = nextMissions.map((m) => m.secretCode).join('');
      setRecord((prev) => ({
        ...prev,
        activity: {
          ...prev.activity,
          finalPassword: combinedPassword,
        },
        missions: nextMissions,
        questions: nextQuestions,
        answerKeys: nextKeys,
      }));
      setActiveStageIdx(0);
      setNotice({
        type: 'info',
        text: th
          ? `สร้างคำถามครบ ${nextMissions.length} ด่าน (${nextQuestions.length} ข้อ) พร้อมเฉลยและคำใบ้แล้ว!`
          : `Generated ${nextMissions.length} stages (${nextQuestions.length} questions) with answer keys and hints.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to generate questions.',
      });
    } finally {
      setBusyQuestions(false);
    }
  };

  // =====================================
  // STEP 5 HANDLER: DIFFICULTY PRESET
  // =====================================
  const applyDifficultyPreset = (mode: DifficultyMode) => {
    const passRatio = mode === 'easy' ? 0.6 : mode === 'medium' ? 0.75 : 0.85;
    const sequential = mode !== 'easy';
    const maxAttempts = mode === 'challenging' ? 2 : 3;

    setRecord((prev) => {
      const updatedQuestions = prev.questions.map((q) => ({
        ...q,
        maxAttempts,
      }));
      const updatedMissions = prev.missions.map((m) => {
        const mainQs = updatedQuestions.filter((q) => q.missionId === m.missionId && !q.isBonus);
        const totalPts = mainQs.reduce((sum, q) => sum + q.points, 0);
        return {
          ...m,
          passScore: Math.max(1, Math.round(totalPts * passRatio)),
        };
      });
      return {
        ...prev,
        activity: {
          ...prev.activity,
          difficultyMode: mode,
          sequentialMissions: sequential,
        },
        missions: updatedMissions,
        questions: updatedQuestions,
      };
    });
  };

  // =====================================
  // SAVE / PUBLISH
  // =====================================
  const handleFinish = async (status: ActivityStatus) => {
    const trimmedTitle = record.activity.title.trim();
    const normalizedCode = record.activity.missionCode.trim().toUpperCase();

    if (!trimmedTitle) {
      setNotice({
        type: 'error',
        text: th
          ? 'กรุณาระบุชื่อบทเรียนในขั้นตอนที่ 1 ก่อนบันทึก'
          : 'Please enter a Lesson Title in Step 1 before saving.',
      });
      setStep(1);
      return;
    }

    if (!normalizedCode) {
      setNotice({
        type: 'error',
        text: th
          ? 'กรุณาระบุรหัสเข้าร่วมบทเรียน (Join Code) ในขั้นตอนที่ 1 ก่อนบันทึก'
          : 'Please enter a Lesson Join Code in Step 1 before saving.',
      });
      setStep(1);
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      stopSpeaking();
      const syncedPassword =
        record.missions.map((m) => m.secretCode.trim().slice(0, 1).toUpperCase()).join('') ||
        record.activity.finalPassword;
      const cleanRecord: FullActivityRecord = {
        ...record,
        activity: {
          ...record.activity,
          title: trimmedTitle,
          missionCode: normalizedCode,
          status,
          finalPassword: syncedPassword,
          updatedAt: new Date().toISOString(),
        },
      };
      await onSave(cleanRecord);
      try {
        localStorage.removeItem(draftStorageKey);
      } catch {
        // Ignore
      }
      setRestoredFromBackup(false);
    } catch (err) {
      setNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : th
            ? 'บันทึกบทเรียนไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
            : 'Save failed. Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetBackup = () => {
    try {
      localStorage.removeItem(draftStorageKey);
    } catch {
      // Ignore
    }
    setRecord(initialRecord ? structuredClone(initialRecord) : createStarterRecord());
    setRestoredFromBackup(false);
    setNotice({
      type: 'info',
      text: th ? 'รีเซ็ตข้อมูลกลับเป็นค่าเริ่มต้นเรียบร้อยแล้ว' : 'Draft reset to initial values.',
    });
  };

  const activeMission = record.missions[activeStageIdx] || record.missions[0] || null;
  const activeStageQuestions = useMemo(
    () =>
      activeMission
        ? record.questions.filter((q) => q.missionId === activeMission.missionId)
        : [],
    [activeMission, record.questions]
  );

  const previewPassage = record.passages[previewParaIdx] || record.passages[0];
  const previewSampleQuestion = record.questions.find((q) => !q.isBonus) || record.questions[0];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs font-semibold text-amber-300">
            {th ? 'ตัวช่วยสร้างบทเรียนแบบ 6 ขั้นตอน (ไม่ต้องเขียนโค้ด)' : '6-Step Lesson Wizard'}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-100">
            {initialRecord
              ? th
                ? `แก้ไขบทเรียน: ${record.activity.title}`
                : `Edit Lesson: ${record.activity.title}`
              : th
              ? 'สร้างบทเรียน Reading Escape Room ใหม่'
              : 'Create New Reading Lesson'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleFinish('Draft')}
            className="glass-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-100 disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5 text-amber-300" />
            <span>{saving ? (th ? 'กำลังบันทึก...' : 'Saving...') : th ? 'บันทึกฉบับร่าง' : 'Save Draft'}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleFinish('Published')}
            className="glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-950 disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{saving ? (th ? 'กำลังเผยแพร่...' : 'Publishing...') : th ? 'เผยแพร่บทเรียน' : 'Publish'}</span>
          </button>
          {onSwitchToAdvanced && (
            <button
              type="button"
              onClick={onSwitchToAdvanced}
              className="glass-btn rounded-xl px-3.5 py-2 text-xs font-medium text-slate-200 cursor-pointer"
            >
              {th ? 'สลับไปโหมดแก้ไขละเอียด' : 'Advanced Editor'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              try {
                localStorage.removeItem(draftStorageKey);
              } catch {
                // Ignore
              }
              onCancel();
            }}
            className="glass-btn rounded-xl px-3.5 py-2 text-xs font-medium text-slate-200 cursor-pointer"
          >
            {th ? 'ยกเลิก' : 'Cancel'}
          </button>
        </div>
      </div>

      {restoredFromBackup && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/35 bg-amber-500/12 px-4 py-2.5 text-xs text-amber-100 backdrop-blur-md">
          <span>
            {th
              ? 'กู้คืนข้อมูลบทเรียนที่ยังไม่ได้บันทึกล่าสุดให้อัตโนมัติ (กด "บันทึกฉบับร่าง" หรือ "เผยแพร่บทเรียน" ด้านบนเพื่อบันทึกลงระบบถาวร)'
              : 'Restored your unsaved local draft automatically. Click Save Draft or Publish above to store it on the server.'}
          </span>
          <button
            type="button"
            onClick={handleResetBackup}
            className="glass-btn rounded-lg px-2.5 py-1 text-[11px] font-semibold text-amber-200 cursor-pointer"
          >
            {th ? 'เริ่มใหม่จากค่าเริ่มต้น' : 'Reset Draft'}
          </button>
        </div>
      )}

      {/* 6-Step Progress Bar */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {STEPS.map((s) => {
          const active = step === s.num;
          const done = step > s.num;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num)}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold cursor-pointer ${
                active
                  ? 'glass-btn-primary text-slate-950'
                  : done
                  ? 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-200 backdrop-blur-md transition-colors hover:border-emerald-400/55'
                  : 'glass-btn text-slate-300'
              }`}
            >
              {done && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
              <span className="truncate">{s.label}</span>
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs backdrop-blur-md ${
            notice.type === 'error'
              ? 'border-red-400/40 bg-red-500/15 text-red-200'
              : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* ===================================== */}
      {/* STEP 1: ข้อมูลบทเรียน                   */}
      {/* ===================================== */}
      {step === 1 && (
        <section className="glass-panel rounded-2xl p-6 space-y-6">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-100">
              {th ? 'ขั้นตอนที่ 1: ข้อมูลพื้นฐานของบทเรียน' : 'Step 1: Lesson Information'}
            </h2>
            <p className="mt-1 text-xs text-slate-300/85">
              {th
                ? 'กรอกชื่อเรื่อง ระดับชั้น รหัสเข้าร่วมสำหรับนักเรียน เลือกรูปหน้าปก และธีมเสียงประกอบบทเรียน'
                : 'Set the title, grade level, student mission code, cover artwork, and lesson sound theme.'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {th ? 'ชื่อบทเรียน (ภาษาอังกฤษหรือไทย)' : 'Lesson Title'}
              </label>
              <input
                type="text"
                value={record.activity.title}
                onChange={(e) =>
                  setRecord((prev) => ({
                    ...prev,
                    activity: { ...prev.activity, title: e.target.value },
                  }))
                }
                className="glass-input mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {th ? 'รหัสเข้าร่วมสำหรับนักเรียน (Mission Code)' : 'Student Mission Code'}
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  type="text"
                  value={record.activity.missionCode}
                  onChange={(e) =>
                    setRecord((prev) => ({
                      ...prev,
                      activity: {
                        ...prev.activity,
                        missionCode: e.target.value.toUpperCase().replace(/\s+/g, ''),
                      },
                    }))
                  }
                  className="glass-input flex-1 rounded-xl px-3.5 py-2.5 font-mono text-sm uppercase text-amber-300"
                />
                <button
                  type="button"
                  onClick={() =>
                    setRecord((prev) => ({
                      ...prev,
                      activity: { ...prev.activity, missionCode: generateRandomCode('CASE') },
                    }))
                  }
                  className="glass-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-200 cursor-pointer shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{th ? 'สุ่มรหัส' : 'Random'}</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {th ? 'หน่วยการเรียนรู้ (Unit)' : 'Unit'}
              </label>
              <input
                type="text"
                value={record.activity.unit}
                onChange={(e) =>
                  setRecord((prev) => ({
                    ...prev,
                    activity: { ...prev.activity, unit: e.target.value },
                  }))
                }
                className="glass-input mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {th ? 'ระดับชั้น / ระดับภาษา' : 'Grade / CEFR Level'}
              </label>
              <input
                type="text"
                value={record.activity.level}
                onChange={(e) =>
                  setRecord((prev) => ({
                    ...prev,
                    activity: { ...prev.activity, level: e.target.value },
                  }))
                }
                className="glass-input mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {th ? 'เวลาที่แนะนำ (นาที)' : 'Time Limit (minutes)'}
              </label>
              <input
                type="number"
                min={5}
                max={120}
                value={record.activity.timeLimit}
                onChange={(e) =>
                  setRecord((prev) => ({
                    ...prev,
                    activity: { ...prev.activity, timeLimit: Number(e.target.value) || 25 },
                  }))
                }
                className="glass-input mt-1.5 w-full rounded-xl px-3.5 py-2.5 font-mono text-sm text-slate-100 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {th ? 'คำอธิบายสั้น ๆ หน้าเริ่มภารกิจ' : 'Briefing Summary'}
              </label>
              <input
                type="text"
                value={record.activity.briefingSummary}
                onChange={(e) =>
                  setRecord((prev) => ({
                    ...prev,
                    activity: { ...prev.activity, briefingSummary: e.target.value },
                  }))
                }
                className="glass-input mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm text-slate-100"
              />
            </div>
          </div>

          {/* Cover Image Selector & Custom Upload */}
          <CoverImagePicker
            value={record.activity.coverImage}
            onChange={(url) =>
              setRecord((prev) => ({
                ...prev,
                activity: { ...prev.activity, coverImage: url },
              }))
            }
            uiLang={uiLang}
          />

          {/* Lesson Sound Theme Selector */}
          <div className="border-t border-white/10 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-200">
                  {th ? 'ธีมเสียงเอฟเฟคต์บทเรียน (Lesson Sound Theme)' : 'Lesson Sound Theme'}
                </p>
                <p className="mt-0.5 text-xs text-slate-300/80">
                  {th
                    ? 'เสียงกดปุ่ม เอฟเฟคต์ตอนตอบถูก และเสียงบรรยากาศจะปรับตามธีมของบทเรียนโดยอัตโนมัติ'
                    : 'Button clicks, answer chimes, and optional ambient audio adapt automatically to the selected theme.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-sfx="none"
                  onClick={() => playMissionEnterSound(activeSoundTheme)}
                  className="glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-amber-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Volume2 className="h-3.5 w-3.5 text-amber-300" />
                  <span>{th ? 'ทดลองฟังเสียงธีม' : 'Preview Theme Sound'}</span>
                </button>
                <button
                  type="button"
                  data-sfx="none"
                  onClick={() => playSuccessSound(activeSoundTheme)}
                  className="glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-emerald-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Music className="h-3.5 w-3.5 text-emerald-300" />
                  <span>{th ? 'เสียงตอบถูก' : 'Success Chime'}</span>
                </button>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  {
                    id: 'mystery' as const,
                    descTh: 'เสียงแก้วเคาะอุ่นและระฆังสืบสวน เหมาะกับนิทานปริศนาหรือห้องสมุด',
                    descEn: 'Warm glass detent & detective chime for mystery and library stories.',
                  },
                  {
                    id: 'lighthouse' as const,
                    descTh: 'เสียงหยดน้ำใส คลื่นทะเลสาบ และระฆังชายฝั่ง เหมาะกับเรื่องทะเล/ประภาคาร',
                    descEn: 'Liquid droplet taps & coastal bell chime for sea or lighthouse tales.',
                  },
                  {
                    id: 'adventure' as const,
                    descTh: 'เสียงคริสตัลและมาริมบ้าสว่างสดใส เหมาะกับภารกิจผจญภัยและสำรวจ',
                    descEn: 'Bright crystal marimba taps for adventure, island, or exploration plots.',
                  },
                  {
                    id: 'cyber' as const,
                    descTh: 'เสียงคีย์แพดดิจิทัลคมชัด เหมาะกับเรื่องถอดรหัสลับ วิทยาศาสตร์ หรือตู้เซฟ',
                    descEn: 'Crisp digital keypad blips for cipher, sci-fi, or vault mysteries.',
                  },
                ] as const
              ).map((item) => {
                const selected = activeSoundTheme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-sfx="none"
                    onClick={() => {
                      setRecord((prev) => ({
                        ...prev,
                        activity: { ...prev.activity, soundTheme: item.id },
                      }));
                      playMissionEnterSound(item.id);
                    }}
                    className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-amber-400/75 bg-amber-500/15 ring-1 ring-amber-400/50'
                        : 'glass-well hover:border-white/25'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-100">
                        {getThemeLabel(item.id, th)}
                      </span>
                      {selected && (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                      )}
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300/85">
                      {th ? item.descTh : item.descEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ===================================== */}
      {/* STEP 2: เพิ่มบทอ่าน (Paste / PDF / AI) */}
      {/* ===================================== */}
      {step === 2 && (
        <section className="glass-panel rounded-2xl p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-100">
                {th ? 'ขั้นตอนที่ 2: เพิ่มบทอ่านภาษาอังกฤษ' : 'Step 2: Add Reading Passage'}
              </h2>
              <p className="mt-1 text-xs text-slate-300/85">
                {th
                  ? 'วางบทความภาษาอังกฤษแล้วกดแบ่งย่อหน้าอัตโนมัติ หรืออัปโหลดไฟล์ .pdf / .txt จากนั้นให้ AI ช่วยแปลภาษาไทยได้ทันที'
                  : 'Paste an English story or upload a .pdf / .txt file, then generate Thai translations.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="glass-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-200 cursor-pointer">
                {busyPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300" />
                ) : (
                  <FileUp className="h-3.5 w-3.5 text-amber-300" />
                )}
                <span>{busyPdf ? (th ? 'กำลังอ่านไฟล์...' : 'Extracting...') : th ? 'อัปโหลด PDF / TXT' : 'Upload PDF / TXT'}</span>
                <input
                  type="file"
                  accept=".pdf,.txt"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                disabled={busyTranslate || record.passages.length === 0}
                onClick={handleAiTranslate}
                className="glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-950 disabled:opacity-50 cursor-pointer"
              >
                {busyTranslate ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>
                  {busyTranslate
                    ? th
                      ? 'กำลังแปล...'
                      : 'Translating...'
                    : th
                    ? 'ให้ AI แปลภาษาไทยอัตโนมัติ'
                    : 'AI Translate to Thai'}
                </span>
              </button>
            </div>
          </div>

          {/* Quick Paste Box */}
          <div className="glass-well rounded-xl p-4 space-y-3">
            <label className="block text-xs font-semibold text-slate-200">
              {th
                ? 'วางเนื้อเรื่องภาษาอังกฤษทั้งหมดที่นี่ (เว้นบรรทัดเพื่อแยกย่อหน้า หรือให้ระบบแบ่งให้อัตโนมัติ)'
                : 'Paste full English passage here (auto-splits into short paragraphs)'}
            </label>
            <textarea
              rows={4}
              value={rawPasteText}
              onChange={(e) => setRawPasteText(e.target.value)}
              placeholder="Paste English reading text here..."
              className="glass-input w-full rounded-xl p-3 text-sm text-slate-100 placeholder:text-slate-500"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleAutoSplitText}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>{th ? 'แบ่งย่อหน้าอัตโนมัติ' : 'Auto-Split Paragraphs'}</span>
              </button>
              <span className="text-xs text-slate-300/80 tabular-nums">
                {th
                  ? `มีอยู่ ${record.passages.length} ย่อหน้า`
                  : `${record.passages.length} paragraphs`}
              </span>
            </div>
          </div>

          {/* Editable Paragraphs */}
          <div className="space-y-4">
            {record.passages.map((p, idx) => (
              <div
                key={p.passageId}
                className="glass-well rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-amber-300">
                    {th ? `ย่อหน้าที่ ${p.paragraphNumber}` : `Paragraph ${p.paragraphNumber}`}
                  </span>
                  {record.passages.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setRecord((prev) => ({
                          ...prev,
                          passages: prev.passages
                            .filter((item) => item.passageId !== p.passageId)
                            .map((item, i) => ({ ...item, paragraphNumber: i + 1 })),
                        }))
                      }
                      className="inline-flex items-center gap-1 text-xs text-red-300 hover:text-red-200 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{th ? 'ลบ' : 'Remove'}</span>
                    </button>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={p.englishText}
                  onChange={(e) => {
                    const copy = [...record.passages];
                    copy[idx] = { ...copy[idx], englishText: e.target.value };
                    setRecord((prev) => ({ ...prev, passages: copy }));
                  }}
                  placeholder="English paragraph..."
                  className="glass-input w-full rounded-xl p-3 text-sm text-slate-100"
                />
                <textarea
                  rows={2}
                  value={p.thaiText}
                  onChange={(e) => {
                    const copy = [...record.passages];
                    copy[idx] = { ...copy[idx], thaiText: e.target.value };
                    setRecord((prev) => ({ ...prev, passages: copy }));
                  }}
                  placeholder={th ? 'คำแปลภาษาไทย (กดปุ่มให้ AI แปลได้)...' : 'Thai translation...'}
                  className="glass-input w-full rounded-xl p-3 text-sm text-slate-200"
                />
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setRecord((prev) => ({
                  ...prev,
                  passages: [
                    ...prev.passages,
                    {
                      passageId: `${actId}-p${prev.passages.length + 1}-${Date.now()}`,
                      activityId: actId,
                      paragraphNumber: prev.passages.length + 1,
                      englishText: '',
                      thaiText: '',
                    },
                  ],
                }))
              }
              className="glass-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{th ? 'เพิ่มย่อหน้า' : 'Add Paragraph'}</span>
            </button>
          </div>
        </section>
      )}

      {/* ===================================== */}
      {/* STEP 3: เพิ่มคำศัพท์                   */}
      {/* ===================================== */}
      {step === 3 && (
        <section className="glass-panel rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-100">
                {th ? 'ขั้นตอนที่ 3: คำศัพท์ช่วยอ่านสำหรับนักเรียน' : 'Step 3: Vocabulary Helpers'}
              </h2>
              <p className="mt-1 text-xs text-slate-300/85">
                {th
                  ? 'นักเรียนสามารถแตะคำศัพท์เหล่านี้ในหน้าบทอ่านเพื่อดูความหมายภาษาไทยได้ทันที'
                  : 'Students can tap these words directly inside the story to view Thai meanings.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyVocab || record.passages.length === 0}
                onClick={handleAiSuggestVocab}
                className="glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-950 disabled:opacity-50 cursor-pointer"
              >
                {busyVocab ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>
                  {busyVocab
                    ? th
                      ? 'กำลังวิเคราะห์คำศัพท์...'
                      : 'Suggesting...'
                    : th
                    ? 'ให้ AI ช่วยเสนอคำศัพท์'
                    : 'AI Suggest Vocabulary'}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setRecord((prev) => ({
                    ...prev,
                    vocabulary: [
                      ...prev.vocabulary,
                      {
                        vocabId: `${actId}-v-${Date.now()}`,
                        activityId: actId,
                        word: '',
                        partOfSpeech: 'noun',
                        englishMeaning: '',
                        thaiMeaning: '',
                        exampleSentence: '',
                        paragraphRef: 1,
                      },
                    ],
                  }))
                }
                className="glass-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{th ? 'เพิ่มคำศัพท์เอง' : 'Add Word'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {record.vocabulary.map((v, idx) => (
              <div
                key={v.vocabId}
                className="glass-well grid grid-cols-1 gap-3 rounded-xl p-4 sm:grid-cols-12"
              >
                <div className="sm:col-span-3">
                  <label className="block text-[11px] text-slate-300/80">
                    {th ? 'คำศัพท์ (Word)' : 'Word'}
                  </label>
                  <input
                    type="text"
                    value={v.word}
                    onChange={(e) => {
                      const copy = [...record.vocabulary];
                      copy[idx] = { ...copy[idx], word: e.target.value };
                      setRecord((prev) => ({ ...prev, vocabulary: copy }));
                    }}
                    className="glass-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-sm text-slate-100"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-300/80">
                    {th ? 'ชนิดคำ' : 'POS'}
                  </label>
                  <input
                    type="text"
                    value={v.partOfSpeech}
                    onChange={(e) => {
                      const copy = [...record.vocabulary];
                      copy[idx] = { ...copy[idx], partOfSpeech: e.target.value };
                      setRecord((prev) => ({ ...prev, vocabulary: copy }));
                    }}
                    className="glass-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-sm text-slate-100"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] text-slate-300/80">
                    {th ? 'คำแปลภาษาไทย' : 'Thai Meaning'}
                  </label>
                  <input
                    type="text"
                    value={v.thaiMeaning}
                    onChange={(e) => {
                      const copy = [...record.vocabulary];
                      copy[idx] = { ...copy[idx], thaiMeaning: e.target.value };
                      setRecord((prev) => ({ ...prev, vocabulary: copy }));
                    }}
                    className="glass-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-sm text-amber-300"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-300/80">
                    {th ? 'ย่อหน้าที่' : 'Para #'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, record.passages.length)}
                    value={v.paragraphRef}
                    onChange={(e) => {
                      const copy = [...record.vocabulary];
                      copy[idx] = { ...copy[idx], paragraphRef: Number(e.target.value) || 1 };
                      setRecord((prev) => ({ ...prev, vocabulary: copy }));
                    }}
                    className="glass-input mt-1 w-full rounded-lg px-2.5 py-1.5 font-mono text-sm text-slate-100 tabular-nums"
                  />
                </div>

                <div className="flex items-end justify-end sm:col-span-2">
                  <button
                    type="button"
                    onClick={() =>
                      setRecord((prev) => ({
                        ...prev,
                        vocabulary: prev.vocabulary.filter((item) => item.vocabId !== v.vocabId),
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-red-400/35 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-300 hover:bg-red-500/20 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{th ? 'ลบ' : 'Remove'}</span>
                  </button>
                </div>

                <div className="sm:col-span-6">
                  <label className="block text-[11px] text-slate-300/80">
                    {th ? 'ความหมายภาษาอังกฤษ' : 'English Meaning'}
                  </label>
                  <input
                    type="text"
                    value={v.englishMeaning}
                    onChange={(e) => {
                      const copy = [...record.vocabulary];
                      copy[idx] = { ...copy[idx], englishMeaning: e.target.value };
                      setRecord((prev) => ({ ...prev, vocabulary: copy }));
                    }}
                    className="glass-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className="block text-[11px] text-slate-300/80">
                    {th ? 'ตัวอย่างประโยคสั้น ๆ' : 'Example Sentence'}
                  </label>
                  <input
                    type="text"
                    value={v.exampleSentence}
                    onChange={(e) => {
                      const copy = [...record.vocabulary];
                      copy[idx] = { ...copy[idx], exampleSentence: e.target.value };
                      setRecord((prev) => ({ ...prev, vocabulary: copy }));
                    }}
                    className="glass-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ===================================== */}
      {/* STEP 4: สร้างคำถามและเฉลย             */}
      {/* ===================================== */}
      {step === 4 && (
        <section className="glass-panel rounded-2xl p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-100">
                {th ? 'ขั้นตอนที่ 4: สร้างคำถาม ตัวเลือก และเฉลย' : 'Step 4: Questions & Answer Keys'}
              </h2>
              <p className="mt-1 text-xs text-slate-300/85">
                {th
                  ? 'ให้ AI ช่วยร่างคำถาม ตัวเลือก คำใบ้ และเฉลยจากบทอ่านได้ในคลิกเดียว แล้วปรับแก้ให้เหมาะกับนักเรียน'
                  : 'Generate missions, questions, hints, and answer keys from your passage, then edit anything freely.'}
              </p>
            </div>
          </div>

          {/* AI Question Generator Control Box */}
          <div className="glass-well flex flex-wrap items-end gap-4 rounded-xl border-amber-400/35 p-4">
            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {th ? 'จำนวนด่าน' : 'Stages'}
              </label>
              <select
                value={genMissionCount}
                onChange={(e) => setGenMissionCount(Number(e.target.value))}
                className="glass-input mt-1 rounded-lg px-3 py-2 text-xs text-slate-100"
              >
                {[2, 3, 4, 5].map((n) => (
                  <option key={n} value={n} className="bg-slate-900">
                    {n} {th ? 'ด่าน' : 'Stages'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {th ? 'คำถามต่อด่าน' : 'Questions / Stage'}
              </label>
              <select
                value={genQPerMission}
                onChange={(e) => setGenQPerMission(Number(e.target.value))}
                className="glass-input mt-1 rounded-lg px-3 py-2 text-xs text-slate-100"
              >
                {[2, 3, 4].map((n) => (
                  <option key={n} value={n} className="bg-slate-900">
                    {n} {th ? 'ข้อ' : 'Questions'}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={busyQuestions || record.passages.length === 0}
              onClick={handleAiGenerateQuestions}
              className="glass-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-slate-950 disabled:opacity-50 cursor-pointer"
            >
              {busyQuestions ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>
                {busyQuestions
                  ? th
                    ? 'AI กำลังสร้างคำถาม...'
                    : 'Generating...'
                  : th
                  ? 'ให้ AI สร้างคำถาม + ตัวเลือก + เฉลยอัตโนมัติ'
                  : 'AI Generate Questions & Keys'}
              </span>
            </button>
          </div>

          {/* Stage Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {record.missions.map((m, idx) => (
              <button
                key={m.missionId}
                type="button"
                onClick={() => setActiveStageIdx(idx)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                  activeStageIdx === idx
                    ? 'glass-btn-primary text-slate-950'
                    : 'glass-btn text-slate-200'
                }`}
              >
                {th ? `ด่าน ${m.order}` : `Stage ${m.order}`} · [{m.secretCode}]
              </button>
            ))}
          </div>

          {activeMission && (
            <div className="glass-well space-y-4 rounded-xl p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <label className="block text-[11px] text-slate-300/80">
                    {th ? 'ชื่อด่าน' : 'Stage Title'}
                  </label>
                  <input
                    type="text"
                    value={activeMission.missionTitle}
                    onChange={(e) => {
                      const copy = [...record.missions];
                      copy[activeStageIdx] = {
                        ...copy[activeStageIdx],
                        missionTitle: e.target.value,
                      };
                      setRecord((prev) => ({ ...prev, missions: copy }));
                    }}
                    className="glass-input mt-1 w-full rounded-lg px-3 py-2 text-sm text-slate-100"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] text-slate-300/80">
                    {th ? 'ตัวอักษรรหัสลับ (1 ตัว)' : 'Secret Digit'}
                  </label>
                  <input
                    type="text"
                    maxLength={1}
                    value={activeMission.secretCode}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase().slice(0, 1) || 'X';
                      const copy = [...record.missions];
                      copy[activeStageIdx] = { ...copy[activeStageIdx], secretCode: val };
                      setRecord((prev) => ({
                        ...prev,
                        activity: {
                          ...prev.activity,
                          finalPassword: copy.map((m) => m.secretCode).join(''),
                        },
                        missions: copy,
                      }));
                    }}
                    className="glass-input mt-1 w-full rounded-lg px-3 py-2 font-mono text-sm text-amber-300"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] text-slate-300/80">
                    {th ? 'คะแนนผ่านด่าน' : 'Pass Score'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={activeMission.passScore}
                    onChange={(e) => {
                      const copy = [...record.missions];
                      copy[activeStageIdx] = {
                        ...copy[activeStageIdx],
                        passScore: Number(e.target.value) || 10,
                      };
                      setRecord((prev) => ({ ...prev, missions: copy }));
                    }}
                    className="glass-input mt-1 w-full rounded-lg px-3 py-2 font-mono text-sm text-slate-100 tabular-nums"
                  />
                </div>
              </div>

              {/* Questions in Active Stage */}
              <div className="space-y-4 pt-2">
                {activeStageQuestions.map((q, qIdx) => {
                  const keyIdx = record.answerKeys.findIndex((k) => k.questionId === q.questionId);
                  const ansKey = record.answerKeys[keyIdx];
                  const globalIdx = record.questions.findIndex(
                    (item) => item.questionId === q.questionId
                  );

                  return (
                    <div
                      key={q.questionId}
                      className="glass-card rounded-xl p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-amber-300">
                          {th ? `ข้อที่ ${qIdx + 1}` : `Q${qIdx + 1}`}
                          {q.isBonus ? (th ? ' (ข้อโบนัส)' : ' (Bonus)') : ''}
                        </span>
                        <div className="flex items-center gap-2">
                          <select
                            value={q.questionType}
                            onChange={(e) => {
                              const nextType = e.target.value as QuestionType;
                              const copy = [...record.questions];
                              copy[globalIdx] = {
                                ...copy[globalIdx],
                                questionType: nextType,
                                options:
                                  nextType === 'TRUE_FALSE'
                                    ? ['True', 'False']
                                    : copy[globalIdx].options.length > 0
                                    ? copy[globalIdx].options
                                    : ['Option A', 'Option B', 'Option C'],
                              };
                              setRecord((prev) => ({ ...prev, questions: copy }));
                            }}
                            className="glass-input rounded-lg px-2.5 py-1 text-xs text-slate-200"
                          >
                            <option value="MULTIPLE_CHOICE" className="bg-slate-900">Multiple Choice</option>
                            <option value="TRUE_FALSE" className="bg-slate-900">True / False</option>
                            <option value="FILL_BLANKS" className="bg-slate-900">Fill Blanks</option>
                            <option value="SHORT_ANSWER" className="bg-slate-900">Short Answer</option>
                          </select>
                          <input
                            type="number"
                            min={1}
                            max={5}
                            value={q.paragraphRef || 1}
                            onChange={(e) => {
                              const copy = [...record.questions];
                              copy[globalIdx] = {
                                ...copy[globalIdx],
                                paragraphRef: Number(e.target.value) || 1,
                              };
                              setRecord((prev) => ({ ...prev, questions: copy }));
                            }}
                            title={th ? 'อ้างอิงย่อหน้าที่' : 'Paragraph Ref'}
                            className="glass-input w-16 rounded-lg px-2 py-1 font-mono text-xs text-slate-200 tabular-nums"
                          />
                        </div>
                      </div>

                      <input
                        type="text"
                        value={q.questionText}
                        onChange={(e) => {
                          const copy = [...record.questions];
                          copy[globalIdx] = { ...copy[globalIdx], questionText: e.target.value };
                          setRecord((prev) => ({ ...prev, questions: copy }));
                        }}
                        placeholder="English question..."
                        className="glass-input w-full rounded-lg px-3 py-2 text-sm text-slate-100"
                      />

                      {(q.questionType === 'MULTIPLE_CHOICE' ||
                        q.questionType === 'TRUE_FALSE' ||
                        q.questionType === 'EVIDENCE_SELECTION') && (
                        <div>
                          <label className="block text-[11px] text-slate-300/80">
                            {th
                              ? 'ตัวเลือก (คั่นแต่ละตัวเลือกด้วยเครื่องหมาย | )'
                              : 'Options (separated by | )'}
                          </label>
                          <input
                            type="text"
                            value={q.options.join(' | ')}
                            onChange={(e) => {
                              const opts = e.target.value
                                .split('|')
                                .map((s) => s.trim())
                                .filter(Boolean);
                              const copy = [...record.questions];
                              copy[globalIdx] = { ...copy[globalIdx], options: opts };
                              setRecord((prev) => ({ ...prev, questions: copy }));
                            }}
                            className="glass-input mt-1 w-full rounded-lg px-3 py-2 text-xs text-slate-200"
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] text-emerald-300">
                            {th ? 'คำตอบที่ถูกต้อง (เฉลย)' : 'Correct Answer'}
                          </label>
                          <input
                            type="text"
                            value={ansKey?.correctAnswer || ''}
                            onChange={(e) => {
                              if (keyIdx < 0) return;
                              const copy = [...record.answerKeys];
                              copy[keyIdx] = {
                                ...copy[keyIdx],
                                correctAnswer: e.target.value,
                                acceptedAnswers: [e.target.value],
                              };
                              setRecord((prev) => ({ ...prev, answerKeys: copy }));
                            }}
                            className="glass-input mt-1 w-full rounded-lg px-3 py-1.5 text-xs text-emerald-300"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] text-amber-300">
                            {th ? 'คำใบ้สำหรับนักเรียน' : 'Hint 1'}
                          </label>
                          <input
                            type="text"
                            value={q.hint1}
                            onChange={(e) => {
                              const copy = [...record.questions];
                              copy[globalIdx] = { ...copy[globalIdx], hint1: e.target.value };
                              setRecord((prev) => ({ ...prev, questions: copy }));
                            }}
                            className="glass-input mt-1 w-full rounded-lg px-3 py-1.5 text-xs text-slate-200"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ===================================== */}
      {/* STEP 5: ตั้งค่าระดับความยาก             */}
      {/* ===================================== */}
      {step === 5 && (
        <section className="glass-panel rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-100">
              {th ? 'ขั้นตอนที่ 5: ตั้งค่าระดับความยากและการผ่านด่าน' : 'Step 5: Difficulty Mode'}
            </h2>
            <p className="mt-1 text-xs text-slate-300/85">
              {th
                ? 'เลือกระดับที่เหมาะกับผู้เรียน ระบบจะปรับเกณฑ์คะแนนผ่าน จำนวนครั้งที่ตอบได้ และการเปิดด่านให้อัตโนมัติ'
                : 'Pick a preset to automatically configure pass thresholds, attempt limits, and mission order.'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {(
              [
                {
                  id: 'easy' as const,
                  titleTh: 'Easy (เริ่มต้น - แนะนำ)',
                  titleEn: 'Easy (Recommended)',
                  descTh: 'เกณฑ์ผ่าน 60% · เปิดทุกด่านยืดหยุ่น · ลองตอบได้ 3 ครั้ง/ข้อ · มีคำศัพท์และเสียงอ่านช่วย',
                  descEn: '60% pass score · Flexible mission order · 3 attempts per question',
                },
                {
                  id: 'medium' as const,
                  titleTh: 'Medium (ปานกลาง)',
                  titleEn: 'Medium (Standard)',
                  descTh: 'เกณฑ์ผ่าน 75% · เล่นเรียงทีละด่าน · ลองตอบได้ 3 ครั้ง/ข้อ',
                  descEn: '75% pass score · Sequential mission order · 3 attempts per question',
                },
                {
                  id: 'challenging' as const,
                  titleTh: 'Challenging (ท้าทาย)',
                  titleEn: 'Challenging (Advanced)',
                  descTh: 'เกณฑ์ผ่าน 85% · เล่นเรียงทีละด่าน · ลองตอบได้ 2 ครั้ง/ข้อ',
                  descEn: '85% pass score · Sequential mission order · 2 attempts per question',
                },
              ] as const
            ).map((opt) => {
              const selected = difficulty === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => applyDifficultyPreset(opt.id)}
                  className={`flex flex-col items-start rounded-xl border p-5 text-left transition-all cursor-pointer ${
                    selected
                      ? 'border-amber-400/75 bg-amber-500/15 ring-1 ring-amber-400/40'
                      : 'glass-well hover:border-white/25'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="font-display text-base font-bold text-slate-100">
                      {th ? opt.titleTh : opt.titleEn}
                    </span>
                    {selected && <CheckCircle2 className="h-4 w-4 text-amber-300" />}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-200/90">
                    {th ? opt.descTh : opt.descEn}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* ===================================== */}
      {/* STEP 6: ตรวจสอบในมุมมองนักเรียน & เผยแพร่ */}
      {/* ===================================== */}
      {step === 6 && (
        <section className="space-y-6">
          <div className="glass-panel rounded-2xl p-6 space-y-5">
            {record.activity.coverImage && (
              <div className="relative h-40 w-full overflow-hidden rounded-xl border border-white/10">
                <img
                  src={record.activity.coverImage}
                  alt={record.activity.title}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <Eye className="h-3.5 w-3.5" />
                    <span>{th ? 'ตัวอย่างหน้าจอจริงที่นักเรียนจะเห็น' : 'Interactive Student Preview'}</span>
                  </div>
                  <h2 className="mt-0.5 font-display text-xl font-bold text-white">
                    {record.activity.title}
                  </h2>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                {!record.activity.coverImage && (
                  <>
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                      <Eye className="h-3.5 w-3.5" />
                      <span>{th ? 'ตัวอย่างหน้าจอจริงที่นักเรียนจะเห็น' : 'Interactive Student Preview'}</span>
                    </div>
                    <h2 className="mt-1 font-display text-xl font-bold text-slate-100">
                      {record.activity.title}
                    </h2>
                  </>
                )}
                <p className="text-xs text-slate-300/85">
                  {th ? 'รหัสเข้าร่วม' : 'Mission Code'}:{' '}
                  <span className="font-mono font-bold text-amber-300">
                    {record.activity.missionCode}
                  </span>{' '}
                  · {th ? 'รหัสตู้เซฟสุดท้าย' : 'Final Password'}:{' '}
                  <span className="font-mono font-bold text-emerald-300">
                    {record.missions.map((m) => m.secretCode).join('')}
                  </span>{' '}
                  · {th ? 'ธีมเสียง' : 'Audio'}:{' '}
                  <span className="font-medium text-sky-200">
                    {getThemeLabel(activeSoundTheme, th)}
                  </span>
                </p>
              </div>
            </div>

            {/* Interactive Passage & Vocab Preview */}
            {previewPassage && (
              <div className="glass-well rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-amber-300 tabular-nums">
                    {th
                      ? `ย่อหน้าที่ ${previewPassage.paragraphNumber} จาก ${record.passages.length}`
                      : `Paragraph ${previewPassage.paragraphNumber} of ${record.passages.length}`}
                  </span>
                  <div className="flex items-center gap-2">
                    {speechOk && (
                      <button
                        type="button"
                        data-sfx="none"
                        onClick={() => {
                          if (previewSpeaking) {
                            stopSpeaking();
                            setPreviewSpeaking(false);
                          } else {
                            speakEnglish(previewPassage.englishText, {
                              onStart: () => setPreviewSpeaking(true),
                              onEnd: () => setPreviewSpeaking(false),
                            });
                          }
                        }}
                        className="glass-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-amber-200 cursor-pointer"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>{previewSpeaking ? (th ? 'หยุด' : 'Stop') : th ? 'ทดสอบเสียงอ่าน' : 'Listen'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={previewParaIdx === 0}
                      onClick={() => setPreviewParaIdx((i) => Math.max(0, i - 1))}
                      className="glass-btn rounded-lg px-2.5 py-1 text-xs text-slate-200 disabled:opacity-40 cursor-pointer"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      disabled={previewParaIdx >= record.passages.length - 1}
                      onClick={() =>
                        setPreviewParaIdx((i) => Math.min(record.passages.length - 1, i + 1))
                      }
                      className="glass-btn rounded-lg px-2.5 py-1 text-xs text-slate-200 disabled:opacity-40 cursor-pointer"
                    >
                      →
                    </button>
                  </div>
                </div>

                <p className="text-base leading-relaxed text-slate-100">
                  {previewPassage.englishText}
                </p>

                {record.vocabulary.length > 0 && (
                  <div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
                    {record.vocabulary.slice(0, 6).map((v) => (
                      <button
                        key={v.vocabId}
                        type="button"
                        data-sfx="none"
                        onClick={() => {
                          playVocabTap(activeSoundTheme);
                          setPreviewVocab(v);
                        }}
                        className={`rounded-lg px-2.5 py-1 text-xs cursor-pointer ${
                          previewVocab?.vocabId === v.vocabId
                            ? 'glass-btn-primary text-slate-950 font-semibold'
                            : 'glass-btn text-slate-200'
                        }`}
                      >
                        {v.word} = {v.thaiMeaning}
                      </button>
                    ))}
                  </div>
                )}

                {previewVocab && (
                  <div className="glass-card rounded-lg border-amber-400/35 p-3 text-xs text-slate-200">
                    <span className="font-semibold text-amber-300">{previewVocab.word}:</span>{' '}
                    {previewVocab.englishMeaning} — “{previewVocab.exampleSentence}”
                  </div>
                )}
              </div>
            )}

            {/* Sample Question Preview */}
            {previewSampleQuestion && (
              <div className="glass-well rounded-xl p-5 space-y-3">
                <p className="text-xs font-semibold text-amber-300">
                  {th ? 'ตัวอย่างคำถามในด่านที่ 1' : 'Sample Question Preview'}
                </p>
                <p className="text-base font-semibold text-slate-100">
                  {previewSampleQuestion.questionText}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {previewSampleQuestion.options.map((opt, idx) => (
                    <div
                      key={idx}
                      className="glass-card rounded-lg px-3 py-2 text-xs text-slate-200"
                    >
                      {String.fromCharCode(65 + idx)}. {opt}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {notice && (
              <div
                className={`rounded-xl border px-4 py-3 text-xs backdrop-blur-md ${
                  notice.type === 'error'
                    ? 'border-red-400/40 bg-red-500/15 text-red-200'
                    : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                }`}
              >
                {notice.text}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/10 pt-5">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleFinish('Draft')}
                className="glass-btn inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-slate-200 disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-4 w-4" />
                <span>{th ? 'บันทึกเป็นฉบับร่าง' : 'Save Draft'}</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleFinish('Published')}
                className="glass-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-slate-950 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {saving
                    ? th
                      ? 'กำลังเผยแพร่...'
                      : 'Publishing...'
                    : th
                    ? 'เผยแพร่บทเรียน & สร้างรหัสเข้าร่วม'
                    : 'Publish Lesson'}
                </span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Bottom Wizard Navigation */}
      <div className="flex items-center justify-between border-t border-white/10 pt-4">
        <button
          type="button"
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4 | 5 | 6)}
          className="glass-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-slate-200 disabled:opacity-40 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{th ? 'ย้อนกลับ' : 'Back'}</span>
        </button>

        {step < 6 && (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(6, s + 1) as 1 | 2 | 3 | 4 | 5 | 6)}
            className="glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
          >
            <span>{th ? 'ขั้นตอนถัดไป' : 'Next Step'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
