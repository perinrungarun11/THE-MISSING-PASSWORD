import React from 'react';
import { Volume2, VolumeX, Waves } from 'lucide-react';
import type { LessonSoundTheme, UILang } from '../types';
import { getThemeLabel } from '../utils/soundEffects';

interface SoundControlsProps {
  uiLang: UILang;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  ambientEnabled?: boolean;
  onToggleAmbient?: () => void;
  lessonTheme?: LessonSoundTheme;
  showAmbient?: boolean;
}

export const SoundControls: React.FC<SoundControlsProps> = ({
  uiLang,
  sfxEnabled,
  onToggleSfx,
  ambientEnabled = false,
  onToggleAmbient,
  lessonTheme = 'mystery',
  showAmbient = true,
}) => {
  const th = uiLang === 'th';
  const themeName = getThemeLabel(lessonTheme, th);

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={onToggleSfx}
        aria-pressed={sfxEnabled}
        title={th ? 'เปิด/ปิดเสียงเอฟเฟกต์ปุ่มกด' : 'Toggle button & feedback sound effects'}
        className={`glass-btn inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
          sfxEnabled ? 'text-amber-300 border-amber-400/40' : 'text-slate-400'
        }`}
      >
        {sfxEnabled ? (
          <Volume2 className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
        ) : (
          <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        )}
        <span>{th ? (sfxEnabled ? 'เสียงปุ่ม: เปิด' : 'เสียงปุ่ม: ปิด') : sfxEnabled ? 'SFX: On' : 'SFX: Off'}</span>
      </button>

      {showAmbient && onToggleAmbient && (
        <button
          type="button"
          onClick={onToggleAmbient}
          aria-pressed={ambientEnabled}
          title={themeName}
          className={`glass-btn inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
            ambientEnabled ? 'text-sky-300 border-sky-400/50' : 'text-slate-400'
          }`}
        >
          <Waves
            className={`h-3.5 w-3.5 ${ambientEnabled ? 'text-sky-400' : 'text-slate-400'}`}
            aria-hidden="true"
          />
          <span>
            {th
              ? ambientEnabled
                ? 'บรรยากาศธีม: เปิด'
                : 'บรรยากาศธีม: ปิด'
              : ambientEnabled
              ? 'Theme Audio: On'
              : 'Theme Audio: Off'}
          </span>
        </button>
      )}
    </div>
  );
};
