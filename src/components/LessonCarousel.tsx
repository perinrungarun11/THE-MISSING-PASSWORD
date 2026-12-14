import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Cpu,
  KeyRound,
  Waves,
} from 'lucide-react';
import type { LessonSoundTheme, SafeActivity, UILang } from '../types';
import { getThemeLabel, resolveLessonTheme } from '../utils/soundEffects';

interface LessonCarouselProps {
  cases: SafeActivity[];
  selectedActivityId: string | null;
  uiLang: UILang;
  onSelectCase: (activity: SafeActivity, scrollToJoin?: boolean) => void;
}

const DEFAULT_LIGHTHOUSE_COVER = '/src/assets/images/hero_lighthouse_1794625531498.jpg';

function getThemePosterStyle(theme: LessonSoundTheme) {
  switch (theme) {
    case 'lighthouse':
      return {
        gradient: 'from-sky-950 via-slate-900 to-amber-950/70',
        accent: 'text-sky-300',
        Icon: Waves,
      };
    case 'cyber':
      return {
        gradient: 'from-cyan-950 via-slate-900 to-emerald-950/70',
        accent: 'text-cyan-300',
        Icon: Cpu,
      };
    case 'adventure':
      return {
        gradient: 'from-emerald-950 via-slate-900 to-amber-950/70',
        accent: 'text-emerald-300',
        Icon: Compass,
      };
    case 'mystery':
    default:
      return {
        gradient: 'from-indigo-950 via-slate-900 to-amber-950/65',
        accent: 'text-amber-300',
        Icon: BookOpen,
      };
  }
}

