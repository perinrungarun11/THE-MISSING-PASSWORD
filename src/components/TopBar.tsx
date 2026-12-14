import React from 'react';
import { KeyRound, LogOut, MessageSquareText, ShieldCheck } from 'lucide-react';
import type { UILang } from '../types';

export type StudentTab = 'briefing' | 'reading' | 'missions' | 'vault';
export type TeacherTab = 'overview' | 'activities' | 'builder' | 'settings';

interface TopBarProps {
  mode: 'landing' | 'student' | 'teacher';
  uiLang: UILang;
  activeStudentTab?: StudentTab;
  onSelectStudentTab?: (tab: StudentTab) => void;
  activeTeacherTab?: TeacherTab;
  onSelectTeacherTab?: (tab: TeacherTab) => void;
  onGoHome: () => void;
  onOpenTeacherPortal: () => void;
  onOpenAI?: () => void;
  onExitSession?: () => void;
  onTeacherSignOut?: () => void;
  aiQuotaRemaining?: number;
}

export const TopBar: React.FC<TopBarProps> = ({
  mode,
  uiLang,
  activeStudentTab,
  onSelectStudentTab,
  activeTeacherTab,
  onSelectTeacherTab,
  onGoHome,
  onOpenTeacherPortal,
  onOpenAI,
  onExitSession,
  onTeacherSignOut,
  aiQuotaRemaining,
}) => {
  const th = uiLang === 'th';

  return (
    <header className="glass-header sticky top-0 z-30">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        {/* Zone 1: Single-line Wordmark */}
        <button
          type="button"
          onClick={onGoHome}
          className="flex items-center gap-2.5 text-left font-display text-base font-bold tracking-tight text-slate-100 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded"
        >
          <KeyRound className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
          <span>THE MISSING PASSWORD</span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        {mode === 'landing' && (
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-200">
            <a
              href="#how-it-works"
              className="hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
            >
              {th ? 'วิธีเล่น' : 'How It Works'}
            </a>
            <a
              href="#active-cases"
              className="hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
            >
              {th ? 'บทเรียนที่เปิดเล่น' : 'Case Files'}
            </a>
            <button
              type="button"
              onClick={onOpenTeacherPortal}
              className="hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {th ? 'เข้าสู่ระบบครู' : 'Teacher Login'}
            </button>
          </nav>
        )}

        {mode === 'student' && onSelectStudentTab && (
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'briefing', label: th ? 'ภาพรวม' : 'Briefing' },
                { id: 'reading', label: th ? 'ห้องอ่านเรื่อง' : 'Reading Room' },
                { id: 'missions', label: th ? 'ด่านภารกิจ' : 'Missions' },
                { id: 'vault', label: th ? 'ปลดล็อกรหัส' : 'Final Unlock' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectStudentTab(item.id)}
                className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors pb-0.5 border-b-2 ${
                  activeStudentTab === item.id
                    ? 'border-amber-400 text-amber-300'
                    : 'border-transparent text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}

        {mode === 'teacher' && onSelectTeacherTab && (
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'overview', label: th ? 'ผลคะแนน' : 'Dashboard' },
                { id: 'activities', label: th ? 'บทเรียน' : 'Lessons' },
                { id: 'builder', label: th ? 'สร้างบทเรียน' : 'Create Lesson' },
                { id: 'settings', label: th ? 'ตั้งค่า' : 'Settings' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTeacherTab(item.id)}
                className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors pb-0.5 border-b-2 ${
                  activeTeacherTab === item.id
                    ? 'border-amber-400 text-amber-300'
                    : 'border-transparent text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}

        {/* Zone 3: 1 Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          {mode === 'landing' && (
            <button
              type="button"
              onClick={onOpenTeacherPortal}
              className="glass-btn inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-slate-100 hover:text-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <span>{th ? 'สำหรับครูผู้สอน' : 'Teacher Portal'}</span>
            </button>
          )}

          {mode === 'student' && (
            <div className="flex items-center gap-2.5">
              {onOpenAI && (
                <button
                  type="button"
                  onClick={onOpenAI}
                  className="glass-btn-primary inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {th ? 'ผู้ช่วย AI' : 'AI Tutor'}
                    {typeof aiQuotaRemaining === 'number' ? ` (${aiQuotaRemaining})` : ''}
                  </span>
                </button>
              )}
              {onExitSession && (
                <button
                  type="button"
                  onClick={onExitSession}
                  aria-label={th ? 'ออกจากห้องภารกิจ' : 'Leave mission session'}
                  title={th ? 'ออก' : 'Exit'}
                  className="glass-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{th ? 'ออก' : 'Exit'}</span>
                </button>
              )}
            </div>
          )}

          {mode === 'teacher' && onTeacherSignOut && (
            <button
              type="button"
              onClick={onTeacherSignOut}
              className="glass-btn inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{th ? 'ออกจากระบบ' : 'Sign Out'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact Mobile Sub-Nav */}
      {mode === 'student' && onSelectStudentTab && (
        <div className="flex md:hidden items-center justify-around border-t border-white/10 px-2 py-1.5 text-xs font-medium">
          {(
            [
              { id: 'briefing', label: th ? 'ภาพรวม' : 'Briefing' },
              { id: 'reading', label: th ? 'อ่านเรื่อง' : 'Reading' },
              { id: 'missions', label: th ? 'ภารกิจ' : 'Missions' },
              { id: 'vault', label: th ? 'ปลดล็อก' : 'Unlock' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectStudentTab(item.id)}
              className={`px-2.5 py-1.5 rounded-md whitespace-nowrap shrink-0 ${
                activeStudentTab === item.id
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'text-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {mode === 'teacher' && onSelectTeacherTab && (
        <div className="flex md:hidden items-center justify-around border-t border-white/10 px-2 py-1.5 text-xs font-medium">
          {(
            [
              { id: 'overview', label: th ? 'ผลคะแนน' : 'Dashboard' },
              { id: 'activities', label: th ? 'บทเรียน' : 'Lessons' },
              { id: 'builder', label: th ? 'สร้างใหม่' : 'Create' },
              { id: 'settings', label: th ? 'ตั้งค่า' : 'Settings' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTeacherTab(item.id)}
              className={`px-2.5 py-1.5 rounded-md whitespace-nowrap shrink-0 ${
                activeTeacherTab === item.id
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'text-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </header>
  );
};
