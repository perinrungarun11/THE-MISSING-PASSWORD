import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  Globe,
  Lock,
  TrendingUp,
} from 'lucide-react';
import type { StudentSessionPayload, UILang } from '../types';
import {
  getThemeLabel,
  playMissionEnterSound,
  resolveLessonTheme,
} from '../utils/soundEffects';
import { SoundControls } from './SoundControls';

interface MissionBriefingProps {
  sessionData: StudentSessionPayload;
  uiLang: UILang;
  onChangeUiLang: (lang: UILang) => void;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  ambientEnabled: boolean;
  onToggleAmbient: () => void;
  onAcceptMission: () => void;
  onGoToMissions: () => void;
}

export const MissionBriefing: React.FC<MissionBriefingProps> = ({
  sessionData,
  uiLang,
  onChangeUiLang,
  sfxEnabled,
  onToggleSfx,
  ambientEnabled,
  onToggleAmbient,
  onAcceptMission,
  onGoToMissions,
}) => {
  const [imgError, setImgError] = useState(false);
  const { activity, session, missions, missionProgress } = sessionData;
  const passedCount = missions.filter((m) => missionProgress[m.missionId]?.passed).length;
  const th = uiLang === 'th';
  const lessonTheme = resolveLessonTheme(activity);
  const coverSrc =
    activity.coverImage || '/src/assets/images/briefing_case_file_1794625532900.jpg';

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-10">
      {/* Language & Audio Switcher */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-300">
          {th
            ? 'ขั้นตอนที่ 1: อ่านคำแนะนำสั้น ๆ แล้วกดเริ่มอ่านเนื้อเรื่องทีละย่อหน้า'
            : 'Step 1: Review the case briefing and start reading paragraph-by-paragraph'}
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <SoundControls
            uiLang={uiLang}
            sfxEnabled={sfxEnabled}
            onToggleSfx={onToggleSfx}
            ambientEnabled={ambientEnabled}
            onToggleAmbient={onToggleAmbient}
            lessonTheme={lessonTheme}
          />
          <div className="glass-well inline-flex items-center gap-1 rounded-lg p-1">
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

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
        {/* Left Dossier Visual */}
        <div className="glass-panel relative flex min-h-[300px] flex-col justify-end overflow-hidden rounded-2xl lg:col-span-5">
          {!imgError ? (
            <img
              src={coverSrc}
              alt={activity.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-900 to-slate-900/60 flex items-center justify-center">
              <FileText className="h-14 w-14 text-amber-500/40" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#070b16] via-[#070b16]/50 to-transparent" />
          <div className="relative z-10 p-6">
            <p className="font-mono text-xs font-semibold text-amber-300">
              {activity.caseNumber}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-white">
              {activity.title}
            </h1>
            <p className="mt-2 text-xs text-slate-200">
              {th ? 'ผู้เล่น' : 'Detective'}: {session.studentName} · {th ? 'ทีม' : 'Team'}:{' '}
              {session.teamName}
            </p>
          </div>
        </div>

        {/* Right Briefing Details */}
        <div className="glass-panel flex flex-col justify-between rounded-2xl p-6 sm:p-8 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span className="font-medium text-amber-300">{activity.unit}</span>
              <span aria-hidden="true">·</span>
              <span>
                {th ? 'ระดับ' : 'Level'} {activity.level}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
                {activity.timeLimit} {th ? 'นาที' : 'minutes'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {th
                  ? `ผ่านแล้ว ${passedCount}/${missions.length} ด่าน`
                  : `${passedCount}/${missions.length} missions mastered`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-sky-300">{getThemeLabel(lessonTheme, th)}</span>
            </div>

            <h2 className="mt-3 font-display text-2xl font-bold text-white">
              {th ? 'ภารกิจของคุณวันนี้' : 'Case Briefing & Objective'}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-200 sm:text-base">
              {activity.briefingSummary}
            </p>

            <div className="glass-well mt-5 rounded-xl p-4">
              <h3 className="text-xs font-semibold text-amber-300">
                {th ? 'เป้าหมายของเกม' : 'Mission Objective'}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
                {activity.objective}
              </p>
            </div>

            {/* Missions Checklist */}
            <div className="mt-6">
              <h3 className="text-xs font-semibold text-slate-300">
                {th
                  ? `ด่านภารกิจทั้งหมด ${missions.length} ด่าน`
                  : `${missions.length} Investigation Stages`}
              </h3>
              <ul className="mt-3 divide-y divide-white/10 border-y border-white/10">
                {missions.map((m) => {
                  const prog = missionProgress[m.missionId];
                  const unlocked = prog?.unlocked;
                  const status = prog?.masteryStatus;
                  return (
                    <li
                      key={m.missionId}
                      className="flex items-center justify-between py-2.5 text-sm"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs text-amber-300 tabular-nums">
                          0{m.order}
                        </span>
                        <span className="font-medium text-slate-100">
                          {m.missionTitle}
                        </span>
                      </div>
                      {!unlocked ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{th ? 'ยังล็อก' : 'Locked'}</span>
                        </span>
                      ) : status === 'EXCELLENT' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 tabular-nums">
                          <Award className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {th ? 'ดีเยี่ยม' : 'Excellent'} ({prog.masteryScore}/{m.totalPoints})
                          </span>
                        </span>
                      ) : status === 'PASSED' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 tabular-nums">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {th ? 'ผ่านแล้ว' : 'Passed'} ({prog.masteryScore}/{m.totalPoints})
                          </span>
                        </span>
                      ) : status === 'ALMOST_THERE' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 tabular-nums">
                          <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {th ? 'ใกล้ผ่านแล้ว' : 'Almost There'} ({prog.masteryScore}/{m.totalPoints})
                          </span>
                        </span>
                      ) : status === 'NEED_PRACTICE' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-300 tabular-nums">
                          <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {th ? 'ฝึกเพิ่มอีกนิด' : 'Need Practice'} ({prog.masteryScore}/{m.totalPoints})
                          </span>
                        </span>
                      ) : status === 'NOT_MASTERED' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 tabular-nums">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {th ? 'ยังไม่ผ่านเกณฑ์' : 'Not Mastered'} ({prog.masteryScore}/{m.totalPoints})
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
                          <CheckCircle2 className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                          <span>{th ? 'พร้อมเล่น' : 'Ready'}</span>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-sfx="none"
              onClick={() => {
                playMissionEnterSound(lessonTheme);
                onAcceptMission();
              }}
              className="glass-btn-primary inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold cursor-pointer"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>
                {th ? 'เริ่มอ่านเนื้อเรื่องทีละย่อหน้า' : 'Start Guided Reading'}
              </span>
            </button>
            <button
              type="button"
              data-sfx="none"
              onClick={() => {
                playMissionEnterSound(lessonTheme);
                onGoToMissions();
              }}
              className="glass-btn inline-flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-medium text-slate-100 cursor-pointer"
            >
              <span>{th ? 'ข้ามไปดูด่านภารกิจ' : 'Go Directly to Missions'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </main>
  );
};
