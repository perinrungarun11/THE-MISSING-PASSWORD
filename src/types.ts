export type UserRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

export type UILang = 'th' | 'en';

export type DifficultyMode = 'easy' | 'medium' | 'challenging';

export type LessonSoundTheme = 'lighthouse' | 'mystery' | 'adventure' | 'cyber';

export type ActivityStatus = 'Draft' | 'Published' | 'Closed';

export type MissionType =
  | 'VOCABULARY'
  | 'MAIN_IDEA'
  | 'TRUE_FALSE'
  | 'EVIDENCE_HUNT'
  | 'TIMELINE';

export type QuestionType =
  | 'MULTIPLE_CHOICE'
  | 'TRUE_FALSE'
  | 'FILL_BLANKS'
  | 'SEQUENCING'
  | 'EVIDENCE_SELECTION'
  | 'SHORT_ANSWER';

export interface Passage {
  passageId: string;
  activityId: string;
  paragraphNumber: number;
  englishText: string;
  thaiText: string;
}

export interface VocabularyItem {
  vocabId: string;
  activityId: string;
  word: string;
  partOfSpeech: string;
  englishMeaning: string;
  thaiMeaning: string;
  exampleSentence: string;
  paragraphRef: number;
}

export interface Mission {
  missionId: string;
  activityId: string;
  missionTitle: string;
  missionType: MissionType;
  order: number;
  passScore: number;
  secretCode: string; // Server-only until student passes mission
  description: string;
}

export type MasteryStatus =
  | 'IN_PROGRESS'
  | 'NEED_PRACTICE'
  | 'ALMOST_THERE'
  | 'NOT_MASTERED'
  | 'PASSED'
  | 'EXCELLENT';

export interface Question {
  questionId: string;
  missionId: string;
  questionType: QuestionType;
  questionText: string;
  options: string[]; // For MC, TF, Evidence, or scrambled/initial items for Sequencing
  points: number;
  maxAttempts: number;
  hint1: string;
  hint2: string;
  hint3: string;
  paragraphRef?: number;
  isBonus?: boolean;
}

export interface AnswerKey {
  questionId: string;
  correctAnswer: string; // For SEQUENCING, JSON stringified array or pipe-separated
  acceptedAnswers: string[];
  explanation: string;
}

export interface Activity {
  activityId: string;
  title: string;
  unit: string;
  level: string;
  missionCode: string;
  timeLimit: number; // minutes
  finalPassword: string; // Server-only
  status: ActivityStatus;
  sequentialMissions: boolean;
  caseNumber: string;
  briefingSummary: string;
  objective: string;
  difficultyMode?: DifficultyMode;
  coverImage?: string;
  soundTheme?: LessonSoundTheme;
  createdAt: string;
  updatedAt: string;
}

export interface FullActivityRecord {
  activity: Activity;
  passages: Passage[];
  vocabulary: VocabularyItem[];
  missions: Mission[];
  questions: Question[];
  answerKeys: AnswerKey[];
}

export interface SafeActivity {
  activityId: string;
  title: string;
  unit: string;
  level: string;
  missionCode: string;
  timeLimit: number;
  status: ActivityStatus;
  sequentialMissions: boolean;
  caseNumber: string;
  briefingSummary: string;
  objective: string;
  difficultyMode?: DifficultyMode;
  coverImage?: string;
  soundTheme?: LessonSoundTheme;
  passwordLength: number;
}

export interface SafeMission {
  missionId: string;
  activityId: string;
  missionTitle: string;
  missionType: MissionType;
  order: number;
  passScore: number;
  description: string;
  totalPoints: number;
  questionCount: number;
  hasBonusChallenge: boolean;
}

export interface ParticipantSession {
  playerId: string;
  sessionId: string;
  activityId: string;
  studentName: string;
  studentCode: string;
  teamName: string;
  startedAt: string;
  completedAt: string | null;
  finalUnlocked: boolean;
  finalUnlockAttempts: number;
  aiRequestsUsed: number;
}

export interface SubmissionResult {
  resultId: string;
  submissionId: string;
  playerId: string;
  activityId: string;
  missionId: string;
  questionId: string;
  submittedAnswer: string;
  isCorrect: boolean;
  scoreAwarded: number;
  attemptNumber: number;
  isRetryRound?: boolean;
  isBonus?: boolean;
  timestamp: string;
}

