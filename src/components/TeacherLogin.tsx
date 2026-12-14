import React, { useState } from 'react';
import { ArrowLeft, KeyRound, ShieldCheck } from 'lucide-react';
import { api } from '../api';
import type { TeacherUser, UILang } from '../types';

interface TeacherLoginProps {
  uiLang: UILang;
  onLoginSuccess: (token: string, user: TeacherUser) => void;
  onBackHome: () => void;
}

export const TeacherLogin: React.FC<TeacherLoginProps> = ({
  uiLang,
  onLoginSuccess,
  onBackHome,
}) => {
  const th = uiLang === 'th';
  const [email, setEmail] = useState('');
  const [passcode, setPasscode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.teacherLogin({ email, passcode });
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : th
          ? 'ไม่สามารถยืนยันตัวตนได้ กรุณาตรวจสอบอีเมลและรหัสผ่าน'
          : 'Authorization failed.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-md px-4 py-14 sm:px-6">
      <button
        type="button"
        onClick={onBackHome}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-amber-300 cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{th ? 'กลับหน้าหลักนักเรียน' : 'Back to Student Portal'}</span>
      </button>

      <section className="glass-panel mt-5 rounded-2xl p-6 sm:p-8">
        <div className="flex items-center gap-2.5 text-amber-400">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          <span className="font-mono text-xs font-semibold tracking-wider uppercase">
            {th ? 'สำหรับครูผู้สอน' : 'Teacher Authorization'}
          </span>
        </div>
        <h1 className="mt-2 font-display text-2xl font-bold text-slate-100">
          {th ? 'เข้าสู่ระบบพอร์ทัลครู' : 'Teacher Portal Sign In'}
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
          {th
            ? 'เข้าสู่ระบบเพื่อสร้างบทเรียน Reading Escape Room ด้วย AI อัปโหลดไฟล์ PDF และติดตามผลคะแนนนักเรียน'
            : 'Sign in with an authorized Google account email and department passcode to build units, view answer keys, and monitor student analytics.'}
        </p>

        <form onSubmit={handleSubmit} autoComplete="off" className="mt-6 space-y-4">
          <div>
            <label htmlFor="teacher-email" className="block text-xs font-semibold text-slate-200">
              {th ? 'อีเมลครูผู้สอน' : 'Authorized Google Email'}
            </label>
            <input
              id="teacher-email"
              type="email"
              required
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={th ? 'กรอกอีเมลครูผู้สอน' : 'Enter authorized email'}
              className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-400"
            />
          </div>

          <div>
            <label
              htmlFor="teacher-passcode"
              className="block text-xs font-semibold text-slate-200"
            >
              {th ? 'รหัสผ่านเข้าพอร์ทัล' : 'Department Passcode'}
            </label>
            <input
              id="teacher-passcode"
              type="password"
              required
              autoComplete="new-password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder={th ? 'กรอกรหัสผ่าน' : 'Enter passcode'}
              className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 font-mono text-sm text-slate-100 placeholder:text-slate-400"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-400/45 bg-red-500/12 px-3.5 py-2.5 text-xs text-red-200"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="glass-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold disabled:opacity-50 cursor-pointer"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>
              {loading
                ? th
                  ? 'กำลังตรวจสอบ...'
                  : 'Verifying...'
                : th
                ? 'เข้าสู่ระบบครูผู้สอน'
                : 'Access Teacher Dashboard'}
            </span>
          </button>
        </form>
      </section>
    </main>
  );
};
