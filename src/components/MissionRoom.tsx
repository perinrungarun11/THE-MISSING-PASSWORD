import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Globe,
  KeyRound,
  Languages,
  Lightbulb,
  Lock,
  MessageSquareText,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  TrendingUp,
  Volume2,
  X,
} from 'lucide-react';
import { api } from '../api';
import type {
  MasteryStatus,
  MissionProgressState,
  Question,
  SafeMission,
  StudentSessionPayload,
  UILang,
  VocabularyItem,
} from '../types';
import { isSpeechSupported, speakEnglish, stopSpeaking } from '../utils/speech';
import {
  playHintSound,
  playMissionEnterSound,
  playSuccessSound,
  playTryAgainSound,
  playVocabTap,
  resolveLessonTheme,
} from '../utils/soundEffects';
import { SoundControls } from './SoundControls';

interface MissionRoomProps {
  sessionData: StudentSessionPayload;
  uiLang: UILang;
  onChangeUiLang: (lang: UILang) => void;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  ambientEnabled: boolean;
  onToggleAmbient: () => void;
  onSessionUpdate: (updated: StudentSessionPayload) => void;
  onOpenReadingRoom: () => void;
  onOpenVault: () => void;
  onAskAI: (
    promptType:
      | 'EXPLAIN_WORD'
      | 'EXPLAIN_SENTENCE'
      | 'READING_HINT'
      | 'TRANSLATE_QUESTION'
      | 'CHAT',
    query: string,
    questionContext?: string
  ) => void;
}

function getMasteryDisplay(status: MasteryStatus | undefined, th: boolean) {
  switch (status) {
    case 'EXCELLENT':
      return {
        label: th ? 'ยอดเยี่ยม (Excellent)' : 'Excellent',
        textClass: 'text-emerald-300',
        borderClass: 'border-emerald-500/40',
        Icon: Award,
      };
    case 'PASSED':
      return {
        label: th ? 'ผ่านด่านแล้ว' : 'Passed',
        textClass: 'text-emerald-400',
        borderClass: 'border-emerald-500/35',
        Icon: CheckCircle2,
      };
    case 'ALMOST_THERE':
      return {
        label: th ? 'เกือบผ่านแล้ว' : 'Almost There',
        textClass: 'text-amber-300',
        borderClass: 'border-amber-500/45',
        Icon: TrendingUp,
      };
    case 'NEED_PRACTICE':
      return {
        label: th ? 'ฝึกเพิ่มอีกนิด' : 'Need Practice',
        textClass: 'text-orange-300',
        borderClass: 'border-orange-500/45',
        Icon: AlertCircle,
      };
    case 'NOT_MASTERED':
      return {
        label: th ? 'ยังไม่ครบเกณฑ์' : 'Not Mastered',
        textClass: 'text-amber-400',
        borderClass: 'border-amber-500/40',
        Icon: AlertTriangle,
      };
    default:
      return {
        label: th ? 'กำลังทำภารกิจ' : 'In Progress',
        textClass: 'text-slate-300',
        borderClass: 'border-slate-700',
        Icon: Clock,
      };
  }
}