export interface HintLog {
  playerId: string;
  questionId: string;
  hintLevel: 1 | 2 | 3;
  timestamp: string;
}

export interface AILog {
  logId: string;
  activityId: string;
  playerId: string;
  promptType:
    | 'EXPLAIN_WORD'
    | 'EXPLAIN_SENTENCE'
    | 'READING_HINT'
    | 'PRACTICE_QUESTION'
    | 'TRANSLATE_QUESTION'
    | 'CHAT';
  timestamp: string;
  usedFallback: boolean;
}

export interface QuestionProgress {
  questionId: string;
  attemptsUsed: number;
  maxAttempts: number;
  extraAttemptsGranted: number;
  isCorrect: boolean;
  firstAttemptScore: number;
  bestScore: number;
  scoreAwarded: number;
  lastSubmittedAnswer: string | null;
  revealedHints: { level: 1 | 2 | 3; text: string }[];
  explanation: string | null;
}

export interface MissionProgressState {
  missionId: string;
  score: number; // Best main-quiz score (for backward compatibility)
  firstAttemptScore: number;
  bestScore: number;
  currentScore: number;
  bonusScore: number;
  masteryScore: number;
  maxScore: number;
  passScore: number;
  scorePercent: number;
  passPercent: number;
  pointsNeeded: number;
  retryCount: number;
  attemptNumber: number;
  masteryStatus: MasteryStatus;
  unlocked: boolean;
  completed: boolean; // Flexible progression: finished main questions or continued
  passed: boolean; // Mastered: masteryScore >= passScore
  bonusCompleted: boolean;
  secretCode: string | null; // Null unless mastered
  completedAt: string | null;
  questionsProgress: Record<string, QuestionProgress>;
  bonusQuestion: Question | null;
  bonusProgress: QuestionProgress | null;
}

export interface StudentSessionPayload {
  session: ParticipantSession;
  activity: SafeActivity;
  passages: Passage[];
  vocabulary: VocabularyItem[];
  missions: SafeMission[];
  questionsByMission: Record<string, Question[]>;
  missionProgress: Record<string, MissionProgressState>;
  collectedCodes: { missionId: string; order: number; missionTitle: string; code: string; unlockedAt: string }[];
  aiQuotaLimit: number;
  totalScore: number;
  firstAttemptTotalScore: number;
  bonusTotalScore: number;
  maxTotalScore: number;
  totalHintsUsed: number;
  totalRetriesUsed: number;
}

export interface TeacherUser {
  userId: string;
  email: string;
  name: string;
  role: 'ADMIN' | 'TEACHER';
}

export interface PlatformSettings {
  authorizedTeacherEmails: string[];
  teacherAccessPasscode: string;
  defaultAiQuotaPerSession: number;
  allowFreeMissionOrderByDefault: boolean;
}

export interface AnalyticsOverview {
  totalActivities: number;
  publishedActivities: number;
  totalParticipants: number;
  completedCount: number;
  completionRate: number;
  avgScorePercent: number;
  avgFirstAttemptPercent: number;
  avgTimeMinutes: number;
  totalHintsUsed: number;
  totalAiUsed: number;
  totalRetriesUsed: number;
  missionAccuracy: {
    missionId: string;
    missionTitle: string;
    activityTitle: string;
    order: number;
    passRate: number;
    avgScorePercent: number;
    avgFirstAttemptPercent: number;
    attempts: number;
  }[];
  hardestQuestions: {
    questionId: string;
    questionText: string;
    missionTitle: string;
    wrongRate: number;
    totalAttempts: number;
  }[];
  participantReports: {
    playerId: string;
    studentName: string;
    studentCode: string;
    teamName: string;
    activityId: string;
    activityTitle: string;
    firstAttemptScore: number;
    bestScore: number;
    bonusScore: number;
    totalScore: number;
    maxScore: number;
    scorePercent: number;
    missionsMastered: number;
    missionsCompleted: number;
    totalMissions: number;
    retryCount: number;
    masterySummary: string;
    hintsUsed: number;
    aiUsed: number;
    timeMinutes: number;
    finalUnlocked: boolean;
    startedAt: string;
    completedAt: string | null;
  }[];
}
