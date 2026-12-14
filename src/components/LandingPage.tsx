import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Globe,
  Image as ImageIcon,
  BookOpen,
  Compass,
  KeyRound,
  Lock,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { LessonSoundTheme, SafeActivity, UILang } from '../types';
import { getThemeLabel, resolveLessonTheme } from '../utils/soundEffects';
import { SoundControls } from './SoundControls';
import { LessonScene3D } from './LessonScene3D';
import { LessonCarousel } from './LessonCarousel';

interface LandingPageProps {
  cases: SafeActivity[];
  savedSessionId: string | null;
  uiLang: UILang;
  onChangeUiLang: (lang: UILang) => void;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  ambientEnabled: boolean;
  onToggleAmbient: () => void;
  lessonTheme: LessonSoundTheme;
  onPreviewActivityChange?: (activity: SafeActivity | null) => void;
  onResumeSession: (sessionId: string) => void;
  onJoinMission: (params: {
    missionCode: string;
    studentName: string;
    studentCode: string;
    teamName: string;
  }) => Promise<void>;
  onOpenTeacherPortal: () => void;
}

const DEFAULT_LIGHTHOUSE_COVER = '/src/assets/images/hero_lighthouse_1794625531498.jpg';

export const LandingPage: React.FC<LandingPageProps> = ({
  cases,
  savedSessionId,
  uiLang,
  onChangeUiLang,
  sfxEnabled,
  onToggleSfx,
  ambientEnabled,
  onToggleAmbient,
  lessonTheme,
  onPreviewActivityChange,
  onResumeSession,
  onJoinMission,
  onOpenTeacherPortal,
}) => {
  const [missionCode, setMissionCode] = useState('LIGHT14');
  const [studentName, setStudentName] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [teamName, setTeamName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);
  const [showCoverOverlay, setShowCoverOverlay] = useState(false);

  const studentNameInputRef = useRef<HTMLInputElement>(null);
  const th = uiLang === 'th';

  // Keep selectedActivityId synced with loaded cases
  useEffect(() => {
    if (cases.length === 0) return;
    setSelectedActivityId((prev) => {
      if (prev && cases.some((c) => c.activityId === prev)) return prev;
      return cases[0].activityId;
    });
  }, [cases]);

  const selectedCase = useMemo(() => {
    if (cases.length === 0) return null;
    return (
      cases.find((c) => c.activityId === selectedActivityId) ||
      cases.find((c) => c.missionCode.toUpperCase() === missionCode.trim().toUpperCase()) ||
      cases[0]
    );
  }, [cases, selectedActivityId, missionCode]);

  const activeStageTheme: LessonSoundTheme = selectedCase
    ? resolveLessonTheme(selectedCase)
    : lessonTheme;

  const activeCoverUrl =
    selectedCase?.coverImage ||
    (selectedCase?.missionCode.toUpperCase() === 'LIGHT14'
      ? DEFAULT_LIGHTHOUSE_COVER
      : undefined);

  useEffect(() => {
    onPreviewActivityChange?.(selectedCase);
  }, [selectedCase, onPreviewActivityChange]);

  const handleSelectCase = (activity: SafeActivity, scrollToJoin = false) => {
    setSelectedActivityId(activity.activityId);
    setMissionCode(activity.missionCode);
    setShowCoverOverlay(false);
    if (scrollToJoin) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      window.setTimeout(() => {
        studentNameInputRef.current?.focus();
      }, 320);
    }
  };

  const handleMissionCodeInput = (val: string) => {
    const clean = val.toUpperCase();
    setMissionCode(clean);
    const matched = cases.find((c) => c.missionCode.toUpperCase() === clean.trim());
    if (matched) {
      setSelectedActivityId(matched.activityId);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onJoinMission({
        missionCode,
        studentName,
        studentCode,
        teamName,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : th
          ? 'ไม่สามารถเข้าร่วมภารกิจได้ กรุณาตรวจสอบรหัส'
          : 'Unable to join mission.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
      {/* Workspace Language & Audio Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-end gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <SoundControls
            uiLang={uiLang}
            sfxEnabled={sfxEnabled}
            onToggleSfx={onToggleSfx}
            ambientEnabled={ambientEnabled}
            onToggleAmbient={onToggleAmbient}
            lessonTheme={activeStageTheme}
          />
          <div
            className="glass-well inline-flex items-center gap-1 rounded-lg p-1"
            role="group"
            aria-label="UI Language"
          >
            <Globe className="ml-2 mr-1 h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            <button
              type="button"
              onClick={() => onChangeUiLang('th')}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                th ? 'glass-btn-primary' : 'text-slate-300 hover:text-white'
              }`}
            >
              ภาษาไทย
            </button>
            <button
              type="button"
              onClick={() => onChangeUiLang('en')}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                !th ? 'glass-btn-primary' : 'text-slate-300 hover:text-white'
              }`}
            >
              English
            </button>
          </div>
        </div>
      </div>

      {/* Resume Session Callout if player refreshed mid-game */}
      {savedSessionId && (
        <div className="glass-panel mb-8 flex flex-col gap-3 rounded-xl border-amber-400/40 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-amber-300">
              {th ? 'พบบันทึกภารกิจที่เล่นค้างไว้' : 'Active Investigation Session Found'}
            </p>
            <p className="text-xs text-slate-300">
              {th
                ? 'คุณสามารถกดเล่นต่อจากจุดเดิมได้ทันทีโดยไม่เสียคะแนนและรหัสลับที่เก็บไว้'
                : 'Resume where you left off without losing scores or collected codes.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onResumeSession(savedSessionId)}
            className="glass-btn-primary inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{th ? 'เล่นต่อจากเดิม' : 'Resume Mission'}</span>
          </button>
        </div>
      )}

      {/* Hero Split: Left Join Form + Right Interactive 3D Spotlight Stage */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
        {/* Left: Simplified Join Game Form */}
        <div className="glass-panel flex flex-col justify-between rounded-2xl p-6 sm:p-8 lg:col-span-6">
          <div>
            <p className="text-xs font-medium tracking-wide text-amber-300">
              {th
                ? 'เกมอ่านภาษาอังกฤษแนวไขปริศนา (Easy Mode)'
                : 'Interactive English Reading Escape Room'}
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {th ? 'อ่านทีละช่วง ฝึกคำศัพท์ ปลดล็อกรหัสลับ' : 'Read. Think. Investigate. Unlock.'}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              {th
                ? 'กรอกรหัสเข้าร่วมเกมจากคุณครู แล้วฝึกอ่านภาษาอังกฤษทีละย่อหน้า พร้อมคำแปล เสียงอ่าน และตัวช่วย AI'
                : 'Enter your classroom Mission Code to read paragraph-by-paragraph with audio, vocabulary hints, and AI guidance.'}
            </p>

            <form onSubmit={handleSubmit} className="mt-7 space-y-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="mission-code"
                    className="block text-xs font-semibold text-slate-200"
                  >
                    {th ? 'รหัสเข้าร่วมเกม (Mission Code)' : 'Mission Code'}
                  </label>
                  <span className="text-xs text-slate-300">
                    {th ? 'รหัสแนะนำ:' : 'Quick pick:'}{' '}
                    {(cases.length > 0 ? cases.slice(0, 3) : []).map((c, idx) => (
                      <React.Fragment key={c.activityId}>
                        {idx > 0 && <span className="mx-1 text-slate-500">·</span>}
                        <button
                          type="button"
                          onClick={() => handleSelectCase(c, false)}
                          className={`font-mono hover:underline cursor-pointer ${
                            missionCode.toUpperCase() === c.missionCode.toUpperCase()
                              ? 'text-amber-300 font-semibold'
                              : 'text-slate-300 hover:text-amber-200'
                          }`}
                        >
                          {c.missionCode}
                        </button>
                      </React.Fragment>
                    ))}
                  </span>
                </div>
                <input
                  id="mission-code"
                  type="text"
                  required
                  value={missionCode}
                  onChange={(e) => handleMissionCodeInput(e.target.value)}
                  placeholder={th ? 'เช่น LIGHT14' : 'e.g. LIGHT14'}
                  className="glass-input mt-1.5 w-full rounded-lg px-4 py-3 font-mono text-base font-semibold tracking-widest text-amber-300 placeholder:text-slate-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="student-name"
                    className="block text-xs font-semibold text-slate-200"
                  >
                    {th ? 'ชื่อ-นามสกุล หรือชื่อเล่น' : 'Student Name'}
                  </label>
                  <input
                    ref={studentNameInputRef}
                    id="student-name"
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder={th ? 'พิมพ์ชื่อของคุณ' : 'Your name'}
                    className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-400"
                  />
                </div>
                <div>
                  <label
                    htmlFor="student-code"
                    className="block text-xs font-semibold text-slate-200"
                  >
                    {th ? 'เลขที่ / รหัสนักเรียน (ไม่บังคับ)' : 'Student ID (Optional)'}
                  </label>
                  <input
                    id="student-code"
                    type="text"
                    value={studentCode}
                    onChange={(e) => setStudentCode(e.target.value)}
                    placeholder={th ? 'เช่น 67014' : 'e.g. 67014'}
                    className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 font-mono text-sm text-slate-100 placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="team-name"
                  className="block text-xs font-semibold text-slate-200"
                >
                  {th ? 'ชื่อทีม (ไม่บังคับ)' : 'Team Name'}
                </label>
                <input
                  id="team-name"
                  type="text"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder={th ? 'เช่น ทีมนักสืบประภาคาร' : 'e.g. Harbor Detectives'}
                  className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-400"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-400/40 bg-red-500/15 px-4 py-2.5 text-xs text-red-100"
                >
                  {error}
                </div>
              )}

              <div className="pt-1 flex flex-wrap items-center gap-4">
                <button
                  type="submit"
                  disabled={submitting}
                  className="glass-btn-primary inline-flex items-center justify-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>
                    {submitting
                      ? th
                        ? 'กำลังเปิดบทเรียน...'
                        : 'Opening Case File...'
                      : th
                      ? 'เริ่มเล่นและฝึกอ่านเลย'
                      : 'Start Mission'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenTeacherPortal}
                  className="text-xs font-medium text-slate-300 hover:text-amber-300 transition-colors cursor-pointer"
                >
                  {th ? 'เข้าสู่ระบบสำหรับครู →' : 'Sign in as Teacher →'}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Right: Featured Interactive 3D Diorama Stage synced to Carousel selection */}
        <div className="relative flex min-h-[400px] lg:min-h-[470px] flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-[#070b16] shadow-2xl lg:col-span-6">
          {/* Interactive Three.js 3D Scene */}
          <div className="absolute inset-0">
            <LessonScene3D
              theme={activeStageTheme}
              coverImage={activeCoverUrl}
              title={selectedCase?.title || 'Lighthouse Ghost'}
              showCoverOverlay={showCoverOverlay}
            />
          </div>

          {/* Top Bar Overlays (solid rgba without backdrop-filter over WebGL) */}
          <div className="pointer-events-none relative z-20 flex flex-wrap items-center justify-between gap-2 p-4 sm:p-5">
            <div
              className="pointer-events-auto inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200"
              style={{ backgroundColor: 'rgba(7, 11, 22, 0.84)' }}
            >
              <span className="text-amber-300 font-semibold">
                {th ? 'ฉาก 3 มิติโต้ตอบได้' : 'Interactive 3D Stage'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-300">
                {th ? 'ลากเพื่อหมุนดูรอบด้าน' : 'Drag to orbit'}
              </span>
            </div>

            {activeCoverUrl && (
              <button
                type="button"
                onClick={() => setShowCoverOverlay((prev) => !prev)}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:border-amber-400/60 cursor-pointer whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'rgba(7, 11, 22, 0.86)' }}
              >
                {showCoverOverlay ? (
                  <>
                    <Box className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    <span>{th ? 'ดูฉาก 3 มิติ' : 'View 3D Scene'}</span>
                  </>
                ) : (
                  <>
                    <ImageIcon className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    <span>{th ? 'ดูภาพหน้าปก' : 'View Cover'}</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Bottom Spotlight Info Overlay */}
          <div
            className="pointer-events-none relative z-20 p-6 sm:p-8"
            style={{
              background:
                'linear-gradient(to top, rgba(7, 11, 22, 0.96) 0%, rgba(7, 11, 22, 0.78) 60%, rgba(7, 11, 22, 0) 100%)',
            }}
          >
            <div className="flex flex-wrap items-center gap-2 text-xs text-amber-300">
              <span>{selectedCase?.unit || 'Unit 14'}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedCase?.level || 'M.5'}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {selectedCase?.timeLimit || 40} {th ? 'นาที' : 'min'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                CODE: {selectedCase?.missionCode || 'LIGHT14'}
              </span>
            </div>
            <h2 className="mt-1.5 font-display text-2xl font-bold text-white">
              {th ? 'เรื่องแนะนำ: ' : 'Featured Case: '}
              {selectedCase?.title || 'Lighthouse Ghost'}
            </h2>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-200 line-clamp-2">
              {selectedCase?.briefingSummary ||
                (th
                  ? 'แสงปริศนากลางดึกบนประภาคารร้างริมทะเลสาบ อ่านทีละย่อหน้า กดฟังเสียงภาษาอังกฤษ แตะคำศัพท์เพื่อดูคำแปล และไขรหัสลับทั้ง 5 ด่าน'
                  : 'Strange midnight flashes inside an automated lakeside tower spark rumors of George’s ghost. Read step-by-step and unlock the vault.')}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>{getThemeLabel(activeStageTheme, th)}</span>
              {selectedCase && (
                <button
                  type="button"
                  onClick={() => handleSelectCase(selectedCase, true)}
                  className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 px-3 py-1.5 font-semibold text-amber-200 transition-colors hover:border-amber-300 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                  style={{ backgroundColor: 'rgba(245, 158, 11, 0.16)' }}
                >
                  <span>
                    {th
                      ? `ใช้รหัส ${selectedCase.missionCode} เล่นเรื่องนี้`
                      : `Load ${selectedCase.missionCode}`}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Netflix-Style Horizontal Content Carousel for ALL System Lessons */}
      <LessonCarousel
        cases={cases}
        selectedActivityId={selectedCase?.activityId || null}
        uiLang={uiLang}
        onSelectCase={handleSelectCase}
      />

      {/* How It Works */}
      <section id="how-it-works" className="mt-16 border-t border-white/10 pt-12">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-100">
              {th ? 'ขั้นตอนการเล่น 4 ขั้นง่าย ๆ' : 'How It Works'}
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              {th
                ? 'ออกแบบให้ฝึกอ่านภาษาอังกฤษได้ด้วยตนเอง แม้ยังไม่คล่องศัพท์ภาษาอังกฤษ'
                : 'Four clear steps from guided paragraph reading to unlocking the final cipher.'}
            </p>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: th ? '01. อ่านทีละย่อหน้า' : '01. Reading Room',
              title: th ? 'อ่านสั้น ๆ พร้อมเสียงอ่าน' : 'Read & Listen Step-by-Step',
              desc: th
                ? 'อ่านบทความภาษาอังกฤษทีละย่อหน้า กดฟังเสียงอ่าน และแตะคำศัพท์เพื่อดูคำแปลภาษาไทยทันที'
                : 'Read one paragraph at a time, listen to English audio, and tap highlighted words for instant meanings.',
              icon: BookOpen,
            },
            {
              step: th ? '02. ตอบทีละข้อ' : '02. Single-Question Focus',
              title: th ? 'ทำภารกิจทีละข้อไม่สับสน' : 'Solve One Clue at a Time',
              desc: th
                ? 'เห็นเบาะแสจากเนื้อเรื่องตรงหน้า พร้อมปุ่มแปลโจทย์และขอคำใบ้ก่อนเลือกคำตอบ'
                : 'Stay focused with passage clues, audio playback, and Thai question explanations.',
              icon: Compass,
            },
            {
              step: th ? '03. ตอบผิดฝึกใหม่ได้' : '03. Smart Retry',
              title: th ? 'เรียนรู้จากข้อผิดพลาด' : 'Learn Without Penalty',
              desc: th
                ? 'ตอบผิดระบบอธิบายเหตุผลให้และให้ลองแก้เฉพาะข้อที่ผิด หรือทำข้อโบนัสเก็บคะแนนเพิ่มได้'
                : 'Review gentle explanations, retry only missed questions, or earn bonus points.',
              icon: KeyRound,
            },
            {
              step: th ? '04. ปลดล็อกรหัสลับ' : '04. Final Vault',
              title: th ? 'รวบรวมตัวเลขไขปริศนา' : 'Crack the Password',
              desc: th
                ? 'สะสมรหัสลับครบทั้ง 5 ด่านเพื่อปลดล็อกห้องนิรภัยและดูสรุปคะแนนพัฒนาการ'
                : 'Combine the secret code digits earned from all missions to unlock the final report.',
              icon: Lock,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="glass-card rounded-xl p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-medium text-amber-300">
                    {item.step}
                  </span>
                  <Icon className="h-4 w-4 text-slate-300" aria-hidden="true" />
                </div>
                <h3 className="mt-3 font-display text-lg font-semibold text-white">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
};