export const MissionRoom: React.FC<MissionRoomProps> = ({
  sessionData,
  uiLang,
  onChangeUiLang,
  sfxEnabled,
  onToggleSfx,
  ambientEnabled,
  onToggleAmbient,
  onSessionUpdate,
  onOpenReadingRoom,
  onOpenVault,
  onAskAI,
}) => {
  const {
    activity,
    missions,
    missionProgress,
    questionsByMission,
    collectedCodes,
    passages,
    vocabulary,
  } = sessionData;

  const th = uiLang === 'th';
  const speechOk = isSpeechSupported();
  const lessonTheme = resolveLessonTheme(activity);

  // Easy Mode is ON by default so students focus on 1 question + short clue + instant vocab + audio
  const [easyMode, setEasyMode] = useState(true);
  const [activeMissionId, setActiveMissionId] = useState<string | null>(null);
  const [stageView, setStageView] = useState<'quiz' | 'summary' | 'bonus'>('quiz');
  const [wrongOnlyFilter, setWrongOnlyFilter] = useState(false);
  const [showReviewPanel, setShowReviewPanel] = useState(false);

  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [answerDraft, setAnswerDraft] = useState('');
  const [sequenceDraft, setSequenceDraft] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [hintLoading, setHintLoading] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    newlyUnlockedCode?: string | null;
  } | null>(null);
  const [showPassagePeek, setShowPassagePeek] = useState(false);
  const [selectedClueVocab, setSelectedClueVocab] = useState<VocabularyItem | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [slowAudio, setSlowAudio] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

  // Bonus question draft state
  const [bonusAnswerDraft, setBonusAnswerDraft] = useState('');
  const [bonusSequenceDraft, setBonusSequenceDraft] = useState<string[]>([]);
  const [bonusFeedback, setBonusFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    newlyUnlockedCode?: string | null;
  } | null>(null);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  // Live timer
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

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

  const sortedPassages = useMemo(
    () => [...passages].sort((a, b) => a.paragraphNumber - b.paragraphNumber),
    [passages]
  );

  const vocabRegex = useMemo(() => {
    if (vocabulary.length === 0) return null;
    const escaped = [...vocabulary]
      .sort((a, b) => b.word.length - a.word.length)
      .map((v) => v.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp(`\\b(${escaped.join('|')})\\b`, 'gi');
  }, [vocabulary]);

  const renderHighlightedText = (text: string) => {
    if (!vocabRegex) return text;
    const parts = text.split(vocabRegex);
    return parts.map((part, idx) => {
      const matched = vocabulary.find((v) => v.word.toLowerCase() === part.toLowerCase());
      if (!matched) return <React.Fragment key={idx}>{part}</React.Fragment>;
      const isSelected = selectedClueVocab?.vocabId === matched.vocabId;
      return (
        <button
          key={idx}
          type="button"
          data-sfx="none"
          onClick={() => {
            playVocabTap(lessonTheme);
            setSelectedClueVocab(isSelected ? null : matched);
          }}
          className={`mx-0.5 inline rounded border-b border-dashed px-1.5 py-0.5 font-medium transition-colors cursor-pointer ${
            isSelected
              ? 'border-amber-300 bg-amber-400 text-slate-950'
              : 'border-amber-400/80 bg-amber-500/15 text-amber-200 hover:bg-amber-500/30'
          }`}
        >
          {part}
        </button>
      );
    });
  };

  const remainingTimeFormatted = useMemo(() => {
    const startMs = new Date(sessionData.session.startedAt).getTime();
    const limitMs = activity.timeLimit * 60_000;
    const endMs = sessionData.session.completedAt
      ? new Date(sessionData.session.completedAt).getTime()
      : nowMs;
    const leftSec = Math.max(0, Math.floor((startMs + limitMs - endMs) / 1000));
    const mins = Math.floor(leftSec / 60);
    const secs = leftSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }, [activity.timeLimit, nowMs, sessionData.session.completedAt, sessionData.session.startedAt]);

  const activeMission: SafeMission | null = useMemo(
    () => missions.find((m) => m.missionId === activeMissionId) || null,
    [activeMissionId, missions]
  );

  const missionState: MissionProgressState | null = activeMission
    ? missionProgress[activeMission.missionId] || null
    : null;

  const allMissionQuestions: Question[] = useMemo(
    () => (activeMission ? questionsByMission[activeMission.missionId] || [] : []),
    [activeMission, questionsByMission]
  );

  const visibleQuestions: Question[] = useMemo(() => {
    if (!wrongOnlyFilter || !missionState) return allMissionQuestions;
    const wrongOnes = allMissionQuestions.filter(
      (q) => !missionState.questionsProgress[q.questionId]?.isCorrect
    );
    return wrongOnes.length > 0 ? wrongOnes : allMissionQuestions;
  }, [allMissionQuestions, missionState, wrongOnlyFilter]);

  const currentQuestion: Question | null = visibleQuestions[activeQuestionIdx] || null;
  const currentProg =
    missionState && currentQuestion
      ? missionState.questionsProgress[currentQuestion.questionId] || null
      : null;

  // Focused clue paragraph for Easy Mode
  const focusedPassage = useMemo(() => {
    if (sortedPassages.length === 0) return null;
    const refNum = currentQuestion?.paragraphRef;
    if (refNum) {
      const found = sortedPassages.find((p) => p.paragraphNumber === refNum);
      if (found) return found;
    }
    return sortedPassages[0];
  }, [currentQuestion?.paragraphRef, sortedPassages]);

  const focusedParaVocab = useMemo(() => {
    if (!focusedPassage) return [];
    const matched = vocabulary.filter(
      (v) =>
        v.paragraphRef === focusedPassage.paragraphNumber ||
        focusedPassage.englishText.toLowerCase().includes(v.word.toLowerCase())
    );
    return matched.slice(0, 6);
  }, [focusedPassage, vocabulary]);

  const wrongQuestions = useMemo(() => {
    if (!missionState) return [];
    return allMissionQuestions.filter(
      (q) => !missionState.questionsProgress[q.questionId]?.isCorrect
    );
  }, [allMissionQuestions, missionState]);

  const allMainAttempted = useMemo(() => {
    if (!missionState || allMissionQuestions.length === 0) return false;
    return allMissionQuestions.every(
      (q) => (missionState.questionsProgress[q.questionId]?.attemptsUsed || 0) > 0
    );
  }, [allMissionQuestions, missionState]);

  const allMainResolved = useMemo(() => {
    if (!missionState || allMissionQuestions.length === 0) return false;
    return allMissionQuestions.every((q) => {
      const qp = missionState.questionsProgress[q.questionId];
      return qp && (qp.isCorrect || qp.attemptsUsed >= qp.maxAttempts);
    });
  }, [allMissionQuestions, missionState]);

  // Reset draft whenever active question changes
  useEffect(() => {
    setFeedback(null);
    setSelectedClueVocab(null);
    stopSpeaking();
    setSpeakingId(null);
    if (!currentQuestion) return;
    if (currentQuestion.questionType === 'SEQUENCING') {
      if (currentProg?.lastSubmittedAnswer) {
        try {
          const parsed = JSON.parse(currentProg.lastSubmittedAnswer);
          if (Array.isArray(parsed) && parsed.length === currentQuestion.options.length) {
            setSequenceDraft(parsed);
            return;
          }
        } catch {
          // fallback
        }
      }
      setSequenceDraft([...currentQuestion.options]);
    } else {
      setAnswerDraft(currentProg?.lastSubmittedAnswer || '');
    }
  }, [currentQuestion?.questionId, activeMissionId, wrongOnlyFilter]);

  // Sync bonus draft whenever mission bonus question loads
  useEffect(() => {
    setBonusFeedback(null);
    const bq = missionState?.bonusQuestion;
    const bp = missionState?.bonusProgress;
    if (!bq) return;
    if (bq.questionType === 'SEQUENCING') {
      if (bp?.lastSubmittedAnswer) {
        try {
          const parsed = JSON.parse(bp.lastSubmittedAnswer);
          if (Array.isArray(parsed) && parsed.length === bq.options.length) {
            setBonusSequenceDraft(parsed);
            return;
          }
        } catch {
          // fallback
        }
      }
      setBonusSequenceDraft([...bq.options]);
    } else {
      setBonusAnswerDraft(bp?.lastSubmittedAnswer || '');
    }
  }, [missionState?.bonusQuestion?.questionId, activeMissionId]);

  const passedMissionsCount = missions.filter(
    (m) => missionProgress[m.missionId]?.passed
  ).length;
  const allMissionsPassed = passedMissionsCount === missions.length && missions.length > 0;

  const handleOpenMission = (m: SafeMission) => {
    const prog = missionProgress[m.missionId];
    if (!prog?.unlocked) return;
    playMissionEnterSound(lessonTheme);
    setActiveMissionId(m.missionId);
    setWrongOnlyFilter(false);
    setShowReviewPanel(false);
    setActiveQuestionIdx(0);
    setFeedback(null);

    const qs = questionsByMission[m.missionId] || [];
    const attemptedAll =
      qs.length > 0 && qs.every((q) => (prog.questionsProgress[q.questionId]?.attemptsUsed || 0) > 0);
    if (attemptedAll && !prog.passed) {
      setStageView('summary');
    } else {
      setStageView('quiz');
    }
  };

  const moveSequenceItem = (
    draft: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    idx: number,
    dir: -1 | 1
  ) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= draft.length) return;
    const copy = [...draft];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    setter(copy);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMission || !currentQuestion || submitting) return;

    const payloadAnswer =
      currentQuestion.questionType === 'SEQUENCING'
        ? JSON.stringify(sequenceDraft)
        : answerDraft.trim();

    if (!payloadAnswer) {
      playTryAgainSound(lessonTheme);
      setFeedback({
        type: 'error',
        message: th
          ? 'กรุณาเลือกคำตอบ หรือพิมพ์คำตอบก่อนกดส่งนะครับ'
          : 'Please select or enter an answer before submitting.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      const submissionId = `${sessionData.session.sessionId}-${currentQuestion.questionId}-${Date.now()}`;
      const res = await api.submitAnswer({
        sessionId: sessionData.session.sessionId,
        missionId: activeMission.missionId,
        questionId: currentQuestion.questionId,
        answer: payloadAnswer,
        submissionId,
      });

      onSessionUpdate(res.payload);

      const updatedMissionProg = res.payload.missionProgress[activeMission.missionId];
      const updatedQP = updatedMissionProg?.questionsProgress[currentQuestion.questionId];
      const effectiveMax = updatedQP?.maxAttempts ?? currentQuestion.maxAttempts;

      if (res.isCorrect) {
        playSuccessSound(lessonTheme);
        setFeedback({
          type: 'success',
          message: th
            ? `ถูกต้องเก่งมาก! ได้รับ +${res.scoreAwarded} คะแนน`
            : `Correct! +${res.scoreAwarded} points awarded.`,
          newlyUnlockedCode: res.newlyUnlockedCode,
        });
      } else {
        playTryAgainSound(lessonTheme);
        const remainingAttempts = Math.max(0, effectiveMax - res.attemptNumber);
        setFeedback({
          type: 'error',
          message: th
            ? remainingAttempts > 0
              ? `ยังไม่ถูกนะ ลองอ่านเบาะแสด้านบนอีกครั้ง หรือกด "ขอคำใบ้" ได้เลย (เหลือโอกาสลองอีก ${remainingAttempts} ครั้ง)`
              : 'ใช้โอกาสครบแล้วในรอบนี้ ไม่เป็นไรนะ! กดดูผลด่านแล้วใช้ Smart Retry เพื่อลองใหม่เฉพาะข้อที่พลาดได้เลย'
            : remainingAttempts > 0
            ? `Not quite right yet. Take another look at the clue above or tap Hint (${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} left).`
            : 'Attempts used for this round. You can use Smart Retry from the Mission Summary to practice again.',
        });
      }
    } catch (err) {
      playTryAgainSound(lessonTheme);
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to submit answer.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitBonus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMission || !missionState?.bonusQuestion || submitting) return;
    const bq = missionState.bonusQuestion;
    const payloadAnswer =
      bq.questionType === 'SEQUENCING'
        ? JSON.stringify(bonusSequenceDraft)
        : bonusAnswerDraft.trim();

    if (!payloadAnswer) {
      playTryAgainSound(lessonTheme);
      setBonusFeedback({
        type: 'error',
        message: th
          ? 'กรุณาเลือกหรือพิมพ์คำตอบสำหรับโจทย์โบนัสก่อนกดส่ง'
          : 'Please select or enter an answer for the Bonus Challenge.',
      });
      return;
    }

    setSubmitting(true);
    setBonusFeedback(null);
    try {
      const submissionId = `${sessionData.session.sessionId}-${bq.questionId}-${Date.now()}`;
      const res = await api.submitBonus({
        sessionId: sessionData.session.sessionId,
        missionId: activeMission.missionId,
        questionId: bq.questionId,
        answer: payloadAnswer,
        submissionId,
      });
      onSessionUpdate(res.payload);
      if (res.isCorrect) {
        playSuccessSound(lessonTheme);
        setBonusFeedback({
          type: 'success',
          message: th
            ? `ทำโจทย์เสริมสำเร็จ! เพิ่มคะแนนอีก +${res.bonusAwarded} คะแนน`
            : `Bonus Challenge solved! +${res.bonusAwarded} bonus points added to your mastery score.`,
          newlyUnlockedCode: res.newlyUnlockedCode,
        });
      } else {
        playTryAgainSound(lessonTheme);
        setBonusFeedback({
          type: 'error',
          message: th
            ? 'ยังไม่ตรงกับเนื้อเรื่อง ลองอ่านย่อหน้าหรือขอคำใบ้แล้วลองใหม่อีกครั้งนะ'
            : 'Not quite right yet. Review the passage or use a hint to try again.',
        });
      }
    } catch (err) {
      playTryAgainSound(lessonTheme);
      setBonusFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to submit Bonus Challenge.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevealHint = async (questionId: string, level: 1 | 2 | 3) => {
    const key = `${questionId}-${level}`;
    if (hintLoading !== null) return;
    playHintSound(lessonTheme);
    setHintLoading(key);
    try {
      const res = await api.revealHint({
        sessionId: sessionData.session.sessionId,
        questionId,
        hintLevel: level,
      });
      onSessionUpdate(res.payload);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not load hint.',
      });
    } finally {
      setHintLoading(null);
    }
  };

  const handleQuickNextHint = () => {
    if (!currentQuestion) return;
    const revealedLevels = new Set((currentProg?.revealedHints || []).map((h) => h.level));
    const nextLevel: 1 | 2 | 3 | null = !revealedLevels.has(1)
      ? 1
      : !revealedLevels.has(2)
      ? 2
      : !revealedLevels.has(3)
      ? 3
      : null;
    if (nextLevel) {
      handleRevealHint(currentQuestion.questionId, nextLevel);
    }
  };

  const handleRetryWrongAnswers = async () => {
    if (!activeMission || actionBusy) return;
    setActionBusy(true);
    setFeedback(null);
    try {
      const res = await api.retryWrongAnswers({
        sessionId: sessionData.session.sessionId,
        missionId: activeMission.missionId,
      });
      onSessionUpdate(res.payload);
      setWrongOnlyFilter(true);
      setActiveQuestionIdx(0);
      setShowReviewPanel(false);
      setStageView('quiz');
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not start Smart Retry.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleContinueToNext = async () => {
    if (!activeMission || actionBusy) return;
    setActionBusy(true);
    try {
      const nextMission = missions.find((m) => m.order === activeMission.order + 1);
      if (!missionState?.passed) {
        const res = await api.continueMission({
          sessionId: sessionData.session.sessionId,
          missionId: activeMission.missionId,
        });
        onSessionUpdate(res.payload);
      }

      if (nextMission) {
        setActiveMissionId(nextMission.missionId);
        setWrongOnlyFilter(false);
        setShowReviewPanel(false);
        setActiveQuestionIdx(0);
        setFeedback(null);
        setStageView('quiz');
      } else {
        setActiveMissionId(null);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not advance to next mission.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  // =====================================
  // VIEW A: INVESTIGATION ROOM (P06 + P08)
  // =====================================
  if (!activeMission) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-medium text-amber-400">{activity.unit}</span>
              <span aria-hidden="true">·</span>
              <span>
                {th ? 'ทีม' : 'Team'}: {sessionData.session.teamName}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {th ? 'คะแนนรวม' : 'Score'}: {sessionData.totalScore}/{sessionData.maxTotalScore}
              </span>
              {sessionData.bonusTotalScore > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums text-amber-300">
                    +{sessionData.bonusTotalScore} {th ? 'โบนัส' : 'bonus'}
                  </span>
                </>
              )}
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-100 sm:text-3xl">
              {th ? 'ด่านภารกิจทั้งหมด' : 'Investigation Room'}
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

            <div className="glass-card inline-flex items-center gap-1 rounded-lg p-1">
              <Globe className="ml-1.5 h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <button
                type="button"
                onClick={() => onChangeUiLang('th')}
                className={`rounded-md px-2 py-1 text-xs font-semibold cursor-pointer ${
                  th ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
                }`}
              >
                ไทย
              </button>
              <button
                type="button"
                onClick={() => onChangeUiLang('en')}
                className={`rounded-md px-2 py-1 text-xs font-semibold cursor-pointer ${
                  !th ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
                }`}
              >
                EN
              </button>
            </div>

            <div className="glass-card inline-flex items-center gap-2 rounded-lg px-3.5 py-2 font-mono text-sm font-semibold text-slate-200 tabular-nums">
              <Clock className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span>{remainingTimeFormatted}</span>
            </div>
            <button
              type="button"
              onClick={onOpenReadingRoom}
              className="glass-btn inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-slate-100 whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <span>{th ? 'กลับไปอ่านเนื้อเรื่อง' : 'Reading Room'}</span>
            </button>
          </div>
        </div>

        {/* Secret Code Collection Bar */}
        <section className="glass-panel mt-6 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                {th ? 'รหัสลับที่สะสมได้' : 'Secret Code Collection'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-300">
                {th
                  ? 'ผ่านเกณฑ์แต่ละด่านเพื่อรับตัวอักษรรหัสลับ (สามารถเล่นข้ามไปด่านถัดไปก่อน แล้วค่อยกลับมาเก็บด่านที่ยังไม่ผ่านได้)'
                  : 'Master each mission to reveal its cipher digit. You can continue forward anytime and return to unmastered stages later.'}
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              {missions.map((m) => {
                const prog = missionProgress[m.missionId];
                const code = prog?.secretCode;
                const notMastered = prog?.masteryStatus === 'NOT_MASTERED';
                return (
                  <div
                    key={m.missionId}
                    className={`flex h-12 w-11 flex-col items-center justify-center rounded-lg border font-mono ${
                      code
                        ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300'
                        : notMastered
                        ? 'border-amber-400/50 bg-amber-500/10 text-amber-300'
                        : 'glass-well text-slate-500'
                    }`}
                  >
                    <span className="text-lg font-bold leading-none tabular-nums">
                      {code || '?'}
                    </span>
                    <span className="mt-0.5 text-[10px]">M{m.order}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {allMissionsPassed && (
            <div className="mt-4 flex flex-col gap-3 border-t border-white/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>
                  {th
                    ? `เก็บรหัสครบทั้ง ${missions.length} ด่านแล้ว! พร้อมปลดล็อกตู้เซฟสุดท้าย`
                    : `All ${missions.length} secret codes collected! You are ready to unlock the Final Vault.`}
                </span>
              </p>
              <button
                type="button"
                onClick={onOpenVault}
                className="glass-btn-primary inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>{th ? 'ไปปลดล็อกรหัสสุดท้าย' : 'Proceed to Final Unlock'}</span>
              </button>
            </div>
          )}
        </section>

        {/* Mission Cards */}
        <section className="mt-6 space-y-3">
          {missions.map((m) => {
            const prog = missionProgress[m.missionId];
            const passed = prog?.passed;
            const unlocked = prog?.unlocked;
            const hasActivity =
              (prog?.retryCount || 0) > 0 ||
              (prog?.masteryScore || 0) > 0 ||
              prog?.masteryStatus !== 'IN_PROGRESS';
            const display = getMasteryDisplay(prog?.masteryStatus, th);
            const StatusIcon = display.Icon;

            return (
              <div
                key={m.missionId}
                className={`glass-card flex flex-col gap-4 rounded-xl p-5 sm:flex-row sm:items-center sm:justify-between transition-colors ${
                  passed
                    ? 'border-emerald-400/40'
                    : unlocked
                    ? display.borderClass
                    : 'opacity-70'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="font-mono font-semibold text-amber-400">
                      {th ? `ด่านที่ ${m.order} จาก ${missions.length}` : `MISSION 0${m.order}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {m.questionCount} {th ? 'ข้อ' : 'Tasks'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {th ? 'คะแนน' : 'Score'}: {prog?.masteryScore ?? 0}/{m.totalPoints} (
                      {prog?.scorePercent ?? 0}% · {th ? 'เกณฑ์ผ่าน' : 'Pass'}: {m.passScore})
                    </span>
                    {hasActivity && prog && prog.retryCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums text-slate-400">
                          {th ? `ลองใหม่ ${prog.retryCount} ครั้ง` : `Retries: ${prog.retryCount}`}
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-100">
                    {m.missionTitle}
                  </h3>
                  <p className="text-sm text-slate-300">{m.description}</p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {!unlocked ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {th
                          ? `ผ่านด่านที่ ${m.order - 1} ก่อน`
                          : `Complete Mission 0${m.order - 1} first`}
                      </span>
                    </span>
                  ) : passed ? (
                    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${display.textClass}`}>
                      <StatusIcon className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {display.label} · {th ? 'รหัส' : 'Code'} {prog?.secretCode}
                      </span>
                    </span>
                  ) : prog && prog.masteryStatus !== 'IN_PROGRESS' ? (
                    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${display.textClass}`}>
                      <StatusIcon className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {display.label} ·{' '}
                        {th ? `ขาดอีก ${prog.pointsNeeded} คะแนน` : `${prog.pointsNeeded} pts needed`}
                      </span>
                    </span>
                  ) : null}

                  <button
                    type="button"
                    data-sfx="none"
                    disabled={!unlocked}
                    onClick={() => handleOpenMission(m)}
                    className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      !unlocked
                        ? 'glass-well text-slate-500 cursor-not-allowed'
                        : passed
                        ? 'glass-btn text-slate-100 cursor-pointer'
                        : 'glass-btn-primary cursor-pointer'
                    }`}
                  >
                    <span>
                      {!unlocked
                        ? th
                          ? 'ยังไม่ปลดล็อก'
                          : 'Locked'
                        : passed
                        ? th
                          ? 'ดูคำตอบย้อนหลัง'
                          : 'Review Mission'
                        : prog?.masteryStatus === 'NOT_MASTERED' ||
                          prog?.masteryStatus === 'ALMOST_THERE' ||
                          prog?.masteryStatus === 'NEED_PRACTICE'
                        ? th
                          ? 'ฝึกต่อ / ทำเพิ่ม'
                          : 'Improve / Retry'
                        : th
                        ? 'เริ่มทำด่านนี้'
                        : 'Open Mission'}
                    </span>
                    {unlocked && <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                  </button>
                </div>
              </div>
            );
          })}
        </section>

        {!allMissionsPassed && collectedCodes.length < missions.length && (
          <div className="glass-card mt-6 flex items-center justify-between rounded-xl px-5 py-4 text-xs text-slate-300">
            <span>
              {th
                ? `ตู้เซฟสุดท้ายจะปลดล็อกเมื่อผ่านครบทั้ง ${missions.length} ด่าน (ผ่านแล้ว ${passedMissionsCount}/${missions.length} ด่าน)`
                : `Final Vault unlocks after mastering all ${missions.length} missions (${passedMissionsCount}/${missions.length} mastered).`}
            </span>
            <button
              type="button"
              onClick={onOpenVault}
              className="font-semibold text-amber-300 hover:underline transition-colors cursor-pointer"
            >
              {th ? 'ดูหน้าตู้เซฟ →' : 'Inspect Vault →'}
            </button>
          </div>
        )}
      </main>
    );
  }

  // =====================================
  // VIEW B: ACTIVE MISSION HEADER & MODES
  // =====================================
  const nextMission = missions.find((m) => m.order === activeMission.order + 1);
  const statusDisplay = getMasteryDisplay(missionState?.masteryStatus, th);
  const StatusIcon = statusDisplay.Icon;

  const renderTopHeader = () => (
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            stopSpeaking();
            setActiveMissionId(null);
          }}
          className="glass-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-100 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{th ? 'ทุกด่าน' : 'All Missions'}</span>
        </button>
        <div>
          <p className="font-mono text-xs text-amber-400">
            {th
              ? `ด่านที่ ${activeMission.order} จาก ${missions.length}`
              : `MISSION 0${activeMission.order}`}
            {stageView === 'quiz' && currentQuestion
              ? th
                ? ` · ข้อที่ ${activeQuestionIdx + 1} / ${visibleQuestions.length}`
                : ` · QUESTION ${activeQuestionIdx + 1}/${visibleQuestions.length}`
              : stageView === 'bonus'
              ? th
                ? ' · โจทย์โบนัสเก็บคะแนนเพิ่ม'
                : ' · BONUS CHALLENGE'
              : th
              ? ' · สรุปผลด่านนี้'
              : ' · SMART PROGRESSION'}
          </p>
          <h1 className="font-display text-xl font-bold text-slate-100">
            {activeMission.missionTitle}
          </h1>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SoundControls
          uiLang={uiLang}
          sfxEnabled={sfxEnabled}
          onToggleSfx={onToggleSfx}
          ambientEnabled={ambientEnabled}
          onToggleAmbient={onToggleAmbient}
          lessonTheme={lessonTheme}
        />

        <div className="glass-card inline-flex items-center gap-1 rounded-lg p-1">
          <button
            type="button"
            onClick={() => onChangeUiLang('th')}
            className={`rounded-md px-2 py-1 text-xs font-semibold cursor-pointer ${
              th ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
            }`}
          >
            ไทย
          </button>
          <button
            type="button"
            onClick={() => onChangeUiLang('en')}
            className={`rounded-md px-2 py-1 text-xs font-semibold cursor-pointer ${
              !th ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
            }`}
          >
            EN
          </button>
        </div>

        {stageView === 'quiz' && (
          <button
            type="button"
            onClick={() => setEasyMode((e) => !e)}
            className={`glass-btn rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              easyMode ? 'border-emerald-400/50 text-emerald-300' : 'text-slate-200'
            }`}
          >
            {th
              ? easyMode
                ? 'โหมดง่าย (เปิดอยู่)'
                : 'มุมมองเต็ม'
              : easyMode
              ? 'Easy Mode: ON'
              : 'Full View'}
          </button>
        )}

        <span className="font-mono text-xs text-slate-300 tabular-nums">
          {missionState?.masteryScore ?? 0}/{activeMission.totalPoints}{' '}
          {th ? `(ผ่าน ${activeMission.passScore})` : `(Pass ${activeMission.passScore})`}
        </span>

        {(allMainAttempted || missionState?.completed || missionState?.passed) && (
          <button
            type="button"
            onClick={() => setStageView(stageView === 'summary' ? 'quiz' : 'summary')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              stageView === 'summary'
                ? 'glass-btn-primary'
                : 'glass-btn text-amber-300'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {stageView === 'summary'
                ? th
                  ? 'กลับไปทำโจทย์'
                  : 'Back to Questions'
                : th
                ? 'สรุปผลด่าน'
                : 'Mission Summary'}
            </span>
          </button>
        )}

        {!easyMode && (
          <button
            type="button"
            onClick={() => setShowPassagePeek((v) => !v)}
            className={`glass-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              showPassagePeek ? 'border-amber-400/60 text-amber-300' : 'text-slate-200'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {showPassagePeek
                ? th
                  ? 'ซ่อนบทอ่าน'
                  : 'Hide Passage'
                : th
                ? 'ดูบทอ่าน'
                : 'View Passage'}
            </span>
          </button>
        )}
      </div>
    </div>
  );

  // =====================================
  // SUB-VIEW 1: SMART PROGRESSION SUMMARY
  // =====================================
  if (stageView === 'summary' && missionState) {
    const isExcellent = missionState.masteryStatus === 'EXCELLENT';
    const isPassed = missionState.passed;
    const isAlmost = missionState.masteryStatus === 'ALMOST_THERE';
    const headline = isExcellent
      ? th
        ? 'ยอดเยี่ยมมาก!'
        : 'EXCELLENT!'
      : isPassed
      ? th
        ? 'ผ่านด่านเรียบร้อย!'
        : 'MISSION PASSED!'
      : isAlmost
      ? th
        ? 'เกือบผ่านแล้ว อีกนิดเดียว!'
        : 'ALMOST THERE!'
      : missionState.masteryStatus === 'NOT_MASTERED'
      ? th
        ? 'ยังเก็บคะแนนไม่ครบเกณฑ์'
        : 'NOT MASTERED YET'
      : th
      ? 'ลองฝึกเพิ่มอีกนิดนะ!'
      : 'KEEP PRACTICING!';

    const subtitle = isPassed
      ? th
        ? `ปลดล็อกรหัสลับตัวที่ ${activeMission.order} [ ${missionState.secretCode} ] เรียบร้อยแล้ว`
        : `Secret Code digit [ ${missionState.secretCode} ] unlocked. You mastered this reading stage.`
      : th
      ? `ขาดอีก ${missionState.pointsNeeded} คะแนนก็จะถึงเกณฑ์ผ่าน (${missionState.passScore} คะแนน) สามารถเลือกแก้ไขเฉพาะข้อที่พลาดได้เลย`
      : `You are ${missionState.pointsNeeded} point${
          missionState.pointsNeeded === 1 ? '' : 's'
        } away from the ${missionState.passScore}-point mastery target.`;

    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {renderTopHeader()}

        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <section className="glass-panel rounded-2xl p-6 sm:p-8">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className={`inline-flex items-center gap-2 text-xs font-semibold ${statusDisplay.textClass}`}>
                    <StatusIcon className="h-4 w-4" aria-hidden="true" />
                    <span>{statusDisplay.label}</span>
                  </div>
                  <h2 className="mt-2 font-display text-3xl font-bold text-white">
                    {headline}
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-300">{subtitle}</p>
                </div>

                <div className="glass-well rounded-xl px-6 py-4 text-center shrink-0">
                  <p className="text-xs text-slate-400">
                    {th ? 'คะแนนพัฒนาการล่าสุด' : 'Your Mastery Score'}
                  </p>
                  <p
                    className={`mt-1 font-mono text-3xl font-bold tabular-nums ${
                      isPassed ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {missionState.masteryScore}/{missionState.maxScore}
                  </p>
                  <p className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
                    {missionState.scorePercent}% · {th ? 'เกณฑ์ผ่าน' : 'Pass'}: {missionState.passPercent}%
                  </p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-3 border-t border-white/10 pt-5 sm:grid-cols-4">
                <div className="glass-well rounded-xl p-3.5">
                  <p className="text-xs text-slate-400">{th ? 'ทำครั้งแรก' : '1st Attempt'}</p>
                  <p className="mt-1 font-mono text-lg font-bold text-slate-100 tabular-nums">
                    {missionState.firstAttemptScore}/{missionState.maxScore}
                  </p>
                </div>
                <div className="glass-well rounded-xl p-3.5">
                  <p className="text-xs text-slate-400">{th ? 'คะแนนดีที่สุด' : 'Best Main Score'}</p>
                  <p className="mt-1 font-mono text-lg font-bold text-emerald-400 tabular-nums">
                    {missionState.bestScore}/{missionState.maxScore}
                  </p>
                </div>
                <div className="glass-well rounded-xl p-3.5">
                  <p className="text-xs text-slate-400">{th ? 'คะแนนโบนัส' : 'Bonus Points'}</p>
                  <p className="mt-1 font-mono text-lg font-bold text-amber-300 tabular-nums">
                    +{missionState.bonusScore}
                  </p>
                </div>
                <div className="glass-well rounded-xl p-3.5">
                  <p className="text-xs text-slate-400">{th ? 'รอบฝึกแก้ตัว' : 'Retries Used'}</p>
                  <p className="mt-1 font-mono text-lg font-bold text-slate-100 tabular-nums">
                    {missionState.retryCount}
                  </p>
                </div>
              </div>
            </section>

            {/* Next Move Options */}
            <section className="glass-panel rounded-2xl p-6 sm:p-7">
              <h3 className="font-display text-lg font-bold text-slate-100">
                {th ? 'เลือกขั้นตอนถัดไป' : 'Choose Your Next Move'}
              </h3>
              <p className="mt-1 text-xs text-slate-300">
                {th
                  ? 'ไม่ต้องเริ่มใหม่ทั้งหมด เลือกทำเฉพาะข้อที่ยังพลาด หรือทำโจทย์เสริมเพื่อเก็บคะแนนเพิ่มได้ทันที'
                  : 'Strengthen your reading mastery or continue investigating.'}
              </p>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {wrongQuestions.length > 0 && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleRetryWrongAnswers}
                    className="glass-well flex flex-col items-start justify-between rounded-xl border-amber-400/55 p-5 text-left hover:border-amber-300 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <div className="w-full">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-300">
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          <span>{th ? 'แก้ไขเฉพาะข้อที่ตอบผิด' : 'Retry Wrong Answers'}</span>
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-emerald-400">
                          {th ? 'แนะนำ' : 'Recommended'}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">
                        {th
                          ? `กลับไปทำเฉพาะ ${wrongQuestions.length} ข้อที่ยังไม่ถูก ข้อที่ทำถูกแล้วจะยังเก็บคะแนนไว้เหมือนเดิม`
                          : `Re-attempt only the ${wrongQuestions.length} missed question${
                              wrongQuestions.length === 1 ? '' : 's'
                            }—your correct answers stay saved.`}
                      </p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-amber-400">
                      <span>{th ? 'เริ่มทำเฉพาะข้อที่พลาด' : 'Start Smart Retry'}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>
                )}

                {wrongQuestions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowReviewPanel((v) => !v)}
                    className={`glass-well flex flex-col items-start justify-between rounded-xl p-5 text-left transition-colors cursor-pointer ${
                      showReviewPanel ? 'border-amber-400' : 'hover:border-white/25'
                    }`}
                  >
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-100">
                        <Lightbulb className="h-4 w-4 text-amber-400" aria-hidden="true" />
                        <span>{th ? 'ดูคำใบ้ & ทบทวนข้อที่พลาด' : 'Get a Hint & Review Mistakes'}</span>
                      </span>
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">
                        {th
                          ? 'เปิดดูคำตอบเดิม ขอคำใบ้ทีละขั้น หรือให้ผู้ช่วย AI อธิบายเบาะแสก่อนลองใหม่'
                          : 'Inspect missed items, unlock paragraph clues, or ask the AI Reading Tutor.'}
                      </p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-slate-300">
                      <span>
                        {showReviewPanel
                          ? th
                            ? 'ซ่อนรายการทบทวน'
                            : 'Hide Mistake Review'
                          : th
                          ? 'เปิดดูข้อที่พลาด'
                          : 'Inspect Missed Clues'}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>
                )}

                {missionState.bonusQuestion && (
                  <button
                    type="button"
                    onClick={() => setStageView('bonus')}
                    className="glass-well flex flex-col items-start justify-between rounded-xl p-5 text-left hover:border-amber-400/60 transition-colors cursor-pointer"
                  >
                    <div className="w-full">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-100">
                          <Sparkles className="h-4 w-4 text-amber-400" aria-hidden="true" />
                          <span>{th ? 'โจทย์โบนัสเก็บคะแนนเพิ่ม' : 'Bonus Challenge'}</span>
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-amber-300 tabular-nums">
                          {missionState.bonusCompleted
                            ? `+${missionState.bonusScore} ${th ? 'ที่ได้' : 'earned'}`
                            : `+${missionState.bonusQuestion.points} ${th ? 'คะแนน' : 'pts'}`}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">
                        {missionState.bonusCompleted
                          ? th
                            ? 'คุณทำโจทย์โบนัสของด่านนี้ครบแล้ว'
                            : 'You completed this stage Bonus Challenge.'
                          : th
                          ? 'ตอบคำถามเสริมสั้น ๆ เพื่อเก็บคะแนนที่ขาดให้ผ่านด่าน'
                          : 'Solve a fresh synthesis question from the passage to earn extra points.'}
                      </p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-amber-400">
                      <span>
                        {missionState.bonusCompleted
                          ? th
                            ? 'ดูโจทย์โบนัส'
                            : 'View Bonus Challenge'
                          : th
                          ? 'ทำโจทย์โบนัส'
                          : 'Take Bonus Challenge'}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={allMissionsPassed ? onOpenVault : handleContinueToNext}
                  className={`flex flex-col items-start justify-between rounded-xl border p-5 text-left transition-colors cursor-pointer disabled:opacity-60 ${
                    isPassed
                      ? 'border-emerald-400/50 bg-emerald-500/12 hover:border-emerald-300'
                      : 'glass-well hover:border-white/25'
                  }`}
                >
                  <div>
                    <span
                      className={`inline-flex items-center gap-1.5 text-sm font-bold ${
                        isPassed ? 'text-emerald-300' : 'text-slate-100'
                      }`}
                    >
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {allMissionsPassed
                          ? th
                            ? 'ไปปลดล็อกตู้เซฟสุดท้าย'
                            : 'Open Final Vault'
                          : nextMission
                          ? th
                            ? `ไปด่านที่ ${nextMission.order} ต่อเลย`
                            : `Continue to Mission 0${nextMission.order}`
                          : th
                          ? 'กลับหน้าด่านภารกิจ'
                          : 'Return to Investigation Room'}
                      </span>
                    </span>
                    <p className="mt-2 text-xs leading-relaxed text-slate-300">
                      {isPassed
                        ? th
                          ? 'เก็บรหัสลับของด่านนี้ได้แล้ว ไปลุยด่านถัดไปได้เลย!'
                          : 'Your Secret Code is secured. Advance to the next stage.'
                        : th
                        ? 'ปลดล็อกด่านถัดไปเพื่อเรียนต่อได้ทันที โดยด่านนี้ยังกลับมาเก็บคะแนนให้ผ่านภายหลังได้'
                        : 'Unlock the next stage now and return to pass this mission later.'}
                    </p>
                  </div>
                  <span
                    className={`mt-4 inline-flex items-center gap-1 text-xs font-semibold ${
                      isPassed ? 'text-emerald-300' : 'text-slate-400'
                    }`}
                  >
                    <span>
                      {isPassed
                        ? th
                          ? 'ไปด่านถัดไป'
                          : 'Advance'
                        : th
                        ? 'ไปด่านถัดไปก่อน'
                        : 'Continue Without Mastery'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </button>
              </div>
            </section>

            {/* Wrong Answer Review */}
            {showReviewPanel && wrongQuestions.length > 0 && (
              <section className="glass-panel rounded-2xl p-6 space-y-4">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-100">
                    {th ? 'ทบทวนข้อที่พลาดและขอคำใบ้' : 'Mistake Review & Smart Hints'}
                  </h3>
                  <p className="text-xs text-slate-300">
                    {th
                      ? 'ดูคำใบ้หรือให้ AI ช่วยอธิบายโจทย์ก่อนกลับไปลองตอบใหม่'
                      : 'Unlock targeted hints or ask the AI Tutor before retrying.'}
                  </p>
                </div>

                <div className="space-y-4">
                  {wrongQuestions.map((wq) => {
                    const qp = missionState.questionsProgress[wq.questionId];
                    const origIdx = allMissionQuestions.findIndex(
                      (q) => q.questionId === wq.questionId
                    );
                    return (
                      <div
                        key={wq.questionId}
                        className="glass-well rounded-xl p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-semibold text-amber-400">
                            {th ? `ข้อที่ ${origIdx + 1}` : `Question ${origIdx + 1}`} · {wq.points}{' '}
                            {th ? 'คะแนน' : 'pts'}
                          </span>
                          <span className="font-mono text-slate-400 tabular-nums">
                            {th ? 'คำตอบล่าสุด' : 'Last answer'}:{' '}
                            {qp?.lastSubmittedAnswer || (th ? 'ยังไม่ส่ง' : 'Not submitted')}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-slate-100">{wq.questionText}</p>

                        <div className="flex flex-wrap items-center gap-2">
                          {([1, 2, 3] as const).map((lvl) => {
                            const revealed = qp?.revealedHints.some((h) => h.level === lvl);
                            const key = `${wq.questionId}-${lvl}`;
                            return (
                              <button
                                key={lvl}
                                type="button"
                                data-sfx="none"
                                disabled={revealed || hintLoading !== null}
                                onClick={() => handleRevealHint(wq.questionId, lvl)}
                                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                                  revealed
                                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-300 cursor-default'
                                    : 'glass-btn text-slate-200 cursor-pointer'
                                }`}
                              >
                                {hintLoading === key
                                  ? th
                                    ? 'กำลังเปิด...'
                                    : 'Loading...'
                                  : th
                                  ? `คำใบ้ ${lvl}`
                                  : `Hint ${lvl}`}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() =>
                              onAskAI(
                                'TRANSLATE_QUESTION',
                                wq.questionText,
                                wq.questionText
                              )
                            }
                            className="glass-btn inline-flex items-center gap-1.5 rounded-lg border-amber-400/45 px-3 py-1.5 text-xs font-semibold text-amber-300 cursor-pointer"
                          >
                            <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{th ? 'แปล/อธิบายโจทย์' : 'Explain Question'}</span>
                          </button>
                        </div>

                        {qp && qp.revealedHints.length > 0 && (
                          <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                            {qp.revealedHints.map((h) => (
                              <p key={h.level} className="text-xs text-slate-300">
                                <span className="font-semibold text-amber-400">
                                  {th ? `คำใบ้ ${h.level}` : `Hint ${h.level}`}:
                                </span>{' '}
                                {h.text}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          <aside className="space-y-5 lg:col-span-4">
            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-100">
                {th ? 'กติกาการเรียนรู้แบบ Mastery' : 'Mastery Rules'}
              </h3>
              <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
                <li>
                  ·{' '}
                  {th
                    ? `ผ่านด่าน: ทำคะแนนถึง ${missionState.passScore}/${missionState.maxScore} เพื่อรับรหัสลับ`
                    : `Passed: Reach ${missionState.passScore}/${missionState.maxScore} target to unlock Secret Code`}
                </li>
                <li>
                  ·{' '}
                  {th
                    ? 'Smart Retry: แก้ไขเฉพาะข้อที่พลาดได้ ไม่ต้องทำข้อที่ถูกแล้วใหม่'
                    : 'Smart Retry lets you re-answer only missed items'}
                </li>
                <li>
                  ·{' '}
                  {th
                    ? 'Bonus Challenge: ทำโจทย์เสริมเพื่อเก็บคะแนนเพิ่มได้'
                    : 'Bonus Challenge adds separate extra credit points'}
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </main>
    );
  }

  // =====================================
  // SUB-VIEW 2: BONUS CHALLENGE
  // =====================================
  if (stageView === 'bonus' && missionState?.bonusQuestion) {
    const bq = missionState.bonusQuestion;
    const bp = missionState.bonusProgress;
    const bonusSolved = Boolean(bp?.isCorrect);
    const bonusExhausted =
      (bp?.attemptsUsed ?? 0) >= (bp?.maxAttempts ?? bq.maxAttempts) && !bonusSolved;
    const bonusLocked = bonusSolved || bonusExhausted;

    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {renderTopHeader()}

        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <form
              onSubmit={handleSubmitBonus}
              className="glass-panel rounded-2xl border-amber-400/40 p-6 sm:p-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{th ? 'โจทย์โบนัสพิเศษ' : 'BONUS CHALLENGE'}</span>
                </span>
                <span className="font-mono text-slate-400 tabular-nums">
                  +{bq.points} {th ? 'คะแนน' : 'bonus pts'} ·{' '}
                  {th ? 'ลองไปแล้ว' : 'Attempts'}: {bp?.attemptsUsed ?? 0}/
                  {bp?.maxAttempts ?? bq.maxAttempts}
                </span>
              </div>

              <h2 className="mt-3 font-display text-lg font-semibold leading-snug text-slate-100 sm:text-xl">
                {bq.questionText}
              </h2>

              <div className="mt-6 space-y-3">
                {(bq.questionType === 'MULTIPLE_CHOICE' ||
                  bq.questionType === 'TRUE_FALSE' ||
                  bq.questionType === 'EVIDENCE_SELECTION') && (
                  <div className="space-y-2.5">
                    {bq.options.map((opt, idx) => {
                      const selected = bonusAnswerDraft === opt;
                      const letter = String.fromCharCode(65 + idx);
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={bonusLocked}
                          onClick={() => setBonusAnswerDraft(opt)}
                          className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left text-sm transition-colors ${
                            selected
                              ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                              : 'glass-well text-slate-200 hover:border-white/25'
                          } ${bonusLocked ? 'cursor-default opacity-80' : 'cursor-pointer'}`}
                        >
                          <span
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold ${
                              selected
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-white/10 text-slate-300'
                            }`}
                          >
                            {bq.questionType === 'TRUE_FALSE' ? opt[0] : letter}
                          </span>
                          <span className="leading-relaxed">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {(bq.questionType === 'FILL_BLANKS' || bq.questionType === 'SHORT_ANSWER') && (
                  <div>
                    <label
                      htmlFor="bonus-text-answer"
                      className="block text-xs font-medium text-slate-400"
                    >
                      {th ? 'พิมพ์คำตอบเป็นภาษาอังกฤษ' : 'Type your answer in English'}
                    </label>
                    <input
                      id="bonus-text-answer"
                      type="text"
                      disabled={bonusLocked}
                      value={bonusAnswerDraft}
                      onChange={(e) => setBonusAnswerDraft(e.target.value)}
                      placeholder={th ? 'พิมพ์คำตอบที่นี่...' : 'Type your bonus answer here...'}
                      className="glass-input mt-2 w-full rounded-xl px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 disabled:opacity-70"
                    />
                  </div>
                )}

                {bq.questionType === 'SEQUENCING' && (
                  <div className="space-y-2.5">
                    {bonusSequenceDraft.map((item, idx) => (
                      <div
                        key={item}
                        className="glass-well flex items-center gap-3 rounded-xl p-3.5"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/10 font-mono text-xs font-bold text-amber-400 tabular-nums">
                          {idx + 1}
                        </span>
                        <span className="flex-1 text-sm text-slate-200">{item}</span>
                        {!bonusLocked && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                moveSequenceItem(bonusSequenceDraft, setBonusSequenceDraft, idx, -1)
                              }
                              className="glass-btn rounded-md p-1.5 text-slate-300 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === bonusSequenceDraft.length - 1}
                              onClick={() =>
                                moveSequenceItem(bonusSequenceDraft, setBonusSequenceDraft, idx, 1)
                              }
                              className="glass-btn rounded-md p-1.5 text-slate-300 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {bonusFeedback && (
                <div
                  role="status"
                  className={`mt-5 rounded-xl border p-4 text-sm ${
                    bonusFeedback.type === 'success'
                      ? 'border-emerald-400/50 bg-emerald-500/12 text-emerald-200'
                      : 'border-amber-400/50 bg-amber-500/12 text-amber-100'
                  }`}
                >
                  <p className="font-semibold">{bonusFeedback.message}</p>
                  {bonusFeedback.newlyUnlockedCode && (
                    <p className="mt-1.5 font-mono text-sm font-bold text-amber-300">
                      {th ? 'ปลดล็อกรหัสลับแล้ว:' : 'SECRET CODE UNLOCKED:'} [{' '}
                      {bonusFeedback.newlyUnlockedCode} ]
                    </p>
                  )}
                </div>
              )}

              {bp?.explanation && (
                <div className="glass-well mt-4 rounded-xl p-4">
                  <p className="text-xs font-semibold text-emerald-400">
                    {th ? 'คำอธิบายเพิ่มเติม' : 'Bonus Explanation'}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-300">{bp.explanation}</p>
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
                {!bonusLocked ? (
                  <button
                    type="submit"
                    data-sfx="none"
                    disabled={submitting}
                    className="glass-btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {submitting
                        ? th
                          ? 'กำลังตรวจ...'
                          : 'Checking...'
                        : th
                        ? 'ส่งคำตอบโบนัส'
                        : 'Submit Bonus Answer'}
                    </span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {bonusSolved
                        ? th
                          ? `ได้รับคะแนนโบนัสแล้ว (+${bp?.scoreAwarded ?? bq.points})`
                          : `Bonus Earned (+${bp?.scoreAwarded ?? bq.points} pts)`
                        : th
                        ? 'ครบจำนวนครั้งที่ลองแล้ว'
                        : 'Bonus attempts completed'}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setStageView('summary')}
                  className="glass-btn inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{th ? 'กลับไปหน้าสรุปผล' : 'Back to Mission Summary'}</span>
                </button>
              </div>
            </form>
          </div>

          <aside className="space-y-5 lg:col-span-4">
            <div className="glass-panel rounded-2xl p-5">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <h3 className="font-display text-base font-semibold text-slate-100">
                  {th ? 'คำใบ้โจทย์โบนัส' : 'Bonus Hints'}
                </h3>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                {([1, 2, 3] as const).map((lvl) => {
                  const revealed = bp?.revealedHints.some((h) => h.level === lvl);
                  const key = `${bq.questionId}-${lvl}`;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      data-sfx="none"
                      disabled={revealed || hintLoading !== null}
                      onClick={() => handleRevealHint(bq.questionId, lvl)}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                        revealed
                          ? 'border-amber-400/45 bg-amber-500/15 text-amber-300 cursor-default'
                          : 'glass-btn text-slate-200 cursor-pointer'
                      }`}
                    >
                      {hintLoading === key ? '...' : th ? `คำใบ้ ${lvl}` : `Hint ${lvl}`}
                    </button>
                  );
                })}
              </div>
              {bp && bp.revealedHints.length > 0 && (
                <div className="mt-4 space-y-2.5">
                  {bp.revealedHints.map((h) => (
                    <div
                      key={h.level}
                      className="glass-well rounded-lg p-3 text-xs leading-relaxed text-slate-200"
                    >
                      <span className="font-semibold text-amber-400">
                        {th ? `คำใบ้ ${h.level}:` : `Hint ${h.level}:`}
                      </span>{' '}
                      {h.text}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      </main>
    );
  }

  // =====================================
  // SUB-VIEW 3: QUIZ QUESTIONS (Easy Mode Default!)
  // =====================================
  if (!currentQuestion) {
    return null;
  }

  const effectiveMaxAttempts = currentProg?.maxAttempts ?? currentQuestion.maxAttempts;
  const isSolved = Boolean(currentProg?.isCorrect);
  const attemptsExhausted =
    (currentProg?.attemptsUsed ?? 0) >= effectiveMaxAttempts && !isSolved;
  const lockedInput = isSolved || attemptsExhausted;
  const revealedHintCount = currentProg?.revealedHints.length ?? 0;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {renderTopHeader()}

      {wrongOnlyFilter && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <span className="inline-flex items-center gap-2 font-medium">
            <RotateCcw className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            <span>
              {th
                ? `โหมดแก้ตัวอัจฉริยะ: แสดงเฉพาะข้อที่ยังตอบไม่ถูก (${visibleQuestions.length} ข้อ)`
                : `Smart Retry Mode: Showing only missed question(s) (${visibleQuestions.length} remaining).`}
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              setWrongOnlyFilter(false);
              setActiveQuestionIdx(0);
            }}
            className="font-semibold text-amber-300 hover:underline cursor-pointer"
          >
            {th ? 'แสดงทุกข้อ' : 'Show All Questions'}
          </button>
        </div>
      )}

      {/* Question Stepper Buttons */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {visibleQuestions.map((q, idx) => {
            const qp = missionState?.questionsProgress[q.questionId];
            const active = idx === activeQuestionIdx;
            const origNum =
              allMissionQuestions.findIndex((item) => item.questionId === q.questionId) + 1;
            return (
              <button
                key={q.questionId}
                type="button"
                onClick={() => setActiveQuestionIdx(idx)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'glass-btn-primary border-amber-300'
                    : qp?.isCorrect
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                    : (qp?.attemptsUsed || 0) > 0
                    ? 'border-orange-400/40 bg-orange-500/10 text-orange-300'
                    : 'glass-btn text-slate-200'
                }`}
              >
                <span>{th ? `ข้อ ${origNum}` : `Q${origNum}`}</span>
                {qp?.isCorrect && !active && (
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        {speechOk && (
          <button
            type="button"
            onClick={() => setSlowAudio((s) => !s)}
            className={`glass-btn rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
              slowAudio ? 'border-amber-400/60 text-amber-300' : 'text-slate-300'
            }`}
          >
            {th
              ? slowAudio
                ? 'เสียงอ่าน: ช้า (0.7x)'
                : 'เสียงอ่าน: ปกติ (0.9x)'
              : slowAudio
              ? 'Audio: Slow (0.7x)'
              : 'Audio: Normal (0.9x)'}
          </button>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Main Focused Workspace */}
        <div className={easyMode ? 'lg:col-span-12 max-w-4xl mx-auto w-full space-y-5' : showPassagePeek ? 'lg:col-span-7 space-y-5' : 'lg:col-span-8 space-y-5'}>
          {/* Easy Mode Inline Focused Passage Clue + Tappable Vocabulary + Listen */}
          {easyMode && focusedPassage && (
            <section className="glass-panel rounded-2xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-amber-400">
                  {th
                    ? `🔎 อ่านเบาะแสจากย่อหน้าที่ ${focusedPassage.paragraphNumber} แล้วตอบคำถาม`
                    : `🔎 Clue from Paragraph ${focusedPassage.paragraphNumber}`}
                </div>
                <div className="flex items-center gap-2">
                  {speechOk && (
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleSpeak(
                          `clue-${focusedPassage.passageId}`,
                          focusedPassage.englishText
                        )
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        speakingId === `clue-${focusedPassage.passageId}`
                          ? 'glass-btn-primary border-amber-300'
                          : 'glass-btn text-amber-300'
                      }`}
                    >
                      {speakingId === `clue-${focusedPassage.passageId}` ? (
                        <>
                          <Square className="h-3 w-3 fill-current" />
                          <span>{th ? 'หยุดเสียง' : 'Stop'}</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3.5 w-3.5" />
                          <span>{th ? 'ฟังเสียงอ่าน' : 'Listen'}</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenReadingRoom}
                    className="text-xs font-medium text-slate-300 hover:text-amber-300 cursor-pointer"
                  >
                    {th ? 'อ่านทุกย่อหน้า →' : 'Full Reading →'}
                  </button>
                </div>
              </div>

              <p className="mt-3 text-base leading-relaxed text-slate-100 sm:text-lg">
                {renderHighlightedText(focusedPassage.englishText)}
              </p>

              {focusedParaVocab.length > 0 && (
                <div className="mt-4 border-t border-white/10 pt-3">
                  <p className="text-xs text-slate-400">
                    {th ? 'แตะคำศัพท์เพื่อดูความหมายและตัวอย่าง:' : 'Tap vocabulary to learn:'}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {focusedParaVocab.map((v) => {
                      const active = selectedClueVocab?.vocabId === v.vocabId;
                      return (
                        <button
                          key={v.vocabId}
                          type="button"
                          data-sfx="none"
                          onClick={() => {
                            playVocabTap(lessonTheme);
                            setSelectedClueVocab(active ? null : v);
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'border-amber-300 bg-amber-400 text-slate-950 font-semibold'
                              : 'glass-btn text-slate-200'
                          }`}
                        >
                          {v.word} = {v.thaiMeaning}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedClueVocab && (
                <div className="glass-well mt-3 flex items-start justify-between gap-2 rounded-xl border-amber-400/45 p-3.5 text-xs">
                  <div>
                    <p className="font-semibold text-amber-300">
                      {selectedClueVocab.word} ({selectedClueVocab.partOfSpeech}) ={' '}
                      {selectedClueVocab.thaiMeaning}
                    </p>
                    <p className="mt-1 text-slate-200">{selectedClueVocab.englishMeaning}</p>
                    <p className="mt-1 italic text-slate-400">
                      “{selectedClueVocab.exampleSentence}”
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedClueVocab(null)}
                    aria-label="Close word card"
                    className="p-1 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Question Card */}
          <form
            onSubmit={handleSubmit}
            className="glass-panel rounded-2xl p-6 sm:p-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span className="font-medium text-amber-400">
                {th
                  ? 'อ่านคำถามภาษาอังกฤษด้านล่าง แล้วเลือกคำตอบที่ถูกต้อง'
                  : currentQuestion.questionType.replace('_', ' ')}
              </span>
              <span className="tabular-nums">
                {currentQuestion.points} {th ? 'คะแนน' : 'pts'} ·{' '}
                {th ? 'ลองไปแล้ว' : 'Attempts'}: {currentProg?.attemptsUsed ?? 0}/
                {effectiveMaxAttempts}
              </span>
            </div>

            <div className="mt-3 flex items-start justify-between gap-3">
              <h2 className="font-display text-lg font-semibold leading-snug text-slate-100 sm:text-xl">
                {currentQuestion.questionText}
              </h2>
              {speechOk && (
                <button
                  type="button"
                  onClick={() =>
                    handleToggleSpeak(
                      `q-${currentQuestion.questionId}`,
                      currentQuestion.questionText
                    )
                  }
                  title={th ? 'ฟังเสียงคำถาม' : 'Listen to question'}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                    speakingId === `q-${currentQuestion.questionId}`
                      ? 'glass-btn-primary border-amber-300'
                      : 'glass-btn text-amber-300'
                  }`}
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{th ? 'ฟังโจทย์' : 'Listen'}</span>
                </button>
              )}
            </div>

            {/* Pre-Answer Helper Bar in Easy Mode (Hint + Explain/Translate Question without spoiling) */}
            {easyMode && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-sfx="none"
                  disabled={revealedHintCount >= 3 || hintLoading !== null}
                  onClick={handleQuickNextHint}
                  className="glass-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-amber-300 disabled:opacity-50 cursor-pointer"
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  <span>
                    {hintLoading
                      ? th
                        ? 'กำลังเปิดคำใบ้...'
                        : 'Loading hint...'
                      : revealedHintCount >= 3
                      ? th
                        ? 'เปิดคำใบ้ครบ 3 ขั้นแล้ว'
                        : 'All 3 Hints Shown'
                      : th
                      ? `ขอคำใบ้ (${revealedHintCount}/3)`
                      : `Get Hint (${revealedHintCount}/3)`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onAskAI(
                      'TRANSLATE_QUESTION',
                      currentQuestion.questionText,
                      currentQuestion.questionText
                    )
                  }
                  className="glass-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-amber-300 cursor-pointer"
                >
                  <Languages className="h-3.5 w-3.5 text-amber-400" />
                  <span>{th ? 'แปล/อธิบายโจทย์' : 'Explain Question'}</span>
                </button>
              </div>
            )}

            {/* Inline Hints revealed in Easy Mode */}
            {easyMode && currentProg && currentProg.revealedHints.length > 0 && (
              <div className="glass-well mt-3 space-y-2 rounded-xl border-amber-400/35 p-3.5">
                {currentProg.revealedHints.map((h) => (
                  <p key={h.level} className="text-xs leading-relaxed text-slate-200">
                    <span className="font-semibold text-amber-400">
                      {th ? `คำใบ้ ${h.level}:` : `Hint ${h.level}:`}
                    </span>{' '}
                    {h.text}
                  </p>
                ))}
              </div>
            )}

            {/* Question Type Input Renderers */}
            <div className="mt-6 space-y-3">
              {(currentQuestion.questionType === 'MULTIPLE_CHOICE' ||
                currentQuestion.questionType === 'TRUE_FALSE' ||
                currentQuestion.questionType === 'EVIDENCE_SELECTION') && (
                <div className="space-y-2.5">
                  {currentQuestion.options.map((opt, idx) => {
                    const selected = answerDraft === opt;
                    const letter = String.fromCharCode(65 + idx);
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={lockedInput}
                        onClick={() => setAnswerDraft(opt)}
                        className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left text-sm transition-colors ${
                          selected
                            ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                            : 'glass-well text-slate-200 hover:border-white/25'
                        } ${lockedInput ? 'cursor-default opacity-80' : 'cursor-pointer'}`}
                      >
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold ${
                            selected
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-white/10 text-slate-300'
                          }`}
                        >
                          {currentQuestion.questionType === 'TRUE_FALSE' ? opt[0] : letter}
                        </span>
                        <span className="leading-relaxed">{opt}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {(currentQuestion.questionType === 'FILL_BLANKS' ||
                currentQuestion.questionType === 'SHORT_ANSWER') && (
                <div>
                  <label
                    htmlFor="text-answer"
                    className="block text-xs font-medium text-slate-400"
                  >
                    {currentQuestion.questionType === 'FILL_BLANKS'
                      ? th
                        ? 'พิมพ์คำภาษาอังกฤษที่หายไปจากบทอ่าน'
                        : 'Type the missing word from the passage'
                      : th
                      ? 'พิมพ์คำตอบภาษาอังกฤษสั้น ๆ'
                      : 'Write a concise answer in English'}
                  </label>
                  <input
                    id="text-answer"
                    type="text"
                    disabled={lockedInput}
                    value={answerDraft}
                    onChange={(e) => setAnswerDraft(e.target.value)}
                    placeholder={th ? 'พิมพ์คำตอบภาษาอังกฤษที่นี่...' : 'Type your answer here...'}
                    className="glass-input mt-2 w-full rounded-xl px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 disabled:opacity-70"
                  />
                </div>
              )}

              {currentQuestion.questionType === 'SEQUENCING' && (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-400">
                    {th
                      ? `กดลูกศร ขึ้น / ลง เพื่อเรียงเหตุการณ์จากก่อนไปหลัง (1 = เกิดก่อน, ${sequenceDraft.length} = เกิดทีหลัง):`
                      : `Use the Up / Down arrows to put the events in order (1 = first, ${sequenceDraft.length} = last):`}
                  </p>
                  {sequenceDraft.map((item, idx) => (
                    <div
                      key={item}
                      className="glass-well flex items-center gap-3 rounded-xl p-3.5"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/10 font-mono text-xs font-bold text-amber-400 tabular-nums">
                        {idx + 1}
                      </span>
                      <span className="flex-1 text-sm text-slate-200">{item}</span>
                      {!lockedInput && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              moveSequenceItem(sequenceDraft, setSequenceDraft, idx, -1)
                            }
                            aria-label={`Move item ${idx + 1} up`}
                            className="glass-btn rounded-md p-1.5 text-slate-300 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === sequenceDraft.length - 1}
                            onClick={() =>
                              moveSequenceItem(sequenceDraft, setSequenceDraft, idx, 1)
                            }
                            aria-label={`Move item ${idx + 1} down`}
                            className="glass-btn rounded-md p-1.5 text-slate-300 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Feedback & Explanation */}
            {feedback && (
              <div
                role="status"
                className={`mt-5 rounded-xl border p-4 text-sm ${
                  feedback.type === 'success'
                    ? 'border-emerald-400/50 bg-emerald-500/12 text-emerald-200'
                    : 'border-amber-400/50 bg-amber-500/12 text-amber-100'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {feedback.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  )}
                  <div>
                    <p className="font-semibold">{feedback.message}</p>
                    {feedback.newlyUnlockedCode && (
                      <p className="mt-1.5 font-mono text-sm font-bold text-amber-300">
                        {th ? 'ผ่านด่านแล้ว! ปลดล็อกรหัสลับ:' : 'MISSION MASTERED! SECRET CODE:'} [{' '}
                        {feedback.newlyUnlockedCode} ]
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {currentProg?.explanation && (
              <div className="glass-well mt-4 rounded-xl p-4">
                <p className="text-xs font-semibold text-emerald-400">
                  {th ? 'คำอธิบายเฉลย' : 'Case Explanation'}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-300">
                  {currentProg.explanation}
                </p>
              </div>
            )}

            {/* Submit & Navigation Footer */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
              {!lockedInput ? (
                <button
                  type="submit"
                  data-sfx="none"
                  disabled={submitting}
                  className="glass-btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {submitting
                      ? th
                        ? 'กำลังตรวจ...'
                        : 'Checking...'
                      : th
                      ? 'ส่งคำตอบ'
                      : 'Submit Answer'}
                  </span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isSolved
                      ? th
                        ? `ตอบถูกแล้ว (+${currentProg?.scoreAwarded ?? 0} คะแนน)`
                        : `Solved (+${currentProg?.scoreAwarded ?? 0} pts)`
                      : th
                      ? 'ใช้โอกาสครบแล้วในรอบนี้'
                      : 'Attempts used for this round'}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {activeQuestionIdx < visibleQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setActiveQuestionIdx((i) => i + 1)}
                    className="glass-btn inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    <span>{th ? 'ข้อถัดไป' : 'Next Question'}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}

                {(activeQuestionIdx === visibleQuestions.length - 1 ||
                  allMainResolved ||
                  allMainAttempted) && (
                  <button
                    type="button"
                    onClick={() => setStageView('summary')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      missionState?.passed
                        ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                        : 'glass-btn border-amber-400/60 text-amber-200'
                    }`}
                  >
                    <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {missionState?.passed
                        ? th
                          ? 'ดูผล & ไปด่านถัดไป'
                          : 'View Result & Advance'
                        : th
                        ? 'ดูคะแนน & เลือกขั้นต่อไป'
                        : 'View Performance & Next Move'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>

        {/* Full-View Right Column (when Easy Mode is toggled OFF) */}
        {!easyMode && (
          <aside className={`space-y-5 ${showPassagePeek ? 'lg:col-span-5' : 'lg:col-span-4'}`}>
            {showPassagePeek && (
              <div className="glass-panel max-h-96 overflow-y-auto rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-amber-400">
                    {th ? 'เนื้อเรื่องย่อ' : 'Passage Quick Reference'}
                  </h3>
                  <button
                    type="button"
                    onClick={onOpenReadingRoom}
                    className="text-xs text-slate-400 hover:text-amber-300 cursor-pointer"
                  >
                    {th ? 'เปิดห้องอ่านเต็ม →' : 'Open Full Room →'}
                  </button>
                </div>
                {passages.map((p) => (
                  <div key={p.passageId} className="text-xs leading-relaxed text-slate-300">
                    <span className="font-mono font-semibold text-amber-400">
                      [P{p.paragraphNumber}]
                    </span>{' '}
                    {p.englishText}
                  </div>
                ))}
              </div>
            )}

            <div className="glass-panel rounded-2xl p-5">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <h3 className="font-display text-base font-semibold text-slate-100">
                  {th ? 'คำใบ้ 3 ระดับ' : '3-Level Hint System'}
                </h3>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                {([1, 2, 3] as const).map((lvl) => {
                  const revealed = currentProg?.revealedHints.some((h) => h.level === lvl);
                  const key = `${currentQuestion.questionId}-${lvl}`;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      data-sfx="none"
                      disabled={revealed || hintLoading !== null}
                      onClick={() => handleRevealHint(currentQuestion.questionId, lvl)}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                        revealed
                          ? 'border-amber-400/45 bg-amber-500/15 text-amber-300 cursor-default'
                          : 'glass-btn text-slate-200 cursor-pointer'
                      }`}
                    >
                      {hintLoading === key ? '...' : th ? `คำใบ้ ${lvl}` : `Hint ${lvl}`}
                    </button>
                  );
                })}
              </div>

              {currentProg && currentProg.revealedHints.length > 0 && (
                <div className="mt-4 space-y-2.5">
                  {currentProg.revealedHints.map((h) => (
                    <div
                      key={h.level}
                      className="glass-well rounded-lg p-3 text-xs leading-relaxed text-slate-200"
                    >
                      <span className="font-semibold text-amber-400">
                        {th ? `คำใบ้ ${h.level}:` : `Hint ${h.level}:`}
                      </span>{' '}
                      {h.text}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-100">
                {th ? 'ผู้ช่วย AI อธิบายโจทย์' : 'AI Learning Assistant'}
              </h3>
              <button
                type="button"
                onClick={() =>
                  onAskAI(
                    'TRANSLATE_QUESTION',
                    currentQuestion.questionText,
                    currentQuestion.questionText
                  )
                }
                className="glass-btn inline-flex w-full items-center justify-center gap-2 rounded-lg border-amber-400/45 px-4 py-2.5 text-xs font-semibold text-amber-300 cursor-pointer"
              >
                <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{th ? 'แปล / อธิบายโจทย์เป็นภาษาไทย' : 'Explain Question'}</span>
              </button>
            </div>
          </aside>
        )}
      </div>
    </main>
  );
};
