import React, { useState } from 'react';
import { CheckCircle2, ImagePlus, Loader2, RotateCcw, Upload } from 'lucide-react';
import type { UILang } from '../types';
import { COVER_PRESETS, isPresetCover, processCoverImageFile } from '../utils/imageUpload';

interface CoverImagePickerProps {
  value?: string;
  onChange: (url: string) => void;
  uiLang?: UILang;
}

export const CoverImagePicker: React.FC<CoverImagePickerProps> = ({
  value,
  onChange,
  uiLang = 'th',
}) => {
  const th = uiLang === 'th';
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentCover = value || COVER_PRESETS[0].url;
  const hasCustomCover = Boolean(value && !isPresetCover(value));

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const optimizedUrl = await processCoverImageFile(file, th);
      onChange(optimizedUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : th
          ? 'อัปโหลดรูปภาพไม่สำเร็จ'
          : 'Failed to upload image.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    void handleFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    void handleFile(file);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-slate-200">
            {th ? 'รูปหน้าปกบทเรียน (เลือกจากระบบหรืออัปโหลดเอง)' : 'Lesson Cover Image'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-300/80">
            {th
              ? 'รองรับไฟล์ JPG, PNG, WebP (ระบบปรับขนาดให้อัตโนมัติ สูงสุด 10 MB)'
              : 'Supports JPG, PNG, or WebP up to 10 MB (auto-optimized).'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="glass-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-amber-200 cursor-pointer whitespace-nowrap shrink-0">
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300" />
            ) : (
              <Upload className="h-3.5 w-3.5 text-amber-300" />
            )}
            <span>
              {busy
                ? th
                  ? 'กำลังประมวลผลรูป...'
                  : 'Optimizing...'
                : th
                ? 'อัปโหลดรูปหน้าปกเอง'
                : 'Upload Custom Cover'}
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleInputChange}
              className="sr-only"
            />
          </label>

          {hasCustomCover && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                onChange(COVER_PRESETS[0].url);
              }}
              className="glass-btn inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{th ? 'กลับไปใช้รูปแนะนำ' : 'Reset'}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 py-2 text-xs text-red-200"
        >
          {error}
        </div>
      )}

      {/* Custom Cover Active Preview Banner */}
      {hasCustomCover && (
        <div className="glass-well overflow-hidden rounded-xl border border-amber-400/75 ring-1 ring-amber-400/50">
          <div className="relative h-40 w-full bg-slate-950/60">
            <img
              src={currentCover}
              alt={th ? 'รูปหน้าปกที่ครูอัปโหลด' : 'Uploaded custom lesson cover'}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-transparent" />
            <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                <CheckCircle2 className="h-4 w-4 text-amber-300" />
                <span>{th ? 'กำลังใช้รูปหน้าปกที่อัปโหลดเอง' : 'Active Custom Cover'}</span>
              </span>
              <label className="glass-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-100 cursor-pointer">
                <ImagePlus className="h-3.5 w-3.5 text-amber-300" />
                <span>{th ? 'เปลี่ยนรูป' : 'Change Image'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleInputChange}
                  className="sr-only"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Preset Grid + Drag & Drop Upload Card */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {COVER_PRESETS.map((preset) => {
          const selected = currentCover === preset.url;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setError(null);
                onChange(preset.url);
              }}
              className={`overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                selected
                  ? 'border-amber-400/80 ring-1 ring-amber-400/70 bg-amber-500/10'
                  : 'glass-well hover:border-white/25'
              }`}
            >
              <img
                src={preset.url}
                alt={preset.labelEn}
                className="h-24 w-full object-cover"
              />
              <div className="flex items-center justify-between gap-2 bg-slate-950/65 backdrop-blur-md px-3 py-2 text-xs font-medium text-slate-100">
                <span className="truncate">{th ? preset.labelTh : preset.labelEn}</span>
                {selected && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-amber-300" />}
              </div>
            </button>
          );
        })}

        {/* Drag-and-drop / click upload card */}
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`flex min-h-[128px] flex-col items-center justify-center rounded-xl border border-dashed p-3 text-center transition-all cursor-pointer ${
            dragging
              ? 'border-amber-300 bg-amber-500/20'
              : hasCustomCover
              ? 'border-amber-400/60 bg-amber-500/10 hover:border-amber-300'
              : 'border-white/25 bg-slate-950/35 hover:border-amber-400/70 hover:bg-white/5'
          }`}
        >
          {busy ? (
            <Loader2 className="h-6 w-6 animate-spin text-amber-300" />
          ) : (
            <ImagePlus className="h-6 w-6 text-amber-300" />
          )}
          <span className="mt-2 text-xs font-semibold text-slate-100">
            {hasCustomCover
              ? th
                ? 'อัปโหลดรูปใหม่'
                : 'Replace Custom Cover'
              : th
              ? 'ลากวาง หรือคลิกอัปโหลดรูป'
              : 'Drop or Click to Upload'}
          </span>
          <span className="mt-0.5 text-[11px] text-slate-300/75">
            {th ? 'JPG, PNG, WebP' : 'JPG, PNG, WebP'}
          </span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleInputChange}
            className="sr-only"
          />
        </label>
      </div>
    </div>
  );
};
