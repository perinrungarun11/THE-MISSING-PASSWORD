import type {
  AnalyticsOverview,
  FullActivityRecord,
  PlatformSettings,
  SafeActivity,
  StudentSessionPayload,
  TeacherUser,
} from './types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export const api = {
  getPublicCases: () => requestJson<{ cases: SafeActivity[] }>('/api/public/cases'),

  joinMission: (body: {
    missionCode: string;
    studentName: string;
    studentCode?: string;
    teamName?: string;
  }) =>
    requestJson<StudentSessionPayload>('/api/student/join', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getSession: (sessionId: string) =>
    requestJson<StudentSessionPayload>(`/api/student/session/${encodeURIComponent(sessionId)}`),

  submitAnswer: (body: {
    sessionId: string;
    missionId: string;
    questionId: string;
    answer: string;
    submissionId: string;
  }) =>
    requestJson<{
      isCorrect: boolean;
      scoreAwarded: number;
      attemptNumber: number;
      explanation: string | null;
      newlyUnlockedCode: string | null;
      missionPassed: boolean;
      duplicatePrevented?: boolean;
      payload: StudentSessionPayload;
    }>('/api/student/submit-answer', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  retryWrongAnswers: (body: { sessionId: string; missionId: string }) =>
    requestJson<{
      retryRound: number;
      wrongQuestionIds: string[];
      payload: StudentSessionPayload;
    }>('/api/student/retry-wrong', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  continueMission: (body: { sessionId: string; missionId: string }) =>
    requestJson<{
      unlockedNext: boolean;
      payload: StudentSessionPayload;
    }>('/api/student/continue-mission', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  submitBonus: (body: {
    sessionId: string;
    missionId: string;
    questionId: string;
    answer: string;
    submissionId: string;
  }) =>
    requestJson<{
      isCorrect: boolean;
      bonusAwarded: number;
      explanation: string | null;
      newlyUnlockedCode: string | null;
      missionPassed: boolean;
      payload: StudentSessionPayload;
    }>('/api/student/submit-bonus', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  revealHint: (body: { sessionId: string; questionId: string; hintLevel: 1 | 2 | 3 }) =>
    requestJson<{
      hintLevel: 1 | 2 | 3;
      hintText: string;
      payload: StudentSessionPayload;
    }>('/api/student/hint', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  askAI: (body: {
    sessionId: string;
    promptType:
      | 'EXPLAIN_WORD'
      | 'EXPLAIN_SENTENCE'
      | 'READING_HINT'
      | 'PRACTICE_QUESTION'
      | 'TRANSLATE_QUESTION'
      | 'CHAT';
    userQuery: string;
    questionContext?: string;
    uiLang?: 'th' | 'en';
  }) =>
    requestJson<{
      reply: string;
      usedFallback: boolean;
      payload: StudentSessionPayload;
    }>('/api/student/ai-assist', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  unlockFinal: (body: { sessionId: string; passwordAttempt: string }) =>
    requestJson<{
      granted: boolean;
      message: string;
      payload: StudentSessionPayload;
    }>('/api/student/final-unlock', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Teacher API
  teacherLogin: (body: { email: string; passcode: string }) =>
    requestJson<{ token: string; user: TeacherUser }>('/api/teacher/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getTeacherActivities: (token: string) =>
    requestJson<{ activities: FullActivityRecord[] }>('/api/teacher/activities', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  saveTeacherActivity: (token: string, record: FullActivityRecord) =>
    requestJson<{ ok: boolean; activityId: string }>('/api/teacher/activities', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(record),
    }),

  deleteTeacherActivity: (token: string, activityId: string) =>
    requestJson<{ ok: boolean }>(`/api/teacher/activities/${encodeURIComponent(activityId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }),

  extractPdf: (token: string, body: { base64Data: string; fileName?: string }) =>
    requestJson<{ paragraphs: string[]; rawText: string }>('/api/teacher/extract-pdf', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),

  aiTranslatePassages: (token: string, body: { englishParagraphs: string[] }) =>
    requestJson<{ translations: string[]; usedFallback: boolean }>(
      '/api/teacher/ai-translate-passages',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      }
    ),

  aiSuggestVocab: (
    token: string,
    body: {
      title: string;
      level: string;
      passages: { paragraphNumber: number; englishText: string }[];
    }
  ) =>
    requestJson<{
      vocabulary: {
        word: string;
        partOfSpeech: string;
        englishMeaning: string;
        thaiMeaning: string;
        exampleSentence: string;
        paragraphRef: number;
      }[];
      usedFallback: boolean;
    }>('/api/teacher/ai-suggest-vocab', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),

  aiGenerateQuestions: (
    token: string,
    body: {
      title: string;
      level: string;
      difficultyMode: 'easy' | 'medium' | 'challenging';
      missionCount: number;
      questionsPerMission: number;
      passages: { paragraphNumber: number; englishText: string }[];
      vocabulary: { word: string; thaiMeaning: string; paragraphRef: number }[];
    }
  ) =>
    requestJson<{
      missions: {
        missionTitle: string;
        missionType: 'VOCABULARY' | 'MAIN_IDEA' | 'TRUE_FALSE' | 'EVIDENCE_HUNT' | 'TIMELINE';
        description: string;
        secretCode: string;
        passScore: number;
        questions: {
          questionType:
            | 'MULTIPLE_CHOICE'
            | 'TRUE_FALSE'
            | 'FILL_BLANKS'
            | 'SEQUENCING'
            | 'EVIDENCE_SELECTION'
            | 'SHORT_ANSWER';
          questionText: string;
          options: string[];
          points: number;
          maxAttempts: number;
          hint1: string;
          hint2: string;
          hint3: string;
          paragraphRef: number;
          isBonus?: boolean;
          correctAnswer: string;
          acceptedAnswers: string[];
          explanation: string;
        }[];
      }[];
      usedFallback: boolean;
    }>('/api/teacher/ai-generate-questions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),

  getTeacherAnalytics: (token: string, activityId = 'ALL') =>
    requestJson<AnalyticsOverview>(
      `/api/teacher/analytics?activityId=${encodeURIComponent(activityId)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    ),

  exportResultsCsv: async (token: string, activityId = 'ALL') => {
    const res = await fetch(`/api/teacher/export/${encodeURIComponent(activityId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Failed to export report.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `the-missing-password-${activityId.toLowerCase()}-report.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  getTeacherSettings: (token: string) =>
    requestJson<{ settings: PlatformSettings }>('/api/teacher/settings', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  clearStudentHistory: (token: string, activityId = 'ALL') =>
    requestJson<{ ok: boolean; removedCount: number }>(
      `/api/teacher/student-history?activityId=${encodeURIComponent(activityId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  deleteStudentSession: (token: string, playerId: string) =>
    requestJson<{ ok: boolean; removed: boolean }>(
      `/api/teacher/student-history/${encodeURIComponent(playerId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  updateTeacherSettings: (
    token: string,
    body: Partial<PlatformSettings>
  ) =>
    requestJson<{ settings: PlatformSettings }>('/api/teacher/settings', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),
};
