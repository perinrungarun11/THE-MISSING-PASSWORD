import React, { useEffect, useRef, useState } from 'react';
import { api } from './api';
import type { SafeActivity, StudentSessionPayload, TeacherUser, UILang } from './types';
import { TopBar, StudentTab, TeacherTab } from './components/TopBar';
import { LandingPage } from './components/LandingPage';
import { MissionBriefing } from './components/MissionBriefing';
import { ReadingRoom } from './components/ReadingRoom';
import { MissionRoom } from './components/MissionRoom';
import { FinalVault } from './components/FinalVault';
import { TeacherLogin } from './components/TeacherLogin';
import { TeacherPortal } from './components/TeacherPortal';
import { AIPromptMode, AITutorDrawer } from './components/AITutorDrawer';
import {
  isAmbientEnabled,
  isSfxEnabled,
  playButtonClick,
  resolveLessonTheme,
  setAmbientEnabled as persistAmbientEnabled,
  setSfxEnabled as persistSfxEnabled,
  startThemeAmbient,
  stopThemeAmbient,
} from './utils/soundEffects';

const STUDENT_SESSION_KEY = 'tmp_student_session_id';
const TEACHER_TOKEN_KEY = 'tmp_teacher_token';
const TEACHER_USER_KEY = 'tmp_teacher_user';
const UI_LANG_KEY = 'tmp_ui_lang';