export const LessonCarousel: React.FC<LessonCarouselProps> = ({
  cases,
  selectedActivityId,
  uiLang,
  onSelectCase,
}) => {
  const th = uiLang === 'th';
  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Pointer drag state for smooth Netflix-style mouse drag gliding
  const dragStateRef = useRef<{
    isDown: boolean;
    startX: number;
    scrollLeft: number;
    moved: number;
  }>({ isDown: false, startX: 0, scrollLeft: 0, moved: 0 });

  const updateScrollBounds = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(maxScroll - el.scrollLeft > 8);
  }, []);

  useEffect(() => {
    updateScrollBounds();
    const el = trackRef.current;
    if (!el) return;

    const ro = new ResizeObserver(() => updateScrollBounds());
    ro.observe(el);
    return () => ro.disconnect();
  }, [cases.length, updateScrollBounds]);

  const scrollByStep = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(320, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Do not hijack button clicks
    if ((e.target as HTMLElement).closest('button')) return;
    const el = trackRef.current;
    if (!el) return;
    dragStateRef.current = {
      isDown: true,
      startX: e.clientX,
      scrollLeft: el.scrollLeft,
      moved: 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    const el = trackRef.current;
    if (!st.isDown || !el) return;
    const dx = e.clientX - st.startX;
    st.moved = Math.max(st.moved, Math.abs(dx));
    if (st.moved > 4) {
      el.scrollLeft = st.scrollLeft - dx;
    }
  };

  const handlePointerUp = () => {
    dragStateRef.current.isDown = false;
  };

  const handleCardClick = (activity: SafeActivity) => {
    if (dragStateRef.current.moved > 8) return;
    onSelectCase(activity, false);
  };

  return (
    <section
      id="recommended-lessons"
      aria-label={th ? 'เรื่องแนะนำ บทเรียนทั้งหมดในระบบ' : 'Recommended Lessons Carousel'}
      className="mt-14 border-t border-white/10 pt-10"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
            <span>{th ? 'เรื่องแนะนำ' : 'Featured Row'}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums text-slate-300">
              {th ? `ทั้งหมด ${cases.length} บทเรียนในระบบ` : `${cases.length} lessons available`}
            </span>
          </div>
          <h2 className="mt-1 font-display text-2xl font-bold text-slate-100">
            {th ? 'บทเรียนแนะนำ (เลื่อนดูได้ทุกเรื่อง)' : 'Recommended Case Files'}
          </h2>
          <p className="mt-1 text-sm text-slate-300">
            {th
              ? 'เลื่อนซ้าย-ขวาเพื่อสำรวจทุกบทเรียนในระบบ คลิกเลือกเพื่อดูฉาก 3 มิติและใช้รหัสเข้าเล่นทันที'
              : 'Swipe or scroll horizontally through every published case file to preview its 3D stage and load its mission code.'}
          </p>
        </div>

        {/* Carousel Quick Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollByStep(-1)}
            disabled={!canScrollLeft}
            aria-label={th ? 'เลื่อนไปทางซ้าย' : 'Scroll left'}
            className="glass-btn inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-200 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => scrollByStep(1)}
            disabled={!canScrollRight}
            aria-label={th ? 'เลื่อนไปทางขวา' : 'Scroll right'}
            className="glass-btn inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-200 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Netflix Horizontal Content Track */}
      <div className="group/carousel relative mt-6">
        {/* Left/Right soft edge paddles on larger screens */}
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollByStep(-1)}
            aria-label={th ? 'เลื่อนซ้าย' : 'Previous lessons'}
            className="hidden md:flex absolute left-2 top-1/2 -translate-y-1/2 z-20 h-12 w-10 items-center justify-center rounded-xl bg-slate-950/80 border border-white/20 text-white shadow-xl opacity-0 group-hover/carousel:opacity-100 transition-opacity duration-200 hover:border-amber-400/60 cursor-pointer"
          >
            <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          </button>
        )}

        {canScrollRight && (
          <button
            type="button"
            onClick={() => scrollByStep(1)}
            aria-label={th ? 'เลื่อนขวา' : 'Next lessons'}
            className="hidden md:flex absolute right-2 top-1/2 -translate-y-1/2 z-20 h-12 w-10 items-center justify-center rounded-xl bg-slate-950/80 border border-white/20 text-white shadow-xl opacity-0 group-hover/carousel:opacity-100 transition-opacity duration-200 hover:border-amber-400/60 cursor-pointer"
          >
            <ChevronRight className="h-6 w-6" aria-hidden="true" />
          </button>
        )}

        <div
          ref={trackRef}
          onScroll={updateScrollBounds}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              scrollByStep(1);
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              scrollByStep(-1);
            }
          }}
          className="flex gap-5 overflow-x-auto scroll-smooth snap-x snap-mandatory no-scrollbar py-2 px-1 cursor-grab active:cursor-grabbing focus:outline-none"
        >
          {cases.length === 0 ? (
            <div className="glass-card w-full rounded-2xl p-8 text-center text-sm text-slate-300">
              {th
                ? 'ยังไม่มีบทเรียนที่เผยแพร่ในระบบขณะนี้'
                : 'No published case files available yet.'}
            </div>
          ) : (
            cases.map((c, index) => {
              const caseTheme = resolveLessonTheme(c);
              const isSelected = c.activityId === selectedActivityId;
              const poster = getThemePosterStyle(caseTheme);
              const PosterIcon = poster.Icon;
              const coverSrc =
                c.coverImage ||
                (c.missionCode.toUpperCase() === 'LIGHT14' ? DEFAULT_LIGHTHOUSE_COVER : undefined);
              const hasValidImage = Boolean(coverSrc) && !failedImages[c.activityId];

              return (
                <article
                  key={c.activityId}
                  onClick={() => handleCardClick(c)}
                  className={`glass-card group relative flex w-[296px] sm:w-[330px] lg:w-[356px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl transition-transform duration-200 ease-out hover:-translate-y-1 hover:scale-[1.015] cursor-pointer ${
                    isSelected
                      ? 'border-amber-400/70 ring-1 ring-amber-400/40 shadow-[0_18px_40px_-14px_rgba(245,158,11,0.35)]'
                      : 'hover:border-white/25'
                  }`}
                >
                  <div>
                    {/* Netflix 16:9 Poster Image / Thematic Cover */}
                    <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-white/10">
                      {hasValidImage ? (
                        <img
                          src={coverSrc}
                          alt={c.title}
                          draggable={false}
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [c.activityId]: true }))
                          }
                          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
                        />
                      ) : (
                        <div
                          className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${poster.gradient}`}
                        >
                          <div className="flex flex-col items-center gap-2 opacity-90">
                            <PosterIcon className={`h-12 w-12 ${poster.accent}`} aria-hidden="true" />
                            <span className="font-mono text-xs tracking-widest text-slate-300 uppercase">
                              {c.caseNumber || c.unit}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Cinematic bottom scrim */}
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070b16] via-[#070b16]/35 to-transparent" />

                      {/* Top Index & Active Status Line (unboxed text, zero pill clutter) */}
                      <div className="absolute inset-x-3.5 top-3 flex items-center justify-between text-xs font-medium">
                        <span className="font-mono text-slate-200 drop-shadow">
                          #{String(index + 1).padStart(2, '0')} · {c.unit}
                        </span>
                        {isSelected && (
                          <span className="font-semibold text-amber-300 drop-shadow">
                            {th ? 'กำลังแสดง 3 มิติ' : 'Active 3D Preview'}
                          </span>
                        )}
                      </div>

                      {/* Bottom Metadata Strip */}
                      <div className="absolute inset-x-3.5 bottom-2.5 flex items-center justify-between text-xs text-slate-200">
                        <span>
                          {th ? 'ระดับ' : 'Level'} {c.level} ·{' '}
                          <span className="tabular-nums">
                            {c.timeLimit} {th ? 'นาที' : 'min'}
                          </span>
                        </span>
                        <span className="font-mono font-semibold text-amber-300">
                          {c.missionCode}
                        </span>
                      </div>
                    </div>

                    {/* Card Details */}
                    <div className="p-5">
                      <h3 className="font-display text-lg font-bold text-white line-clamp-1">
                        {c.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-300 line-clamp-2">
                        {c.briefingSummary}
                      </p>
                      <p className="mt-2.5 text-xs text-slate-400">
                        {getThemeLabel(caseTheme, th)} ·{' '}
                        <span className="tabular-nums">
                          {th
                            ? `รหัสปลดล็อก ${c.passwordLength} หลัก`
                            : `${c.passwordLength}-digit cipher`}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Card Footer Action */}
                  <div className="border-t border-white/10 px-5 py-3.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-slate-300">
                      <KeyRound className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                      <span>{c.missionCode}</span>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectCase(c, true);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isSelected
                          ? 'glass-btn-primary'
                          : 'text-amber-300 hover:text-amber-200 hover:bg-white/5'
                      }`}
                    >
                      <span>{th ? 'ใช้รหัสเริ่มเล่น' : 'Use Code'}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
};
