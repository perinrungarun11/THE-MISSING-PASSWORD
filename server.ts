import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { PDFParse } from 'pdf-parse';
import { createServer as createViteServer } from 'vite';
import { loadDatabase, withDatabaseLock } from './server/db';
import {
  generateMissionsFromPassage,
  generateReadingAssistance,
  suggestVocabularyFromPassage,
  translateParagraphsToThai,
  AIPromptType,
} from './server/ai';
import type {
  Activity,
  AnalyticsOverview,
  AnswerKey,
  FullActivityRecord,
  MasteryStatus,
  Mission,
  MissionProgressState,
  Passage,
  Question,
  QuestionProgress,
  SafeActivity,
  SafeMission,
  StudentSessionPayload,
  VocabularyItem,
} from './src/types';

const PORT = Number(process.env.PORT) || 3000;

interface TeacherTokenPayload {
  email: string;
  name: string;
  role: string;
  expiresAt: number;
}

const SECRET_FILE = path.resolve(process.cwd(), 'data', '.teacher_secret');
let cachedSecret: string | null = null;

function getTeacherTokenSecret(): string {
  if (cachedSecret) return cachedSecret;
  if (process.env.TEACHER_TOKEN_SECRET) {
    cachedSecret = process.env.TEACHER_TOKEN_SECRET;
    return cachedSecret;
  }
  const dir = path.dirname(SECRET_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (fs.existsSync(SECRET_FILE)) {
    const existing = fs.readFileSync(SECRET_FILE, 'utf-8').trim();
    if (existing.length >= 32) {
      cachedSecret = existing;
      return cachedSecret;
    }
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, generated, 'utf-8');
  cachedSecret = generated;
  return cachedSecret;
}

function signTeacherToken(payload: TeacherTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getTeacherTokenSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyTeacherToken(token: string): TeacherTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getTeacherTokenSecret())
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as TeacherTokenPayload;
    if (!parsed?.email || typeof parsed.expiresAt !== 'number' || parsed.expiresAt < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

function sanitizeActivity(act: Activity): SafeActivity {
  return {
    activityId: act.activityId,
    title: act.title,
    unit: act.unit,
    level: act.level,
    missionCode: act.missionCode,
    timeLimit: act.timeLimit,
    status: act.status,
    sequentialMissions: act.sequentialMissions,
    caseNumber: act.caseNumber,
    briefingSummary: act.briefingSummary,
    objective: act.objective,
    difficultyMode: act.difficultyMode || 'easy',
    coverImage: act.coverImage,
    soundTheme: act.soundTheme,
    passwordLength: act.finalPassword.length,
  };
}

function normalizeText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:"'()]/g, '')
    .replace(/\s+/g, ' ');
}

function evaluateAnswer(question: Question, key: AnswerKey, rawSubmitted: string): boolean {
  if (question.questionType === 'SEQUENCING') {
    try {
      const expected: string[] = JSON.parse(key.correctAnswer);
      const submitted: string[] = JSON.parse(rawSubmitted);
      if (!Array.isArray(expected) || !Array.isArray(submitted)) return false;
      if (expected.length !== submitted.length) return false;
      return expected.every((val, idx) => normalizeText(val) === normalizeText(submitted[idx] ?? ''));
    } catch {
      return false;
    }
  }

  const submittedNorm = normalizeText(rawSubmitted);
  if (!submittedNorm) return false;

  if (question.questionType === 'SHORT_ANSWER') {
    const exactMatch = normalizeText(key.correctAnswer) === submittedNorm;
    if (exactMatch) return true;
    // Flexible keyword/phrase matching against teacher-defined acceptedAnswers
    if (key.acceptedAnswers && key.acceptedAnswers.length > 0) {
      return key.acceptedAnswers.some((kw) => submittedNorm.includes(normalizeText(kw)));
    }
    return false;
  }

  if (question.questionType === 'FILL_BLANKS') {
    if (normalizeText(key.correctAnswer) === submittedNorm) return true;
    return (key.acceptedAnswers || []).some((a) => normalizeText(a) === submittedNorm);
  }

  // MULTIPLE_CHOICE, TRUE_FALSE, EVIDENCE_SELECTION
  return normalizeText(key.correctAnswer) === submittedNorm;
}

function ensureMissionProgressRecord(
  db: ReturnType<typeof loadDatabase>,
  playerId: string,
  missionId: string
) {
  if (!db.missionProgressRecords) {
    db.missionProgressRecords = [];
  }
  let rec = db.missionProgressRecords.find(
    (r) => r.playerId === playerId && r.missionId === missionId
  );
  if (!rec) {
    rec = {
      playerId,
      missionId,
      retryCount: 0,
      extraAttemptsByQuestion: {},
      continuedWithoutMastery: false,
      bonusScore: 0,
      completedAt: null,
    };
    db.missionProgressRecords.push(rec);
  }
  return rec;
}

function buildQuestionProgress(
  db: ReturnType<typeof loadDatabase>,
  playerId: string,
  q: Question,
  extraAttemptsGranted: number
): QuestionProgress {
  const qResults = db.results.filter(
    (r) => r.playerId === playerId && r.questionId === q.questionId
  );
  const correctResult = qResults.find((r) => r.isCorrect);
  const firstAttemptScore = qResults.length > 0 ? qResults[0].scoreAwarded : 0;
  const bestScore = qResults.reduce((max, r) => Math.max(max, r.scoreAwarded), 0);

  const revealedLevels = db.hintLogs
    .filter((h) => h.playerId === playerId && h.questionId === q.questionId)
    .map((h) => h.hintLevel);

  const revealedHints = Array.from(new Set(revealedLevels))
    .sort((a, b) => a - b)
    .map((lvl) => ({
      level: lvl,
      text: lvl === 1 ? q.hint1 : lvl === 2 ? q.hint2 : q.hint3,
    }));

  const lastResult = qResults[qResults.length - 1];
  const key = db.answerKeys.find((k) => k.questionId === q.questionId);
  const effectiveMax = q.maxAttempts + extraAttemptsGranted;
  const showExplanation = Boolean(correctResult) || qResults.length >= effectiveMax;

  return {
    questionId: q.questionId,
    attemptsUsed: qResults.length,
    maxAttempts: effectiveMax,
    extraAttemptsGranted,
    isCorrect: Boolean(correctResult),
    firstAttemptScore,
    bestScore,
    scoreAwarded: bestScore,
    lastSubmittedAnswer: lastResult ? lastResult.submittedAnswer : null,
    revealedHints,
    explanation: showExplanation && key ? key.explanation : null,
  };
}

function buildStudentPayload(db: ReturnType<typeof loadDatabase>, sessionId: string): StudentSessionPayload | null {
  const session = db.participants.find((p) => p.sessionId === sessionId);
  if (!session) return null;

  const activity = db.activities.find((a) => a.activityId === session.activityId);
  if (!activity) return null;

  const passages = db.passages
    .filter((p) => p.activityId === activity.activityId)
    .sort((a, b) => a.paragraphNumber - b.paragraphNumber);

  const vocabulary = db.vocabulary.filter((v) => v.activityId === activity.activityId);

  const missionsRaw = db.missions
    .filter((m) => m.activityId === activity.activityId)
    .sort((a, b) => a.order - b.order);

  const questionsByMission: Record<string, Question[]> = {};
  const safeMissions: SafeMission[] = [];
  const missionProgress: Record<string, MissionProgressState> = {};

  let totalScore = 0;
  let firstAttemptTotalScore = 0;
  let bonusTotalScore = 0;
  let maxTotalScore = 0;
  let totalRetriesUsed = 0;

  const playerCompletions = db.missionCompletions.filter((c) => c.playerId === session.playerId);

  missionsRaw.forEach((m, idx) => {
    const mainQs = db.questions.filter((q) => q.missionId === m.missionId && !q.isBonus);
    const bonusQ = db.questions.find((q) => q.missionId === m.missionId && q.isBonus) || null;
    questionsByMission[m.missionId] = mainQs;
    const missionMax = mainQs.reduce((sum, q) => sum + q.points, 0);
    maxTotalScore += missionMax;

    safeMissions.push({
      missionId: m.missionId,
      activityId: m.activityId,
      missionTitle: m.missionTitle,
      missionType: m.missionType,
      order: m.order,
      passScore: m.passScore,
      description: m.description,
      totalPoints: missionMax,
      questionCount: mainQs.length,
      hasBonusChallenge: Boolean(bonusQ),
    });

    const progRec = (db.missionProgressRecords || []).find(
      (r) => r.playerId === session.playerId && r.missionId === m.missionId
    );
    const retryCount = progRec?.retryCount || 0;
    totalRetriesUsed += retryCount;

    const questionsProgress: Record<string, QuestionProgress> = {};
    let firstAttemptScore = 0;
    let bestScore = 0;
    let currentScore = 0;

    mainQs.forEach((q) => {
      const extra = progRec?.extraAttemptsByQuestion?.[q.questionId] || 0;
      const qp = buildQuestionProgress(db, session.playerId, q, extra);
      questionsProgress[q.questionId] = qp;
      firstAttemptScore += qp.firstAttemptScore;
      bestScore += qp.bestScore;

      const qResults = db.results.filter(
        (r) => r.playerId === session.playerId && r.questionId === q.questionId
      );
      currentScore += qResults.length > 0 ? qResults[qResults.length - 1].scoreAwarded : 0;
    });

    const bonusProgress = bonusQ
      ? buildQuestionProgress(db, session.playerId, bonusQ, 0)
      : null;
    const bonusScore = bonusProgress ? bonusProgress.bestScore : progRec?.bonusScore || 0;
    const masteryScore = Math.min(missionMax, bestScore + bonusScore);

    firstAttemptTotalScore += firstAttemptScore;
    bonusTotalScore += bonusScore;
    totalScore += masteryScore;

    const scorePercent = missionMax > 0 ? Math.round((masteryScore / missionMax) * 100) : 0;
    const passPercent = missionMax > 0 ? Math.round((m.passScore / missionMax) * 100) : 0;
    const pointsNeeded = Math.max(0, m.passScore - masteryScore);

    const completion = playerCompletions.find((c) => c.missionId === m.missionId);
    const passed = Boolean(completion) || masteryScore >= m.passScore;

    const allMainAttempted =
      mainQs.length > 0 &&
      mainQs.every((q) => (questionsProgress[q.questionId]?.attemptsUsed || 0) > 0);
    const allMainFinished =
      mainQs.length > 0 &&
      mainQs.every((q) => {
        const qp = questionsProgress[q.questionId];
        return qp && (qp.isCorrect || qp.attemptsUsed >= qp.maxAttempts);
      });

    const completed = passed || Boolean(progRec?.continuedWithoutMastery) || allMainFinished;

    let masteryStatus: MasteryStatus = 'IN_PROGRESS';
    if (passed && scorePercent >= 90) {
      masteryStatus = 'EXCELLENT';
    } else if (passed) {
      masteryStatus = 'PASSED';
    } else if (progRec?.continuedWithoutMastery) {
      masteryStatus = 'NOT_MASTERED';
    } else if (!allMainAttempted) {
      masteryStatus = 'IN_PROGRESS';
    } else if (passPercent - scorePercent <= 10) {
      masteryStatus = 'ALMOST_THERE';
    } else {
      masteryStatus = 'NEED_PRACTICE';
    }

    // Flexible Progression (FR-18): unlock next mission once previous mission is EITHER mastered OR completed/continued
    let unlocked = true;
    if (activity.sequentialMissions && idx > 0) {
      const prevMission = missionsRaw[idx - 1];
      const prevProgress = missionProgress[prevMission.missionId];
      unlocked = Boolean(prevProgress?.passed) || Boolean(prevProgress?.completed);
    }

    missionProgress[m.missionId] = {
      missionId: m.missionId,
      score: masteryScore,
      firstAttemptScore,
      bestScore,
      currentScore,
      bonusScore,
      masteryScore,
      maxScore: missionMax,
      passScore: m.passScore,
      scorePercent,
      passPercent,
      pointsNeeded,
      retryCount,
      attemptNumber: retryCount + 1,
      masteryStatus,
      unlocked,
      completed,
      passed,
      bonusCompleted: Boolean(bonusProgress?.isCorrect),
      secretCode: passed ? m.secretCode : null, // NEVER expose secretCode unless mission is mastered
      completedAt: completion ? completion.completedAt : progRec?.completedAt || null,
      questionsProgress,
      bonusQuestion: bonusQ,
      bonusProgress,
    };
  });

  const collectedCodes = missionsRaw
    .filter((m) => missionProgress[m.missionId]?.passed)
    .map((m) => ({
      missionId: m.missionId,
      order: m.order,
      missionTitle: m.missionTitle,
      code: m.secretCode,
      unlockedAt: missionProgress[m.missionId].completedAt || session.startedAt,
    }));

  const totalHintsUsed = db.hintLogs.filter((h) => h.playerId === session.playerId).length;

  return {
    session,
    activity: sanitizeActivity(activity),
    passages,
    vocabulary,
    missions: safeMissions,
    questionsByMission,
    missionProgress,
    collectedCodes,
    aiQuotaLimit: db.settings.defaultAiQuotaPerSession,
    totalScore,
    firstAttemptTotalScore,
    bonusTotalScore,
    maxTotalScore,
    totalHintsUsed,
    totalRetriesUsed,
  };
}

function requireTeacherAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Teacher authorization required.' });
    return;
  }
  const session = verifyTeacherToken(token);
  if (!session) {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  (req as Request & { teacherUser?: TeacherTokenPayload }).teacherUser = session;
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Ensure initial DB exists on startup
  loadDatabase();

  // ==========================
  // PUBLIC & STUDENT ENDPOINTS
  // ==========================

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/public/cases', (_req, res) => {
    const db = loadDatabase();
    const published = db.activities
      .filter((a) => a.status === 'Published')
      .map(sanitizeActivity);
    res.json({ cases: published });
  });

  app.post('/api/student/join', async (req, res) => {
    const { missionCode, studentName, studentCode, teamName } = req.body as {
      missionCode?: string;
      studentName?: string;
      studentCode?: string;
      teamName?: string;
    };

    const codeClean = (missionCode || '').trim().toUpperCase();
    const nameClean = (studentName || '').trim();
    const teamClean = (teamName || '').trim() || 'Solo Detective';
    const studentIdClean = (studentCode || '').trim();

    if (!codeClean) {
      res.status(400).json({ error: 'Please enter a Mission Code (e.g. LIGHT14).' });
      return;
    }
    if (!nameClean) {
      res.status(400).json({ error: 'Please enter your Student Name or ID.' });
      return;
    }

    const result = await withDatabaseLock((db) => {
      const activity = db.activities.find(
        (a) => a.missionCode.toUpperCase() === codeClean && a.status === 'Published'
      );
      if (!activity) {
        return { error: 'Mission Code not found or activity is currently closed.' };
      }

      const playerId = makeId('PLR');
      const sessionId = makeId('SESS');
      db.participants.push({
        playerId,
        sessionId,
        activityId: activity.activityId,
        studentName: nameClean,
        studentCode: studentIdClean,
        teamName: teamClean,
        startedAt: new Date().toISOString(),
        completedAt: null,
        finalUnlocked: false,
        finalUnlockAttempts: 0,
        aiRequestsUsed: 0,
      });

      const payload = buildStudentPayload(db, sessionId);
      return { payload };
    });

    if ('error' in result) {
      res.status(404).json({ error: result.error });
      return;
    }

    res.json(result.payload);
  });

  app.get('/api/student/session/:sessionId', (req, res) => {
    const db = loadDatabase();
    const payload = buildStudentPayload(db, req.params.sessionId);
    if (!payload) {
      res.status(404).json({ error: 'Mission session not found or expired.' });
      return;
    }
    res.json(payload);
  });

  app.post('/api/student/submit-answer', async (req, res) => {
    const { sessionId, missionId, questionId, answer, submissionId } = req.body as {
      sessionId?: string;
      missionId?: string;
      questionId?: string;
      answer?: string;
      submissionId?: string;
    };

    if (!sessionId || !missionId || !questionId || answer === undefined) {
      res.status(400).json({ error: 'Missing required submission fields.' });
      return;
    }

    const subId = submissionId || makeId('SUB');

    const outcome = await withDatabaseLock((db) => {
      const session = db.participants.find((p) => p.sessionId === sessionId);
      if (!session) return { status: 404, error: 'Invalid session.' };

      const mission = db.missions.find(
        (m) => m.missionId === missionId && m.activityId === session.activityId
      );
      if (!mission) return { status: 404, error: 'Mission not found.' };

      const question = db.questions.find(
        (q) => q.questionId === questionId && q.missionId === missionId
      );
      if (!question) return { status: 404, error: 'Question not found.' };

      const key = db.answerKeys.find((k) => k.questionId === questionId);
      if (!key) return { status: 500, error: 'Answer key missing on server.' };

      // Check idempotency via submissionId
      const existingSub = db.results.find((r) => r.submissionId === subId);
      if (existingSub) {
        const payload = buildStudentPayload(db, sessionId);
        return {
          status: 200,
          data: {
            isCorrect: existingSub.isCorrect,
            scoreAwarded: existingSub.scoreAwarded,
            explanation: existingSub.isCorrect ? key.explanation : null,
            duplicatePrevented: true,
            payload,
          },
        };
      }

      const previousAttempts = db.results.filter(
        (r) => r.playerId === session.playerId && r.questionId === questionId
      );
      const alreadySolved = previousAttempts.some((r) => r.isCorrect);
      if (alreadySolved) {
        const payload = buildStudentPayload(db, sessionId);
        return {
          status: 200,
          data: {
            isCorrect: true,
            scoreAwarded: previousAttempts.find((r) => r.isCorrect)?.scoreAwarded ?? question.points,
            explanation: key.explanation,
            payload,
          },
        };
      }

      const progRec = (db.missionProgressRecords || []).find(
        (r) => r.playerId === session.playerId && r.missionId === missionId
      );
      const extraGranted = progRec?.extraAttemptsByQuestion?.[questionId] || 0;
      const effectiveMax = question.maxAttempts + extraGranted;

      if (previousAttempts.length >= effectiveMax) {
        return { status: 400, error: 'Maximum attempts reached for this question. Use Retry Wrong Answers to try again.' };
      }

      const attemptNumber = previousAttempts.length + 1;
      const isCorrect = evaluateAnswer(question, key, String(answer));

      // Mastery-friendly score curve: Attempt 1 = 100%, Retry/Subsequent = 80% -> 70% floor
      const penaltyFactor = attemptNumber === 1 ? 1 : Math.max(0.7, 1 - (attemptNumber - 1) * 0.15);
      const scoreAwarded = isCorrect ? Math.round(question.points * penaltyFactor) : 0;

      db.results.push({
        resultId: makeId('RES'),
        submissionId: subId,
        playerId: session.playerId,
        activityId: session.activityId,
        missionId,
        questionId,
        submittedAnswer: String(answer),
        isCorrect,
        scoreAwarded,
        attemptNumber,
        isRetryRound: extraGranted > 0,
        isBonus: Boolean(question.isBonus),
        timestamp: new Date().toISOString(),
      });

      // Check mastery score across main questions + any bonus score
      const missionQuestions = db.questions.filter((q) => q.missionId === missionId && !q.isBonus);
      const missionMax = missionQuestions.reduce((sum, q) => sum + q.points, 0);
      let bestMainScore = 0;
      for (const mq of missionQuestions) {
        const mqResults = db.results.filter(
          (r) => r.playerId === session.playerId && r.questionId === mq.questionId
        );
        bestMainScore += mqResults.reduce((max, r) => Math.max(max, r.scoreAwarded), 0);
      }

      const bonusScore = progRec?.bonusScore || 0;
      const masteryScore = Math.min(missionMax, bestMainScore + bonusScore);

      let newlyUnlockedCode: string | null = null;
      const alreadyCompleted = db.missionCompletions.some(
        (c) => c.playerId === session.playerId && c.missionId === missionId
      );

      if (!alreadyCompleted && masteryScore >= mission.passScore) {
        db.missionCompletions.push({
          playerId: session.playerId,
          missionId,
          secretCode: mission.secretCode,
          completedAt: new Date().toISOString(),
        });
        newlyUnlockedCode = mission.secretCode;
      }

      const payload = buildStudentPayload(db, sessionId);
      const showExplanation = isCorrect || attemptNumber >= effectiveMax;

      return {
        status: 200,
        data: {
          isCorrect,
          scoreAwarded,
          attemptNumber,
          explanation: showExplanation ? key.explanation : null,
          newlyUnlockedCode,
          missionPassed: masteryScore >= mission.passScore,
          payload,
        },
      };
    });

    if ('error' in outcome) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    res.json(outcome.data);
  });

  // FR-13 & FR-14: Smart Retry — grant extra attempts ONLY on incorrect main questions
  app.post('/api/student/retry-wrong', async (req, res) => {
    const { sessionId, missionId } = req.body as { sessionId?: string; missionId?: string };
    if (!sessionId || !missionId) {
      res.status(400).json({ error: 'Missing sessionId or missionId.' });
      return;
    }

    const outcome = await withDatabaseLock((db) => {
      const session = db.participants.find((p) => p.sessionId === sessionId);
      if (!session) return { status: 404, error: 'Session not found.' };

      const mission = db.missions.find(
        (m) => m.missionId === missionId && m.activityId === session.activityId
      );
      if (!mission) return { status: 404, error: 'Mission not found.' };

      const mainQs = db.questions.filter((q) => q.missionId === missionId && !q.isBonus);
      const rec = ensureMissionProgressRecord(db, session.playerId, missionId);
      rec.retryCount += 1;
      rec.continuedWithoutMastery = false;

      const wrongQuestionIds: string[] = [];
      for (const q of mainQs) {
        const qRes = db.results.filter(
          (r) => r.playerId === session.playerId && r.questionId === q.questionId
        );
        const isCorrect = qRes.some((r) => r.isCorrect);
        if (!isCorrect) {
          wrongQuestionIds.push(q.questionId);
          rec.extraAttemptsByQuestion[q.questionId] =
            (rec.extraAttemptsByQuestion[q.questionId] || 0) + 2;
        }
      }

      const payload = buildStudentPayload(db, sessionId);
      return {
        status: 200,
        data: {
          retryRound: rec.retryCount,
          wrongQuestionIds,
          payload,
        },
      };
    });

    if ('error' in outcome) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json(outcome.data);
  });

  // FR-18 & FR-19: Flexible Progression — continue to next mission while recording NOT_MASTERED
  app.post('/api/student/continue-mission', async (req, res) => {
    const { sessionId, missionId } = req.body as { sessionId?: string; missionId?: string };
    if (!sessionId || !missionId) {
      res.status(400).json({ error: 'Missing sessionId or missionId.' });
      return;
    }

    const outcome = await withDatabaseLock((db) => {
      const session = db.participants.find((p) => p.sessionId === sessionId);
      if (!session) return { status: 404, error: 'Session not found.' };

      const rec = ensureMissionProgressRecord(db, session.playerId, missionId);
      const alreadyMastered = db.missionCompletions.some(
        (c) => c.playerId === session.playerId && c.missionId === missionId
      );
      if (!alreadyMastered) {
        rec.continuedWithoutMastery = true;
        if (!rec.completedAt) rec.completedAt = new Date().toISOString();
      }

      const payload = buildStudentPayload(db, sessionId);
      return {
        status: 200,
        data: {
          unlockedNext: true,
          payload,
        },
      };
    });

    if ('error' in outcome) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json(outcome.data);
  });

  // FR-16: Bonus Challenge — earn separate bonus points to bridge mastery gap
  app.post('/api/student/submit-bonus', async (req, res) => {
    const { sessionId, missionId, questionId, answer, submissionId } = req.body as {
      sessionId?: string;
      missionId?: string;
      questionId?: string;
      answer?: string;
      submissionId?: string;
    };

    if (!sessionId || !missionId || !questionId || answer === undefined) {
      res.status(400).json({ error: 'Missing bonus submission fields.' });
      return;
    }

    const subId = submissionId || makeId('SUBB');

    const outcome = await withDatabaseLock((db) => {
      const session = db.participants.find((p) => p.sessionId === sessionId);
      if (!session) return { status: 404, error: 'Invalid session.' };

      const mission = db.missions.find(
        (m) => m.missionId === missionId && m.activityId === session.activityId
      );
      if (!mission) return { status: 404, error: 'Mission not found.' };

      const question = db.questions.find(
        (q) => q.questionId === questionId && q.missionId === missionId && q.isBonus
      );
      if (!question) return { status: 404, error: 'Bonus challenge not found.' };

      const key = db.answerKeys.find((k) => k.questionId === questionId);
      if (!key) return { status: 500, error: 'Bonus answer key missing.' };

      const existingSub = db.results.find((r) => r.submissionId === subId);
      if (existingSub) {
        return {
          status: 200,
          data: {
            isCorrect: existingSub.isCorrect,
            bonusAwarded: existingSub.scoreAwarded,
            explanation: key.explanation,
            newlyUnlockedCode: null,
            missionPassed: false,
            payload: buildStudentPayload(db, sessionId),
          },
        };
      }

      const previousAttempts = db.results.filter(
        (r) => r.playerId === session.playerId && r.questionId === questionId
      );
      const alreadySolved = previousAttempts.some((r) => r.isCorrect);
      if (alreadySolved) {
        return {
          status: 200,
          data: {
            isCorrect: true,
            bonusAwarded: previousAttempts.find((r) => r.isCorrect)?.scoreAwarded ?? question.points,
            explanation: key.explanation,
            newlyUnlockedCode: null,
            missionPassed: true,
            payload: buildStudentPayload(db, sessionId),
          },
        };
      }

      if (previousAttempts.length >= question.maxAttempts) {
        return { status: 400, error: 'Maximum attempts reached for this Bonus Challenge.' };
      }

      const attemptNumber = previousAttempts.length + 1;
      const isCorrect = evaluateAnswer(question, key, String(answer));
      const bonusAwarded = isCorrect ? question.points : 0;

      db.results.push({
        resultId: makeId('RES'),
        submissionId: subId,
        playerId: session.playerId,
        activityId: session.activityId,
        missionId,
        questionId,
        submittedAnswer: String(answer),
        isCorrect,
        scoreAwarded: bonusAwarded,
        attemptNumber,
        isBonus: true,
        timestamp: new Date().toISOString(),
      });

      const rec = ensureMissionProgressRecord(db, session.playerId, missionId);
      if (isCorrect) {
        rec.bonusScore = Math.max(rec.bonusScore, bonusAwarded);
        rec.continuedWithoutMastery = false;
      }

      // Re-evaluate masteryScore
      const mainQs = db.questions.filter((q) => q.missionId === missionId && !q.isBonus);
      const missionMax = mainQs.reduce((s, q) => s + q.points, 0);
      let bestMainScore = 0;
      for (const mq of mainQs) {
        const mqResults = db.results.filter(
          (r) => r.playerId === session.playerId && r.questionId === mq.questionId
        );
        bestMainScore += mqResults.reduce((mx, r) => Math.max(mx, r.scoreAwarded), 0);
      }
      const masteryScore = Math.min(missionMax, bestMainScore + rec.bonusScore);

      let newlyUnlockedCode: string | null = null;
      const alreadyMastered = db.missionCompletions.some(
        (c) => c.playerId === session.playerId && c.missionId === missionId
      );
      if (!alreadyMastered && masteryScore >= mission.passScore) {
        db.missionCompletions.push({
          playerId: session.playerId,
          missionId,
          secretCode: mission.secretCode,
          completedAt: new Date().toISOString(),
        });
        newlyUnlockedCode = mission.secretCode;
      }

      const payload = buildStudentPayload(db, sessionId);
      const showExplanation = isCorrect || attemptNumber >= question.maxAttempts;

      return {
        status: 200,
        data: {
          isCorrect,
          bonusAwarded,
          explanation: showExplanation ? key.explanation : null,
          newlyUnlockedCode,
          missionPassed: masteryScore >= mission.passScore,
          payload,
        },
      };
    });

    if ('error' in outcome) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json(outcome.data);
  });

  app.post('/api/student/hint', async (req, res) => {
    const { sessionId, questionId, hintLevel } = req.body as {
      sessionId?: string;
      questionId?: string;
      hintLevel?: 1 | 2 | 3;
    };

    if (!sessionId || !questionId || ![1, 2, 3].includes(Number(hintLevel))) {
      res.status(400).json({ error: 'Invalid hint request.' });
      return;
    }

    const level = Number(hintLevel) as 1 | 2 | 3;

    const outcome = await withDatabaseLock((db) => {
      const session = db.participants.find((p) => p.sessionId === sessionId);
      if (!session) return { status: 404, error: 'Session not found.' };

      const question = db.questions.find((q) => q.questionId === questionId);
      if (!question) return { status: 404, error: 'Question not found.' };

      const alreadyLogged = db.hintLogs.some(
        (h) =>
          h.playerId === session.playerId &&
          h.questionId === questionId &&
          h.hintLevel === level
      );

      if (!alreadyLogged) {
        db.hintLogs.push({
          playerId: session.playerId,
          questionId,
          hintLevel: level,
          timestamp: new Date().toISOString(),
        });
      }

      const hintText =
        level === 1 ? question.hint1 : level === 2 ? question.hint2 : question.hint3;
      const payload = buildStudentPayload(db, sessionId);

      return {
        status: 200,
        data: { hintLevel: level, hintText, payload },
      };
    });

    if ('error' in outcome) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json(outcome.data);
  });

  app.post('/api/student/ai-assist', async (req, res) => {
    const { sessionId, promptType, userQuery, questionContext, uiLang } = req.body as {
      sessionId?: string;
      promptType?: AIPromptType;
      userQuery?: string;
      questionContext?: string;
      uiLang?: 'th' | 'en';
    };

    if (!sessionId || !userQuery?.trim()) {
      res.status(400).json({ error: 'Please enter a question or word for the AI Tutor.' });
      return;
    }

    const dbSnapshot = loadDatabase();
    const session = dbSnapshot.participants.find((p) => p.sessionId === sessionId);
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }

    if (session.aiRequestsUsed >= dbSnapshot.settings.defaultAiQuotaPerSession) {
      res.status(429).json({
        error: `AI Tutor limit reached (${dbSnapshot.settings.defaultAiQuotaPerSession} requests per session). Use the Reading Room & Hint clues to finish your case.`,
      });
      return;
    }

    const activity = dbSnapshot.activities.find((a) => a.activityId === session.activityId);
    if (!activity) {
      res.status(404).json({ error: 'Activity not found.' });
      return;
    }

    const passages = dbSnapshot.passages.filter((p) => p.activityId === activity.activityId);
    const vocabulary = dbSnapshot.vocabulary.filter((v) => v.activityId === activity.activityId);

    const safePromptType: AIPromptType = promptType || 'CHAT';
    const aiResult = await generateReadingAssistance({
      activityTitle: activity.title,
      level: activity.level,
      passages,
      vocabulary,
      promptType: safePromptType,
      userQuery: userQuery.trim(),
      questionContext,
      uiLang: uiLang === 'en' ? 'en' : 'th',
    });

    const updated = await withDatabaseLock((db) => {
      const p = db.participants.find((item) => item.sessionId === sessionId);
      if (p) {
        p.aiRequestsUsed += 1;
        db.aiLogs.push({
          logId: makeId('AI'),
          activityId: activity.activityId,
          playerId: p.playerId,
          promptType: safePromptType,
          timestamp: new Date().toISOString(),
          usedFallback: aiResult.usedFallback,
        });
      }
      return buildStudentPayload(db, sessionId);
    });

    res.json({
      reply: aiResult.reply,
      usedFallback: aiResult.usedFallback,
      payload: updated,
    });
  });

  app.post('/api/student/final-unlock', async (req, res) => {
    const { sessionId, passwordAttempt } = req.body as {
      sessionId?: string;
      passwordAttempt?: string;
    };

    if (!sessionId || !passwordAttempt?.trim()) {
      res.status(400).json({ error: 'Enter the secret code digits to unlock the vault.' });
      return;
    }

    const outcome = await withDatabaseLock((db) => {
      const session = db.participants.find((p) => p.sessionId === sessionId);
      if (!session) return { status: 404, error: 'Session not found.' };

      const activity = db.activities.find((a) => a.activityId === session.activityId);
      if (!activity) return { status: 404, error: 'Activity not found.' };

      const activityMissions = db.missions.filter((m) => m.activityId === activity.activityId);
      const completedMissions = db.missionCompletions.filter(
        (c) => c.playerId === session.playerId
      );

      // Server-side prerequisite enforcement (prevents bypassing missions via direct API call)
      const passedAll = activityMissions.every((m) =>
        completedMissions.some((c) => c.missionId === m.missionId)
      );
      if (!passedAll) {
        return {
          status: 403,
          error: 'Access Denied: You must complete all 5 missions before unlocking the Final Vault.',
        };
      }

      session.finalUnlockAttempts += 1;

      const cleanAttempt = passwordAttempt.trim().toUpperCase();
      const cleanExpected = activity.finalPassword.trim().toUpperCase();

      if (cleanAttempt !== cleanExpected) {
        const payload = buildStudentPayload(db, sessionId);
        return {
          status: 200,
          data: {
            granted: false,
            message: 'ACCESS DENIED — Incorrect cipher sequence. Check your collected mission codes.',
            payload,
          },
        };
      }

      session.finalUnlocked = true;
      if (!session.completedAt) {
        session.completedAt = new Date().toISOString();
      }
      const payload = buildStudentPayload(db, sessionId);

      return {
        status: 200,
        data: {
          granted: true,
          message: 'ACCESS GRANTED — Case closed!',
          payload,
        },
      };
    });

    if ('error' in outcome) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json(outcome.data);
  });

  // ==========================
  // TEACHER AUTH & ADMIN PORTAL
  // ==========================

  app.post('/api/teacher/login', (req, res) => {
    const { email, passcode } = req.body as { email?: string; passcode?: string };
    const cleanEmail = (email || '').trim().toLowerCase();
    const db = loadDatabase();

    const isAllowedEmail = db.settings.authorizedTeacherEmails.some(
      (e) => e.toLowerCase() === cleanEmail
    );
    if (!isAllowedEmail) {
      res.status(403).json({
        error: 'This Google account is not on the authorized teacher list.',
      });
      return;
    }

    if ((passcode || '').trim() !== db.settings.teacherAccessPasscode) {
      res.status(401).json({ error: 'Invalid teacher authorization passcode.' });
      return;
    }

    const user = db.users.find((u) => u.email.toLowerCase() === cleanEmail) || {
      userId: makeId('USR'),
      email: cleanEmail,
      name: cleanEmail.split('@')[0],
      role: 'TEACHER' as const,
    };

    const token = signTeacherToken({
      email: user.email,
      name: user.name,
      role: user.role,
      expiresAt: Date.now() + 12 * 60 * 60 * 1000,
    });

    res.json({ token, user });
  });

  app.get('/api/teacher/activities', requireTeacherAuth, (_req, res) => {
    const db = loadDatabase();
    const records: FullActivityRecord[] = db.activities.map((activity) => {
      const passages = db.passages
        .filter((p) => p.activityId === activity.activityId)
        .sort((a, b) => a.paragraphNumber - b.paragraphNumber);
      const vocabulary = db.vocabulary.filter((v) => v.activityId === activity.activityId);
      const missions = db.missions
        .filter((m) => m.activityId === activity.activityId)
        .sort((a, b) => a.order - b.order);
      const missionIds = new Set(missions.map((m) => m.missionId));
      const questions = db.questions.filter((q) => missionIds.has(q.missionId));
      const questionIds = new Set(questions.map((q) => q.questionId));
      const answerKeys = db.answerKeys.filter((k) => questionIds.has(k.questionId));
      return { activity, passages, vocabulary, missions, questions, answerKeys };
    });
    res.json({ activities: records });
  });

  app.post('/api/teacher/activities', requireTeacherAuth, async (req, res) => {
    const body = req.body as FullActivityRecord;
    if (!body?.activity?.title || !body?.activity?.missionCode) {
      res.status(400).json({ error: 'Activity title and mission code are required.' });
      return;
    }

    const saved = await withDatabaseLock((db) => {
      const now = new Date().toISOString();
      const activityId = body.activity.activityId || makeId('ACT');

      const newActivity: Activity = {
        ...body.activity,
        activityId,
        missionCode: body.activity.missionCode.trim().toUpperCase(),
        createdAt: body.activity.createdAt || now,
        updatedAt: now,
      };

      // Check duplicate mission code
      const conflict = db.activities.find(
        (a) =>
          a.missionCode.toUpperCase() === newActivity.missionCode &&
          a.activityId !== activityId
      );
      if (conflict) {
        return { error: `Mission code "${newActivity.missionCode}" is already used by another unit.` };
      }

      // Remove old records for this activity if updating
      const oldMissionIds = new Set(
        db.missions.filter((m) => m.activityId === activityId).map((m) => m.missionId)
      );
      const oldQuestionIds = new Set(
        db.questions.filter((q) => oldMissionIds.has(q.missionId)).map((q) => q.questionId)
      );

      db.activities = db.activities.filter((a) => a.activityId !== activityId);
      db.passages = db.passages.filter((p) => p.activityId !== activityId);
      db.vocabulary = db.vocabulary.filter((v) => v.activityId !== activityId);
      db.missions = db.missions.filter((m) => m.activityId !== activityId);
      db.questions = db.questions.filter((q) => !oldMissionIds.has(q.missionId));
      db.answerKeys = db.answerKeys.filter((k) => !oldQuestionIds.has(k.questionId));

      db.activities.push(newActivity);
      (body.passages || []).forEach((p, i) => {
        db.passages.push({
          ...p,
          passageId: p.passageId || makeId('PAS'),
          activityId,
          paragraphNumber: p.paragraphNumber || i + 1,
        });
      });
      (body.vocabulary || []).forEach((v) => {
        db.vocabulary.push({
          ...v,
          vocabId: v.vocabId || makeId('VOC'),
          activityId,
        });
      });
      (body.missions || []).forEach((m, i) => {
        db.missions.push({
          ...m,
          missionId: m.missionId || `${activityId}-M0${i + 1}`,
          activityId,
        });
      });
      (body.questions || []).forEach((q) => {
        db.questions.push({
          ...q,
          questionId: q.questionId || makeId('Q'),
        });
      });
      (body.answerKeys || []).forEach((k) => {
        db.answerKeys.push(k);
      });

      return { activityId };
    });

    if ('error' in saved) {
      res.status(409).json({ error: saved.error });
      return;
    }

    res.json({ ok: true, activityId: saved.activityId });
  });

  app.delete('/api/teacher/activities/:activityId', requireTeacherAuth, async (req, res) => {
    const { activityId } = req.params;
    await withDatabaseLock((db) => {
      const oldMissionIds = new Set(
        db.missions.filter((m) => m.activityId === activityId).map((m) => m.missionId)
      );
      const oldQuestionIds = new Set(
        db.questions.filter((q) => oldMissionIds.has(q.missionId)).map((q) => q.questionId)
      );
      db.activities = db.activities.filter((a) => a.activityId !== activityId);
      db.passages = db.passages.filter((p) => p.activityId !== activityId);
      db.vocabulary = db.vocabulary.filter((v) => v.activityId !== activityId);
      db.missions = db.missions.filter((m) => m.activityId !== activityId);
      db.questions = db.questions.filter((q) => !oldMissionIds.has(q.missionId));
      db.answerKeys = db.answerKeys.filter((k) => !oldQuestionIds.has(k.questionId));
    });
    res.json({ ok: true });
  });

  // Teacher Wizard: Extract PDF text into paragraphs
  app.post('/api/teacher/extract-pdf', requireTeacherAuth, async (req, res) => {
    const { base64Data } = req.body as { base64Data?: string; fileName?: string };
    if (!base64Data) {
      res.status(400).json({ error: 'Missing PDF file data.' });
      return;
    }

    try {
      const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      const buffer = Buffer.from(cleanBase64, 'base64');
      const parser = new PDFParse({ data: buffer });
      let rawText = '';
      try {
        const parsed = await parser.getText();
        rawText = (parsed.text || '').replace(/\r\n/g, '\n').trim();
      } finally {
        await parser.destroy().catch(() => {});
      }

      let paragraphs = rawText
        .split(/\n\s*\n+/)
        .map((p) => p.replace(/\s+/g, ' ').trim())
        .filter((p) => p.length > 20);

      // If PDF didn't have double-newlines, group every ~3 sentences into clean short paragraphs
      if (paragraphs.length <= 1 && rawText.length > 180) {
        const sentences = rawText
          .replace(/\s+/g, ' ')
          .split(/(?<=[.!?])\s+/)
          .filter(Boolean);
        paragraphs = [];
        for (let i = 0; i < sentences.length; i += 3) {
          paragraphs.push(sentences.slice(i, i + 3).join(' ').trim());
        }
      }

      if (paragraphs.length === 0) {
        res.status(400).json({ error: 'No readable English text found in this PDF.' });
        return;
      }

      res.json({ paragraphs: paragraphs.slice(0, 12), rawText });
    } catch (err) {
      console.error('PDF extract error:', err);
      res.status(400).json({
        error: 'Could not read this PDF file. Please verify it contains selectable text or paste the passage directly.',
      });
    }
  });

  // Teacher Wizard: AI translate English paragraphs to Thai
  app.post('/api/teacher/ai-translate-passages', requireTeacherAuth, async (req, res) => {
    const { englishParagraphs } = req.body as { englishParagraphs?: string[] };
    if (!Array.isArray(englishParagraphs) || englishParagraphs.length === 0) {
      res.status(400).json({ error: 'No paragraphs provided to translate.' });
      return;
    }
    const result = await translateParagraphsToThai(englishParagraphs);
    res.json(result);
  });

  // Teacher Wizard: AI suggest key vocabulary from passage
  app.post('/api/teacher/ai-suggest-vocab', requireTeacherAuth, async (req, res) => {
    const { title, level, passages } = req.body as {
      title?: string;
      level?: string;
      passages?: { paragraphNumber: number; englishText: string }[];
    };
    if (!Array.isArray(passages) || passages.length === 0) {
      res.status(400).json({ error: 'Add at least one paragraph before suggesting vocabulary.' });
      return;
    }
    const result = await suggestVocabularyFromPassage({
      title: title || 'Reading Lesson',
      level: level || 'M.5',
      passages,
    });
    res.json(result);
  });

  // Teacher Wizard: AI generate missions & questions from passage
  app.post('/api/teacher/ai-generate-questions', requireTeacherAuth, async (req, res) => {
    const {
      title,
      level,
      difficultyMode,
      missionCount,
      questionsPerMission,
      passages,
      vocabulary,
    } = req.body as {
      title?: string;
      level?: string;
      difficultyMode?: 'easy' | 'medium' | 'challenging';
      missionCount?: number;
      questionsPerMission?: number;
      passages?: { paragraphNumber: number; englishText: string }[];
      vocabulary?: { word: string; thaiMeaning: string; paragraphRef: number }[];
    };

    if (!Array.isArray(passages) || passages.length === 0) {
      res.status(400).json({ error: 'Add reading paragraphs before generating questions.' });
      return;
    }

    const result = await generateMissionsFromPassage({
      title: title || 'Reading Lesson',
      level: level || 'M.5',
      difficultyMode: difficultyMode || 'easy',
      missionCount: missionCount || 5,
      questionsPerMission: questionsPerMission || 3,
      passages,
      vocabulary: vocabulary || [],
    });
    res.json(result);
  });

  app.get('/api/teacher/analytics', requireTeacherAuth, (req, res) => {
    const activityFilter = (req.query.activityId as string) || 'ALL';
    const db = loadDatabase();

    const filteredActivities =
      activityFilter === 'ALL'
        ? db.activities
        : db.activities.filter((a) => a.activityId === activityFilter);

    const activityIds = new Set(filteredActivities.map((a) => a.activityId));
    const participants = db.participants.filter((p) => activityIds.has(p.activityId));

    const participantReports = participants.map((p) => {
      const act = db.activities.find((a) => a.activityId === p.activityId);
      const actMissions = db.missions.filter((m) => m.activityId === p.activityId);
      const actMissionIds = new Set(actMissions.map((m) => m.missionId));
      const mainQuestions = db.questions.filter(
        (q) => actMissionIds.has(q.missionId) && !q.isBonus
      );
      const maxScore = mainQuestions.reduce((sum, q) => sum + q.points, 0);

      let firstAttemptScore = 0;
      let bestScore = 0;
      let bonusScore = 0;
      let totalScore = 0;
      let retryCount = 0;
      let missionsMastered = 0;
      let missionsCompleted = 0;
      let excellentCount = 0;

      actMissions.forEach((m) => {
        const mMainQs = mainQuestions.filter((q) => q.missionId === m.missionId);
        const mMax = mMainQs.reduce((s, q) => s + q.points, 0);
        let mFirst = 0;
        let mBest = 0;
        mMainQs.forEach((q) => {
          const qRes = db.results.filter(
            (r) => r.playerId === p.playerId && r.questionId === q.questionId
          );
          if (qRes.length > 0) mFirst += qRes[0].scoreAwarded;
          mBest += qRes.reduce((mx, r) => Math.max(mx, r.scoreAwarded), 0);
        });

        const progRec = (db.missionProgressRecords || []).find(
          (r) => r.playerId === p.playerId && r.missionId === m.missionId
        );
        retryCount += progRec?.retryCount || 0;
        const mBonus = progRec?.bonusScore || 0;
        const mMastery = Math.min(mMax, mBest + mBonus);

        firstAttemptScore += mFirst;
        bestScore += mBest;
        bonusScore += mBonus;
        totalScore += mMastery;

        const mastered =
          db.missionCompletions.some(
            (c) => c.playerId === p.playerId && c.missionId === m.missionId
          ) || mMastery >= m.passScore;

        if (mastered) {
          missionsMastered += 1;
          missionsCompleted += 1;
          if (mMax > 0 && Math.round((mMastery / mMax) * 100) >= 90) {
            excellentCount += 1;
          }
        } else if (progRec?.continuedWithoutMastery) {
          missionsCompleted += 1;
        }
      });

      const hintsUsed = db.hintLogs.filter((h) => h.playerId === p.playerId).length;
      const endMs = p.completedAt ? new Date(p.completedAt).getTime() : Date.now();
      const timeMinutes = Math.max(
        1,
        Math.round((endMs - new Date(p.startedAt).getTime()) / 60000)
      );

      let masterySummary = 'IN_PROGRESS';
      if (missionsMastered === actMissions.length && actMissions.length > 0) {
        masterySummary = excellentCount === actMissions.length ? 'EXCELLENT' : 'PASSED';
      } else if (missionsCompleted > missionsMastered) {
        masterySummary = 'NOT_MASTERED';
      }

      return {
        playerId: p.playerId,
        studentName: p.studentName,
        studentCode: p.studentCode || '—',
        teamName: p.teamName,
        activityId: p.activityId,
        activityTitle: act?.title || p.activityId,
        firstAttemptScore,
        bestScore,
        bonusScore,
        totalScore,
        maxScore,
        scorePercent: maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0,
        missionsMastered,
        missionsCompleted,
        totalMissions: actMissions.length,
        retryCount,
        masterySummary,
        hintsUsed,
        aiUsed: p.aiRequestsUsed,
        timeMinutes,
        finalUnlocked: p.finalUnlocked,
        startedAt: p.startedAt,
        completedAt: p.completedAt,
      };
    });

    const completedReports = participantReports.filter((r) => r.finalUnlocked);
    const totalParticipants = participantReports.length;
    const completedCount = completedReports.length;

    const avgScorePercent =
      totalParticipants > 0
        ? Math.round(
            participantReports.reduce((s, r) => s + r.scorePercent, 0) / totalParticipants
          )
        : 0;

    const avgFirstAttemptPercent =
      totalParticipants > 0
        ? Math.round(
            participantReports.reduce(
              (s, r) => s + (r.maxScore > 0 ? (r.firstAttemptScore / r.maxScore) * 100 : 0),
              0
            ) / totalParticipants
          )
        : 0;

    const avgTimeMinutes =
      completedCount > 0
        ? Math.round(
            completedReports.reduce((s, r) => s + r.timeMinutes, 0) / completedCount
          )
        : 0;

    const missions = db.missions
      .filter((m) => activityIds.has(m.activityId))
      .sort((a, b) => a.order - b.order);

    const missionAccuracy = missions.map((m) => {
      const act = db.activities.find((a) => a.activityId === m.activityId);
      const qs = db.questions.filter((q) => q.missionId === m.missionId && !q.isBonus);
      const maxPts = qs.reduce((s, q) => s + q.points, 0);
      const actParticipants = participants.filter((p) => p.activityId === m.activityId);
      const passedCount = actParticipants.filter((p) =>
        db.missionCompletions.some((c) => c.playerId === p.playerId && c.missionId === m.missionId)
      ).length;

      let totalPct = 0;
      let totalFirstPct = 0;
      let engagedCount = 0;
      actParticipants.forEach((p) => {
        const res = db.results.filter(
          (r) => r.playerId === p.playerId && r.missionId === m.missionId
        );
        if (res.length > 0) {
          engagedCount += 1;
          let score = 0;
          let firstScore = 0;
          qs.forEach((q) => {
            const qRes = res.filter((r) => r.questionId === q.questionId);
            if (qRes.length > 0) firstScore += qRes[0].scoreAwarded;
            score += qRes.reduce((mx, r) => Math.max(mx, r.scoreAwarded), 0);
          });
          totalPct += maxPts > 0 ? (score / maxPts) * 100 : 0;
          totalFirstPct += maxPts > 0 ? (firstScore / maxPts) * 100 : 0;
        }
      });

      return {
        missionId: m.missionId,
        missionTitle: m.missionTitle,
        activityTitle: act?.title || m.activityId,
        order: m.order,
        passRate:
          actParticipants.length > 0
            ? Math.round((passedCount / actParticipants.length) * 100)
            : 0,
        avgScorePercent: engagedCount > 0 ? Math.round(totalPct / engagedCount) : 0,
        avgFirstAttemptPercent: engagedCount > 0 ? Math.round(totalFirstPct / engagedCount) : 0,
        attempts: db.results.filter((r) => r.missionId === m.missionId).length,
      };
    });

    const filteredQuestions = db.questions.filter(
      (q) => !q.isBonus && missions.some((m) => m.missionId === q.missionId)
    );

    const hardestQuestions = filteredQuestions
      .map((q) => {
        const attempts = db.results.filter((r) => r.questionId === q.questionId);
        const wrong = attempts.filter((r) => !r.isCorrect).length;
        const mission = missions.find((m) => m.missionId === q.missionId);
        return {
          questionId: q.questionId,
          questionText: q.questionText,
          missionTitle: mission?.missionTitle || q.missionId,
          wrongRate: attempts.length > 0 ? Math.round((wrong / attempts.length) * 100) : 0,
          totalAttempts: attempts.length,
        };
      })
      .filter((item) => item.totalAttempts > 0)
      .sort((a, b) => b.wrongRate - a.wrongRate)
      .slice(0, 5);

    const totalRetriesUsed = participantReports.reduce((s, r) => s + r.retryCount, 0);

    const overview: AnalyticsOverview = {
      totalActivities: db.activities.length,
      publishedActivities: db.activities.filter((a) => a.status === 'Published').length,
      totalParticipants,
      completedCount,
      completionRate:
        totalParticipants > 0 ? Math.round((completedCount / totalParticipants) * 100) : 0,
      avgScorePercent,
      avgFirstAttemptPercent,
      avgTimeMinutes,
      totalHintsUsed: db.hintLogs.filter((h) =>
        participants.some((p) => p.playerId === h.playerId)
      ).length,
      totalAiUsed: participants.reduce((s, p) => s + p.aiRequestsUsed, 0),
      totalRetriesUsed,
      missionAccuracy,
      hardestQuestions,
      participantReports: participantReports.sort(
        (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
      ),
    };

    res.json(overview);
  });

  app.get('/api/teacher/export/:activityId', requireTeacherAuth, (req, res) => {
    const { activityId } = req.params;
    const db = loadDatabase();
    const participants =
      activityId === 'ALL'
        ? db.participants
        : db.participants.filter((p) => p.activityId === activityId);

    const rows: string[][] = [
      [
        'PlayerID',
        'ActivityID',
        'ActivityTitle',
        'StudentName',
        'StudentCode',
        'TeamName',
        'FirstAttemptScore',
        'BestScore',
        'BonusScore',
        'MasteryScore',
        'MaxScore',
        'ScorePercent',
        'MissionsMastered',
        'MissionsCompleted',
        'RetryCount',
        'MasteryStatus',
        'HintsUsed',
        'AIUsed',
        'FinalUnlocked',
        'StartedAt',
        'CompletedAt',
      ],
    ];

    participants.forEach((p) => {
      const act = db.activities.find((a) => a.activityId === p.activityId);
      const actMissions = db.missions.filter((m) => m.activityId === p.activityId);
      const actMissionIds = new Set(actMissions.map((m) => m.missionId));
      const mainQuestions = db.questions.filter(
        (q) => actMissionIds.has(q.missionId) && !q.isBonus
      );
      const maxScore = mainQuestions.reduce((sum, q) => sum + q.points, 0);

      let firstAttemptScore = 0;
      let bestScore = 0;
      let bonusScore = 0;
      let totalScore = 0;
      let retryCount = 0;
      let missionsMastered = 0;
      let missionsCompleted = 0;

      actMissions.forEach((m) => {
        const mMainQs = mainQuestions.filter((q) => q.missionId === m.missionId);
        const mMax = mMainQs.reduce((s, q) => s + q.points, 0);
        let mFirst = 0;
        let mBest = 0;
        mMainQs.forEach((q) => {
          const qRes = db.results.filter(
            (r) => r.playerId === p.playerId && r.questionId === q.questionId
          );
          if (qRes.length > 0) mFirst += qRes[0].scoreAwarded;
          mBest += qRes.reduce((mx, r) => Math.max(mx, r.scoreAwarded), 0);
        });
        const progRec = (db.missionProgressRecords || []).find(
          (r) => r.playerId === p.playerId && r.missionId === m.missionId
        );
        retryCount += progRec?.retryCount || 0;
        const mBonus = progRec?.bonusScore || 0;
        const mMastery = Math.min(mMax, mBest + mBonus);

        firstAttemptScore += mFirst;
        bestScore += mBest;
        bonusScore += mBonus;
        totalScore += mMastery;

        const mastered =
          db.missionCompletions.some(
            (c) => c.playerId === p.playerId && c.missionId === m.missionId
          ) || mMastery >= m.passScore;

        if (mastered) {
          missionsMastered += 1;
          missionsCompleted += 1;
        } else if (progRec?.continuedWithoutMastery) {
          missionsCompleted += 1;
        }
      });

      const hintsUsed = db.hintLogs.filter((h) => h.playerId === p.playerId).length;
      const pct = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
      const masteryStatus =
        missionsMastered === actMissions.length
          ? pct >= 90
            ? 'EXCELLENT'
            : 'PASSED'
          : missionsCompleted > missionsMastered
          ? 'NOT_MASTERED'
          : 'IN_PROGRESS';

      rows.push([
        p.playerId,
        p.activityId,
        act?.title || '',
        p.studentName,
        p.studentCode || '',
        p.teamName,
        String(firstAttemptScore),
        String(bestScore),
        String(bonusScore),
        String(totalScore),
        String(maxScore),
        `${pct}%`,
        `${missionsMastered}/${actMissions.length}`,
        `${missionsCompleted}/${actMissions.length}`,
        String(retryCount),
        masteryStatus,
        String(hintsUsed),
        String(p.aiRequestsUsed),
        p.finalUnlocked ? 'UNLOCKED' : 'IN_PROGRESS',
        p.startedAt,
        p.completedAt || '',
      ]);
    });

    const csvContent = rows
      .map((r) =>
        r
          .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
          .join(',')
      )
      .join('\r\n');

    // Add UTF-8 BOM so Microsoft Excel renders Thai & English characters accurately
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="the-missing-password-${activityId.toLowerCase()}-report.csv"`
    );
    res.send('\uFEFF' + csvContent);
  });

  app.delete('/api/teacher/student-history', requireTeacherAuth, async (req, res) => {
    const activityId = (req.query.activityId as string) || 'ALL';
    const removedCount = await withDatabaseLock((db) => {
      if (activityId === 'ALL') {
        const count = db.participants.length;
        db.participants = [];
        db.results = [];
        db.hintLogs = [];
        db.aiLogs = [];
        db.missionCompletions = [];
        db.missionProgressRecords = [];
        return count;
      }

      const targetPlayerIds = new Set(
        db.participants.filter((p) => p.activityId === activityId).map((p) => p.playerId)
      );
      db.participants = db.participants.filter((p) => p.activityId !== activityId);
      db.results = db.results.filter(
        (r) => r.activityId !== activityId && !targetPlayerIds.has(r.playerId)
      );
      db.hintLogs = db.hintLogs.filter((h) => !targetPlayerIds.has(h.playerId));
      db.aiLogs = db.aiLogs.filter(
        (l) => l.activityId !== activityId && !targetPlayerIds.has(l.playerId)
      );
      db.missionCompletions = db.missionCompletions.filter(
        (c) => !targetPlayerIds.has(c.playerId)
      );
      db.missionProgressRecords = (db.missionProgressRecords || []).filter(
        (r) => !targetPlayerIds.has(r.playerId)
      );
      return targetPlayerIds.size;
    });

    res.json({ ok: true, removedCount });
  });

  app.delete('/api/teacher/student-history/:playerId', requireTeacherAuth, async (req, res) => {
    const { playerId } = req.params;
    const removed = await withDatabaseLock((db) => {
      const before = db.participants.length;
      db.participants = db.participants.filter((p) => p.playerId !== playerId);
      db.results = db.results.filter((r) => r.playerId !== playerId);
      db.hintLogs = db.hintLogs.filter((h) => h.playerId !== playerId);
      db.aiLogs = db.aiLogs.filter((l) => l.playerId !== playerId);
      db.missionCompletions = db.missionCompletions.filter((c) => c.playerId !== playerId);
      db.missionProgressRecords = (db.missionProgressRecords || []).filter(
        (r) => r.playerId !== playerId
      );
      return before > db.participants.length;
    });

    res.json({ ok: true, removed });
  });

  app.get('/api/teacher/settings', requireTeacherAuth, (_req, res) => {
    const db = loadDatabase();
    res.json({ settings: db.settings });
  });

  app.put('/api/teacher/settings', requireTeacherAuth, async (req, res) => {
    const { authorizedTeacherEmails, teacherAccessPasscode, defaultAiQuotaPerSession } =
      req.body as {
        authorizedTeacherEmails?: string[];
        teacherAccessPasscode?: string;
        defaultAiQuotaPerSession?: number;
      };

    const updated = await withDatabaseLock((db) => {
      if (Array.isArray(authorizedTeacherEmails) && authorizedTeacherEmails.length > 0) {
        db.settings.authorizedTeacherEmails = authorizedTeacherEmails
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean);
      }
      if (teacherAccessPasscode && teacherAccessPasscode.trim().length >= 4) {
        db.settings.teacherAccessPasscode = teacherAccessPasscode.trim();
      }
      if (
        typeof defaultAiQuotaPerSession === 'number' &&
        defaultAiQuotaPerSession >= 1 &&
        defaultAiQuotaPerSession <= 100
      ) {
        db.settings.defaultAiQuotaPerSession = defaultAiQuotaPerSession;
      }
      return db.settings;
    });

    res.json({ settings: updated });
  });

  // ==========================
  // VITE DEV / STATIC SERVING
  // ==========================

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`THE MISSING PASSWORD server running on http://localhost:${PORT}`);
  });
}

startServer();