export function App() {
  const [cases, setCases] = useState<SafeActivity[]>([]);
  const [mode, setMode] = useState<'landing' | 'student' | 'teacher-login' | 'teacher'>('landing');
  const [studentTab, setStudentTab] = useState<StudentTab>('briefing');
  const [teacherTab, setTeacherTab] = useState<TeacherTab>('overview');
  const [uiLang, setUiLang] = useState<UILang>(() => {
    const saved = localStorage.getItem(UI_LANG_KEY);
    return saved === 'en' ? 'en' : 'th';
  });

  const [sfxEnabled, setSfxEnabled] = useState<boolean>(() => isSfxEnabled());
  const [ambientEnabled, setAmbientEnabled] = useState<boolean>(() => isAmbientEnabled());

  const handleChangeUiLang = (lang: UILang) => {
    setUiLang(lang);
    localStorage.setItem(UI_LANG_KEY, lang);
  };

  const [savedSessionId, setSavedSessionId] = useState<string | null>(() =>
    localStorage.getItem(STUDENT_SESSION_KEY)
  );
  const [sessionData, setSessionData] = useState<StudentSessionPayload | null>(null);

  const [teacherToken, setTeacherToken] = useState<string | null>(() =>
    localStorage.getItem(TEACHER_TOKEN_KEY)
  );
  const [teacherUser, setTeacherUser] = useState<TeacherUser | null>(() => {
    try {
      const raw = localStorage.getItem(TEACHER_USER_KEY);
      return raw ? (JSON.parse(raw) as TeacherUser) : null;
    } catch {
      return null;
    }
  });

  // AI Tutor Drawer state
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPromptMode, setAiPromptMode] = useState<AIPromptMode>('CHAT');
  const [aiInitialQuery, setAiInitialQuery] = useState('');
  const [aiQuestionCtx, setAiQuestionCtx] = useState<string | undefined>(undefined);
  const [previewActivity, setPreviewActivity] = useState<SafeActivity | null>(null);

  const activeTheme = resolveLessonTheme(
    mode === 'student' && sessionData
      ? sessionData.activity
      : previewActivity || cases[0] || null
  );
  const activeThemeRef = useRef(activeTheme);
  activeThemeRef.current = activeTheme;

  const ambientEnabledRef = useRef(ambientEnabled);
  ambientEnabledRef.current = ambientEnabled;

  // Global delegated tactile Liquid Glass button click sound
  useEffect(() => {
    const handlePointerClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest('button, [role="button"]') as HTMLButtonElement | null;
      if (!btn || btn.disabled || btn.getAttribute('aria-disabled') === 'true') return;
      if (btn.dataset.sfx === 'none') return;

      const sfxAttr = btn.dataset.sfx;
      const variant: 'default' | 'primary' | 'soft' =
        sfxAttr === 'primary' ||
        btn.classList.contains('glass-btn-primary') ||
        btn.type === 'submit'
          ? 'primary'
          : sfxAttr === 'soft'
          ? 'soft'
          : 'default';

      playButtonClick(variant, activeThemeRef.current);

      if (ambientEnabledRef.current) {
        startThemeAmbient(activeThemeRef.current);
      }
    };

    document.addEventListener('click', handlePointerClick, true);
    return () => {
      document.removeEventListener('click', handlePointerClick, true);
    };
  }, []);

  // Sync theme ambient soundscape when theme or toggle changes
  useEffect(() => {
    if (ambientEnabled) {
      startThemeAmbient(activeTheme);
    } else {
      stopThemeAmbient();
    }
  }, [ambientEnabled, activeTheme]);

  useEffect(() => {
    return () => stopThemeAmbient();
  }, []);

  const handleToggleSfx = () => {
    const next = !sfxEnabled;
    persistSfxEnabled(next);
    setSfxEnabled(next);
    if (next) {
      playButtonClick('primary', activeTheme);
    }
  };

  const handleToggleAmbient = () => {
    const next = !ambientEnabled;
    persistAmbientEnabled(next);
    setAmbientEnabled(next);
    if (next) {
      startThemeAmbient(activeTheme);
    } else {
      stopThemeAmbient();
    }
  };

  const fetchCases = async () => {
    try {
      const res = await api.getPublicCases();
      setCases(res.cases);
    } catch {
      // ignore initial error
    }
  };

  useEffect(() => {
    fetchCases();
    if (savedSessionId) {
      api.getSession(savedSessionId).catch(() => {
        localStorage.removeItem(STUDENT_SESSION_KEY);
        setSavedSessionId(null);
      });
    }
  }, []);

  const handleJoinMission = async (params: {
    missionCode: string;
    studentName: string;
    studentCode: string;
    teamName: string;
  }) => {
    const payload = await api.joinMission(params);
    localStorage.setItem(STUDENT_SESSION_KEY, payload.session.sessionId);
    setSavedSessionId(payload.session.sessionId);
    setSessionData(payload);
    setMode('student');
    setStudentTab('briefing');
  };

  const handleResumeSession = async (sessionId: string) => {
    try {
      const payload = await api.getSession(sessionId);
      setSessionData(payload);
      setMode('student');
      setStudentTab(payload.session.finalUnlocked ? 'vault' : 'missions');
    } catch {
      localStorage.removeItem(STUDENT_SESSION_KEY);
      setSavedSessionId(null);
    }
  };

  const handleExitStudentSession = () => {
    setSessionData(null);
    setMode('landing');
    setAiOpen(false);
  };

  const handleStartNewCase = () => {
    localStorage.removeItem(STUDENT_SESSION_KEY);
    setSavedSessionId(null);
    setSessionData(null);
    setMode('landing');
    setAiOpen(false);
  };

  const handleOpenTeacherPortal = () => {
    if (teacherToken && teacherUser) {
      setMode('teacher');
    } else {
      setMode('teacher-login');
    }
  };

  const handleTeacherLoginSuccess = (token: string, user: TeacherUser) => {
    localStorage.setItem(TEACHER_TOKEN_KEY, token);
    localStorage.setItem(TEACHER_USER_KEY, JSON.stringify(user));
    setTeacherToken(token);
    setTeacherUser(user);
    setMode('teacher');
    setTeacherTab('overview');
  };

  const handleTeacherSignOut = () => {
    localStorage.removeItem(TEACHER_TOKEN_KEY);
    localStorage.removeItem(TEACHER_USER_KEY);
    setTeacherToken(null);
    setTeacherUser(null);
    setMode('landing');
  };

  const openAIWithContext = (
    promptType: AIPromptMode,
    query: string,
    questionContext?: string
  ) => {
    setAiPromptMode(promptType);
    setAiInitialQuery(query);
    setAiQuestionCtx(questionContext);
    setAiOpen(true);
  };

  return (
    <div className="liquid-canvas text-slate-100 flex flex-col" data-theme={activeTheme}>
      <TopBar
        mode={mode === 'teacher-login' ? 'landing' : mode}
        uiLang={uiLang}
        activeStudentTab={studentTab}
        onSelectStudentTab={setStudentTab}
        activeTeacherTab={teacherTab}
        onSelectTeacherTab={setTeacherTab}
        onGoHome={() => {
          setMode('landing');
        }}
        onOpenTeacherPortal={handleOpenTeacherPortal}
        onOpenAI={
          mode === 'student' && sessionData
            ? () => openAIWithContext('CHAT', '')
            : undefined
        }
        onExitSession={mode === 'student' ? handleExitStudentSession : undefined}
        onTeacherSignOut={mode === 'teacher' ? handleTeacherSignOut : undefined}
        aiQuotaRemaining={
          sessionData
            ? Math.max(0, sessionData.aiQuotaLimit - sessionData.session.aiRequestsUsed)
            : undefined
        }
      />

      <div className="flex-1">
        {mode === 'landing' && (
          <LandingPage
            cases={cases}
            uiLang={uiLang}
            onChangeUiLang={handleChangeUiLang}
            sfxEnabled={sfxEnabled}
            onToggleSfx={handleToggleSfx}
            ambientEnabled={ambientEnabled}
            onToggleAmbient={handleToggleAmbient}
            lessonTheme={activeTheme}
            onPreviewActivityChange={setPreviewActivity}
            savedSessionId={savedSessionId}
            onResumeSession={handleResumeSession}
            onJoinMission={handleJoinMission}
            onOpenTeacherPortal={handleOpenTeacherPortal}
          />
        )}

        {mode === 'student' && sessionData && (
          <>
            {studentTab === 'briefing' && (
              <MissionBriefing
                sessionData={sessionData}
                uiLang={uiLang}
                onChangeUiLang={handleChangeUiLang}
                sfxEnabled={sfxEnabled}
                onToggleSfx={handleToggleSfx}
                ambientEnabled={ambientEnabled}
                onToggleAmbient={handleToggleAmbient}
                onAcceptMission={() => setStudentTab('reading')}
                onGoToMissions={() => setStudentTab('missions')}
              />
            )}

            {studentTab === 'reading' && (
              <ReadingRoom
                sessionData={sessionData}
                uiLang={uiLang}
                onChangeUiLang={handleChangeUiLang}
                sfxEnabled={sfxEnabled}
                onToggleSfx={handleToggleSfx}
                ambientEnabled={ambientEnabled}
                onToggleAmbient={handleToggleAmbient}
                onGoToMissions={() => setStudentTab('missions')}
                onAskAIWithPrompt={(pType, query) => openAIWithContext(pType, query)}
              />
            )}

            {studentTab === 'missions' && (
              <MissionRoom
                sessionData={sessionData}
                uiLang={uiLang}
                onChangeUiLang={handleChangeUiLang}
                sfxEnabled={sfxEnabled}
                onToggleSfx={handleToggleSfx}
                ambientEnabled={ambientEnabled}
                onToggleAmbient={handleToggleAmbient}
                onSessionUpdate={setSessionData}
                onOpenReadingRoom={() => setStudentTab('reading')}
                onOpenVault={() => setStudentTab('vault')}
                onAskAI={(pType, query, qCtx) => openAIWithContext(pType, query, qCtx)}
              />
            )}

            {studentTab === 'vault' && (
              <FinalVault
                sessionData={sessionData}
                uiLang={uiLang}
                onSessionUpdate={setSessionData}
                onBackToMissions={() => setStudentTab('missions')}
                onStartNewCase={handleStartNewCase}
              />
            )}

            <AITutorDrawer
              isOpen={aiOpen}
              onClose={() => setAiOpen(false)}
              uiLang={uiLang}
              sessionData={sessionData}
              onSessionUpdate={setSessionData}
              initialMode={aiPromptMode}
              initialQuery={aiInitialQuery}
              questionContext={aiQuestionCtx}
            />
          </>
        )}

        {mode === 'teacher-login' && (
          <TeacherLogin
            uiLang={uiLang}
            onLoginSuccess={handleTeacherLoginSuccess}
            onBackHome={() => setMode('landing')}
          />
        )}

        {mode === 'teacher' && teacherToken && teacherUser && (
          <TeacherPortal
            token={teacherToken}
            user={teacherUser}
            uiLang={uiLang}
            onChangeUiLang={handleChangeUiLang}
            sfxEnabled={sfxEnabled}
            onToggleSfx={handleToggleSfx}
            activeTab={teacherTab}
            onChangeTab={setTeacherTab}
            onCasesUpdated={fetchCases}
            onAuthExpired={() => {
              localStorage.removeItem(TEACHER_TOKEN_KEY);
              localStorage.removeItem(TEACHER_USER_KEY);
              setTeacherToken(null);
              setTeacherUser(null);
              setMode('teacher-login');
            }}
          />
        )}
      </div>

      <footer className="border-t border-white/10 bg-slate-950/35 backdrop-blur-md py-5 text-center text-xs text-slate-400">
        <span>
          {uiLang === 'th'
            ? 'THE MISSING PASSWORD · แพลตฟอร์มเกมฝึกอ่านภาษาอังกฤษแบบถอดรหัสลับ'
            : 'THE MISSING PASSWORD · Interactive English Reading Escape Room Platform'}
        </span>
      </footer>
    </div>
  );
}

export default App;
