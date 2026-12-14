import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  KeyRound,
  Lock,
  RotateCcw,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { api } from '../api';
import type { StudentSessionPayload, UILang } from '../types';
import {
  playTryAgainSound,
  playVaultUnlockSound,
  resolveLessonTheme,
} from '../utils/soundEffects';

interface FinalVaultProps {
  sessionData: StudentSessionPayload;
  uiLang: UILang;
  onSessionUpdate: (updated: StudentSessionPayload) => void;
  onBackToMissions: () => void;
  onStartNewCase: () => void;
}

export const FinalVault: React.FC<FinalVaultProps> = ({
  sessionData,
  uiLang,
  onSessionUpdate,
  onBackToMissions,
  onStartNewCase,
}) => {
  const th = uiLang === 'th';
  const { activity, missions, missionProgress, session } = sessionData;
  const lessonTheme = resolveLessonTheme(activity);
  const [digits, setDigits] = useState<string[]>(
    Array.from({ length: activity.passwordLength || 5 }, () => '')
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [imgError, setImgError] = useState(false);

  const allPassed = missions.every((m) => missionProgress[m.missionId]?.passed);

  const elapsedFormatted = useMemo(() => {
    const startMs = new Date(session.startedAt).getTime();
    const endMs = session.completedAt ? new Date(session.completedAt).getTime() : Date.now();
    const totalSec = Math.max(1, Math.floor((endMs - startMs) / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }, [session.completedAt, session.startedAt]);

  const handleDigitChange = (idx: number, val: string) => {
    const clean = val.slice(-1).toUpperCase();
    const copy = [...digits];
    copy[idx] = clean;
    setDigits(copy);
    if (clean && idx < digits.length - 1) {
      const next = document.getElementById(`vault-digit-${idx + 1}`);
      next?.focus();
    }
  };

  const handleAutofillCollected = () => {
    const collected = missions.map((m) => missionProgress[m.missionId]?.secretCode || '');
    setDigits(collected);
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const attempt = digits.join('').trim();
    if (attempt.length < activity.passwordLength) {
      playTryAgainSound(lessonTheme);
      setErrorMsg(
        th
          ? `กรุณากรอกรหัสลับให้ครบทั้ง ${activity.passwordLength} ตัว`
          : `Please enter all ${activity.passwordLength} characters of the password.`
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setShake(false);

    try {
      const res = await api.unlockFinal({
        sessionId: session.sessionId,
        passwordAttempt: attempt,
      });
      onSessionUpdate(res.payload);
      if (res.granted) {
        playVaultUnlockSound(lessonTheme);
      } else {
        playTryAgainSound(lessonTheme);
        setErrorMsg(
          th
            ? 'รหัสยังไม่ถูกต้อง ลองตรวจสอบลำดับรหัสจากแต่ละด่านอีกครั้งนะ'
            : res.message
        );
        setShake(true);
        setTimeout(() => setShake(false), 450);
      }
    } catch (err) {
      playTryAgainSound(lessonTheme);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : th
          ? 'รหัสยังไม่ถูกต้อง'
          : 'Access Denied.'
      );
      setShake(true);
      setTimeout(() => setShake(false), 450);
    } finally {
      setSubmitting(false);
    }
  };

  // =====================================
  // P10: MISSION COMPLETED REPORT
  // =====================================
  if (session.finalUnlocked) {
    const scorePct =
      sessionData.maxTotalScore > 0
        ? Math.round((sessionData.totalScore / sessionData.maxTotalScore) * 100)
        : 0;

    return (
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
          <div className="glass-panel relative flex min-h-[280px] flex-col justify-end overflow-hidden rounded-2xl border-emerald-400/45 lg:col-span-5">
            {!imgError ? (
              <img
                src="/src/assets/images/vault_trophy_1794625532259.jpg"
                alt="Unlocked cipher vault door with warm golden light"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-emerald-950/40 to-slate-900">
                <Unlock className="h-14 w-14 text-emerald-400" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#070b16] via-[#070b16]/45 to-transparent" />
            <div className="relative z-10 p-6">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>{th ? 'ปลดล็อกรหัสสำเร็จ!' : 'ACCESS GRANTED'}</span>
              </div>
              <h1 className="mt-1 font-display text-2xl font-bold text-white">
                {th ? `ปิดคดีสำเร็จ: ${activity.title}` : `Case Closed: ${activity.title}`}
              </h1>
              <p className="mt-1 text-xs text-slate-200">
                {session.teamName} · {session.studentName}
              </p>
            </div>
          </div>

          <div className="glass-panel flex flex-col justify-between rounded-2xl p-6 sm:p-8 lg:col-span-7">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                {th ? 'ภารกิจเสร็จสมบูรณ์!' : 'Mission Completed!'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-200">
                {th
                  ? `ยินดีด้วย! คุณและทีมปลดล็อกรหัสลับและผ่านการฝึกอ่านภาษาอังกฤษของ ${activity.unit} ครบทุกด่านแล้ว`
                  : `Congratulations, Detective. Your team unlocked the final cipher and completed all reading investigations for ${activity.unit}.`}
              </p>

              <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="glass-well rounded-xl p-4">
                  <p className="text-xs text-slate-300">
                    {th ? 'คะแนนรวม' : 'Mastery Score'}
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold text-emerald-300 tabular-nums">
                    {sessionData.totalScore}/{sessionData.maxTotalScore}
                  </p>
                  <p className="text-[11px] text-slate-300 tabular-nums">
                    {scorePct}% · {th ? 'ครั้งแรก' : '1st'}: {sessionData.firstAttemptTotalScore}
                  </p>
                </div>
                <div className="glass-well rounded-xl p-4">
                  <p className="text-xs text-slate-300">
                    {th ? 'โบนัส & ลองใหม่' : 'Bonus & Retries'}
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold text-amber-300 tabular-nums">
                    +{sessionData.bonusTotalScore}
                  </p>
                  <p className="text-[11px] text-slate-300 tabular-nums">
                    {sessionData.totalRetriesUsed} {th ? 'รอบฝึกเพิ่ม' : 'retries'}
                  </p>
                </div>
                <div className="glass-well rounded-xl p-4">
                  <p className="text-xs text-slate-300">
                    {th ? 'เวลาที่ใช้' : 'Time on Task'}
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
                    {elapsedFormatted}
                  </p>
                  <p className="text-[11px] text-slate-300">{th ? 'นาที:วินาที' : 'mm:ss'}</p>
                </div>
                <div className="glass-well rounded-xl p-4">
                  <p className="text-xs text-slate-300">
                    {th ? 'คำใบ้ / AI' : 'Hints / AI Tutor'}
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
                    {sessionData.totalHintsUsed} / {session.aiRequestsUsed}
                  </p>
                  <p className="text-[11px] text-slate-300">
                    {th ? 'ครั้ง' : 'clues / queries'}
                  </p>
                </div>
              </div>

              <div className="mt-6">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  {th ? 'สรุปคะแนนรายด่าน' : 'Mission Breakdown'}
                </h3>
                <ul className="mt-2.5 divide-y divide-white/10 border-y border-white/10">
                  {missions.map((m) => {
                    const prog = missionProgress[m.missionId];
                    return (
                      <li
                        key={m.missionId}
                        className="flex items-center justify-between py-2.5 text-sm"
                      >
                        <span className="text-slate-100">
                          0{m.order}. {m.missionTitle}
                        </span>
                        <span className="font-mono text-xs text-emerald-300 tabular-nums">
                          {prog?.masteryScore ?? 0}/{m.totalPoints} {th ? 'คะแนน' : 'pts'}
                          {prog?.bonusScore ? ` (+${prog.bonusScore})` : ''} · {th ? 'รหัส' : 'Code'} [
                          {prog?.secretCode}]
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onBackToMissions}
                className="glass-btn inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-slate-100 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{th ? 'ทบทวนด่านภารกิจ' : 'Review Case Files'}</span>
              </button>
              <button
                type="button"
                onClick={onStartNewCase}
                className="glass-btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{th ? 'เล่นบทเรียนอื่น' : 'Start Another Unit'}</span>
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // =====================================
  // P09: FINAL UNLOCK VAULT
  // =====================================
  const unmasteredMissions = missions.filter((m) => !missionProgress[m.missionId]?.passed);

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <button
        type="button"
        onClick={onBackToMissions}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-amber-300 cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{th ? 'กลับไปหน้าด่านภารกิจ' : 'Back to Investigation Room'}</span>
      </button>

      <section
        className={`glass-panel mt-5 rounded-2xl p-6 sm:p-10 ${
          shake ? 'animate-shake' : ''
        }`}
      >
        <div className="flex flex-col items-center text-center">
          <div className="glass-well flex h-14 w-14 items-center justify-center rounded-2xl border-amber-400/40 text-amber-300">
            <Lock className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="mt-4 font-mono text-xs font-semibold tracking-wider text-amber-300">
            {activity.caseNumber} · {th ? 'ตู้เซฟสุดท้าย' : 'FINAL VAULT'}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
            {th ? 'กรอกรหัสลับที่รวบรวมได้' : 'Enter the Missing Password'}
          </h1>
          <p className="mt-2 max-w-md text-sm text-slate-200">
            {th
              ? `นำรหัสลับ ${activity.passwordLength} ตัวจากด่านที่ 1 ถึง ${missions.length} มาเรียงตามลำดับเพื่อเปิดตู้เซฟ`
              : `Enter the ${activity.passwordLength}-character cipher collected across Missions 1 to ${missions.length} in exact order.`}
          </p>

          {/* Collected Codes Reference */}
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            {missions.map((m) => {
              const prog = missionProgress[m.missionId];
              const code = prog?.secretCode;
              const isNotMastered = prog?.masteryStatus === 'NOT_MASTERED';
              return (
                <div
                  key={m.missionId}
                  className={`flex h-12 w-14 flex-col items-center justify-center rounded-lg border font-mono ${
                    code
                      ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                      : isNotMastered
                      ? 'border-amber-400/50 bg-amber-500/10 text-amber-300'
                      : 'glass-well text-slate-400'
                  }`}
                >
                  <span className="text-base font-bold">{code || '?'}</span>
                  <span className="text-[10px]">M{m.order}</span>
                </div>
              );
            })}
          </div>

          {!allPassed && (
            <div className="mt-6 flex flex-col items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-center text-xs text-amber-100">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <span>
                  {th
                    ? `ต้องผ่านครบทั้ง ${missions.length} ด่านก่อนจึงจะเห็นรหัสครบ (เหลือด่าน: ${unmasteredMissions
                        .map((m) => `ด่าน ${m.order}`)
                        .join(', ')})`
                    : `Master all ${missions.length} missions to unlock every Secret Code digit. Remaining: ${unmasteredMissions
                        .map((m) => `M${m.order}`)
                        .join(', ')}.`}
                </span>
              </div>
              <button
                type="button"
                onClick={onBackToMissions}
                className="font-semibold text-amber-300 underline hover:text-amber-200 cursor-pointer"
              >
                {th ? 'กลับไปเก็บด่านที่เหลือ' : 'Return to Unmastered Missions'}
              </button>
            </div>
          )}

          <form onSubmit={handleUnlock} className="mt-7 w-full max-w-sm space-y-5">
            <div className="flex justify-center gap-2.5">
              {digits.map((d, idx) => (
                <input
                  key={idx}
                  id={`vault-digit-${idx}`}
                  type="text"
                  maxLength={1}
                  value={d}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  aria-label={`Password character ${idx + 1}`}
                  className="glass-input h-14 w-12 rounded-xl text-center font-mono text-2xl font-bold text-amber-300"
                />
              ))}
            </div>

            {allPassed && (
              <button
                type="button"
                onClick={handleAutofillCollected}
                className="text-xs font-medium text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                {th ? 'เติมรหัสจากด่านที่เก็บได้อัตโนมัติ' : 'Fill from my collected mission codes'}
              </button>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-red-400/50 bg-red-500/15 px-4 py-3 text-xs font-semibold text-red-100"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              data-sfx="none"
              disabled={submitting}
              className="glass-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>
                {submitting
                  ? th
                    ? 'กำลังตรวจสอบรหัส...'
                    : 'Verifying Cipher...'
                  : th
                  ? 'ปลดล็อกตู้เซฟ!'
                  : 'Unlock Final Vault'}
              </span>
            </button>
          </form>
        </div>
      </section>
    </main>
  );
};
