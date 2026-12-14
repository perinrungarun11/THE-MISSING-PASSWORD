import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  Globe,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { ApiError, api } from '../api';
import type {
  AnalyticsOverview,
  FullActivityRecord,
  PlatformSettings,
  TeacherUser,
  UILang,
} from '../types';
import type { TeacherTab } from './TopBar';
import { ActivityBuilder } from './ActivityBuilder';
import { CreateLessonWizard } from './CreateLessonWizard';
import { SoundControls } from './SoundControls';

interface TeacherPortalProps {
  token: string;
  user: TeacherUser;
  uiLang: UILang;
  onChangeUiLang: (lang: UILang) => void;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  activeTab: TeacherTab;
  onChangeTab: (tab: TeacherTab) => void;
  onCasesUpdated: () => void;
  onAuthExpired?: () => void;
}

export const TeacherPortal: React.FC<TeacherPortalProps> = ({
  token,
  user,
  uiLang,
  onChangeUiLang,
  sfxEnabled,
  onToggleSfx,
  activeTab,
  onChangeTab,
  onCasesUpdated,
  onAuthExpired,
}) => {
  const th = uiLang === 'th';

  const [activities, setActivities] = useState<FullActivityRecord[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [selectedActivityFilter, setSelectedActivityFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingRecord, setEditingRecord] = useState<FullActivityRecord | null>(null);
  const [useAdvancedBuilder, setUseAdvancedBuilder] = useState(false);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [publishedBannerCode, setPublishedBannerCode] = useState<{
    title: string;
    code: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Settings form state
  const [emailsInput, setEmailsInput] = useState('');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [aiQuotaInput, setAiQuotaInput] = useState(15);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [confirmDeletePlayerId, setConfirmDeletePlayerId] = useState<string | null>(null);
  const [clearingHistory, setClearingHistory] = useState(false);

  const loadAll = async (filterId = selectedActivityFilter) => {
    setLoading(true);
    try {
      const [actRes, anaRes, setRes] = await Promise.all([
        api.getTeacherActivities(token),
        api.getTeacherAnalytics(token, filterId),
        api.getTeacherSettings(token),
      ]);
      setActivities(actRes.activities);
      setAnalytics(anaRes);
      setSettings(setRes.settings);
      setEmailsInput(setRes.settings.authorizedTeacherEmails.join('\n'));
      setPasscodeInput(setRes.settings.teacherAccessPasscode);
      setAiQuotaInput(setRes.settings.defaultAiQuotaPerSession);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onAuthExpired?.();
        return;
      }
      setStatusMsg(err instanceof Error ? err.message : 'Failed to load teacher data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll(selectedActivityFilter);
  }, [selectedActivityFilter]);

  const filteredParticipants = useMemo(() => {
    if (!analytics) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return analytics.participantReports;
    return analytics.participantReports.filter(
      (r) =>
        r.studentName.toLowerCase().includes(q) ||
        r.teamName.toLowerCase().includes(q) ||
        r.studentCode.toLowerCase().includes(q) ||
        r.activityTitle.toLowerCase().includes(q) ||
        r.masterySummary.toLowerCase().includes(q)
    );
  }, [analytics, searchQuery]);

  const handleCopyCode = (code: string) => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    }
  };

  const handleSaveActivity = async (record: FullActivityRecord) => {
    try {
      await api.saveTeacherActivity(token, record);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onAuthExpired?.();
      }
      throw err;
    }
    setEditingRecord(null);
    setUseAdvancedBuilder(false);
    onCasesUpdated();
    await loadAll(selectedActivityFilter);
    onChangeTab('activities');
    if (record.activity.status === 'Published') {
      setPublishedBannerCode({
        title: record.activity.title,
        code: record.activity.missionCode,
      });
    } else {
      setPublishedBannerCode(null);
    }
    setStatusMsg(
      th
        ? `บันทึกบทเรียน "${record.activity.title}" เรียบร้อยแล้ว (${record.activity.status})`
        : `Saved "${record.activity.title}" (${record.activity.status}).`
    );
  };

  const handleDeleteActivity = async (actId: string, title: string) => {
    await api.deleteTeacherActivity(token, actId);
    onCasesUpdated();
    await loadAll(selectedActivityFilter);
    setStatusMsg(th ? `ลบบทเรียน "${title}" แล้ว` : `Removed "${title}".`);
  };

  const handleToggleStatus = async (rec: FullActivityRecord) => {
    const nextStatus = rec.activity.status === 'Published' ? 'Closed' : 'Published';
    await api.saveTeacherActivity(token, {
      ...rec,
      activity: { ...rec.activity, status: nextStatus },
    });
    onCasesUpdated();
    await loadAll(selectedActivityFilter);
  };

  const handleExport = async () => {
    try {
      await api.exportResultsCsv(token, selectedActivityFilter);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleClearStudentHistory = async () => {
    setClearingHistory(true);
    try {
      const res = await api.clearStudentHistory(token, selectedActivityFilter);
      setConfirmClearHistory(false);
      await loadAll(selectedActivityFilter);
      setStatusMsg(
        th
          ? `ลบประวัติการเข้าใช้งานของนักเรียนเรียบร้อยแล้ว (${res.removedCount} รายการ)`
          : `Cleared ${res.removedCount} student session record(s).`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to clear student history.');
    } finally {
      setClearingHistory(false);
    }
  };

  const handleDeleteSingleStudent = async (playerId: string, studentName: string) => {
    setClearingHistory(true);
    try {
      await api.deleteStudentSession(token, playerId);
      setConfirmDeletePlayerId(null);
      await loadAll(selectedActivityFilter);
      setStatusMsg(
        th
          ? `ลบประวัติการเข้าใช้งานของ "${studentName}" เรียบร้อยแล้ว`
          : `Removed session history for "${studentName}".`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to delete student record.');
    } finally {
      setClearingHistory(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const emails = emailsInput
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.updateTeacherSettings(token, {
        authorizedTeacherEmails: emails,
        teacherAccessPasscode: passcodeInput,
        defaultAiQuotaPerSession: aiQuotaInput,
      });
      setSettings(res.settings);
      setStatusMsg(th ? 'บันทึกการตั้งค่าเรียบร้อยแล้ว' : 'Platform settings saved.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  const renderLangSwitch = () => (
    <div className="inline-flex flex-wrap items-center gap-2">
      <SoundControls
        uiLang={uiLang}
        sfxEnabled={sfxEnabled}
        onToggleSfx={onToggleSfx}
        showAmbient={false}
      />
      <div className="glass-card inline-flex items-center gap-1 rounded-lg p-1">
        <Globe className="ml-1.5 h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
        <button
          type="button"
          onClick={() => onChangeUiLang('th')}
          className={`rounded-md px-2 py-1 text-xs font-semibold cursor-pointer ${
            th ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
          }`}
        >
          ไทย
        </button>
        <button
          type="button"
          onClick={() => onChangeUiLang('en')}
          className={`rounded-md px-2 py-1 text-xs font-semibold cursor-pointer ${
            !th ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
          }`}
        >
          EN
        </button>
      </div>
    </div>
  );

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {publishedBannerCode && (
        <div className="glass-panel mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border-emerald-400/50 bg-emerald-500/10 px-5 py-4">
          <div>
            <p className="text-xs font-semibold text-emerald-300">
              {th
                ? `เผยแพร่บทเรียน "${publishedBannerCode.title}" สำเร็จ! แชร์รหัสนี้ให้นักเรียนเข้าเล่นได้เลย:`
                : `"${publishedBannerCode.title}" is now Published! Share this Mission Code with students:`}
            </p>
            <p className="mt-1 font-mono text-xl font-bold tracking-wider text-white">
              {publishedBannerCode.code}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopyCode(publishedBannerCode.code)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-300 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>
                {copiedCode === publishedBannerCode.code
                  ? th
                    ? 'คัดลอกแล้ว!'
                    : 'Copied!'
                  : th
                  ? 'คัดลอกรหัส'
                  : 'Copy Code'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPublishedBannerCode(null)}
              className="text-xs text-slate-300 hover:text-white px-2 py-1 cursor-pointer"
            >
              {th ? 'ปิด' : 'Close'}
            </button>
          </div>
        </div>
      )}

      {statusMsg && (
        <div className="glass-card mb-6 flex items-center justify-between rounded-xl border-amber-400/45 px-4 py-3 text-xs text-amber-200">
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="font-semibold text-amber-400 hover:underline cursor-pointer"
          >
            {th ? 'ปิด' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* TAB 1: DASHBOARD & LEARNING ANALYTICS */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          <div className="flex flex-col gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium text-amber-400">
                {th ? 'ผู้สอน' : 'Signed in as'}: {user.name} · {user.email}
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-slate-100 sm:text-3xl">
                {th ? 'แดชบอร์ดสรุปผลการเรียน' : 'Teacher Analytics Dashboard'}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {renderLangSwitch()}

              <select
                aria-label={th ? 'เลือกดูตามบทเรียน' : 'Filter analytics by activity'}
                value={selectedActivityFilter}
                onChange={(e) => setSelectedActivityFilter(e.target.value)}
                className="glass-input rounded-lg px-3.5 py-2 text-xs font-medium text-slate-200"
              >
                <option value="ALL">
                  {th ? `ทุกบทเรียน (${activities.length})` : `All Activities (${activities.length})`}
                </option>
                {activities.map((a) => (
                  <option key={a.activity.activityId} value={a.activity.activityId}>
                    {a.activity.unit}: {a.activity.title}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleExport}
                className="glass-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{th ? 'ส่งออก Excel (CSV)' : 'Export CSV (Excel)'}</span>
              </button>

              {analytics && analytics.totalParticipants > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmClearHistory(true)}
                  className="glass-btn inline-flex items-center gap-1.5 rounded-lg border-red-400/40 px-3.5 py-2 text-xs font-semibold text-red-300 hover:border-red-400 hover:text-red-200 whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{th ? 'ลบประวัตินักเรียน' : 'Clear History'}</span>
                </button>
              )}
            </div>
          </div>

          {confirmClearHistory && (
            <div className="glass-panel flex flex-col gap-3 rounded-xl border-red-400/45 bg-red-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold text-red-200">
                  {th
                    ? selectedActivityFilter === 'ALL'
                      ? 'ยืนยันการลบประวัติการเข้าใช้งานและคะแนนของนักเรียนทั้งหมด?'
                      : 'ยืนยันการลบประวัตินักเรียนทั้งหมดในบทเรียนที่เลือก?'
                    : selectedActivityFilter === 'ALL'
                    ? 'Confirm clearing all student session history and scores?'
                    : 'Confirm clearing all student sessions for the selected unit?'}
                </p>
                <p className="mt-0.5 text-xs text-slate-300">
                  {th
                    ? 'การกระทำนี้จะลบข้อมูลการเข้าเล่น คะแนน คำใบ้ และประวัติ AI โดยไม่ลบบทเรียนหรือคำถามของคุณครู'
                    : 'This removes student attempts, scores, hint logs, and AI logs while keeping all teacher lessons intact.'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={clearingHistory}
                  onClick={() => setConfirmClearHistory(false)}
                  className="glass-btn rounded-lg px-3.5 py-1.5 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  {th ? 'ยกเลิก' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={clearingHistory}
                  onClick={handleClearStudentHistory}
                  className="rounded-lg bg-red-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-400 disabled:opacity-50 cursor-pointer"
                >
                  {clearingHistory
                    ? th
                      ? 'กำลังลบ...'
                      : 'Clearing...'
                    : th
                    ? 'ยืนยันลบประวัติทั้งหมด'
                    : 'Confirm Clear'}
                </button>
              </div>
            </div>
          )}

          {loading || !analytics ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="glass-card h-28 animate-pulse rounded-xl"
                />
              ))}
            </div>
          ) : (
            <>
              {/* KPI Strip */}
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="glass-card rounded-xl p-5">
                  <p className="text-xs text-slate-400">
                    {th ? 'บทเรียนที่เปิดใช้งาน' : 'Active Units'}
                  </p>
                  <p className="mt-2 font-mono text-2xl font-bold text-slate-100 tabular-nums">
                    {analytics.publishedActivities}/{analytics.totalActivities}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {th ? 'เผยแพร่ให้นักเรียนแล้ว' : 'Published reading units'}
                  </p>
                </div>

                <div className="glass-card rounded-xl p-5">
                  <p className="text-xs text-slate-400">
                    {th ? 'ผู้เข้าเรียน & ปลดล็อกตู้เซฟ' : 'Participants & Vault Unlocked'}
                  </p>
                  <p className="mt-2 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                    {analytics.completedCount}/{analytics.totalParticipants}
                  </p>
                  <p className="mt-1 text-xs text-slate-400 tabular-nums">
                    {analytics.completionRate}% {th ? 'ผ่านครบทุกด่าน' : 'full mastery rate'}
                  </p>
                </div>

                <div className="glass-card rounded-xl p-5">
                  <p className="text-xs text-slate-400">
                    {th ? 'พัฒนาการคะแนน (ครั้งแรก → ล่าสุด)' : '1st Attempt → Mastery Avg'}
                  </p>
                  <p className="mt-2 font-mono text-2xl font-bold text-amber-400 tabular-nums">
                    {analytics.avgFirstAttemptPercent}% → {analytics.avgScorePercent}%
                  </p>
                  <p className="mt-1 text-xs text-slate-400 tabular-nums">
                    {th ? `เวลาเฉลี่ย ${analytics.avgTimeMinutes} นาที` : `Avg time: ${analytics.avgTimeMinutes} min`}
                  </p>
                </div>

                <div className="glass-card rounded-xl p-5">
                  <p className="text-xs text-slate-400">
                    {th ? 'แก้ตัว / ขอคำใบ้ / ถาม AI' : 'Retries / Hints / AI'}
                  </p>
                  <p className="mt-2 font-mono text-2xl font-bold text-slate-100 tabular-nums">
                    {analytics.totalRetriesUsed} / {analytics.totalHintsUsed} / {analytics.totalAiUsed}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {th ? 'จำนวนครั้งที่ใช้ตัวช่วย' : 'Smart retries / hints / AI'}
                  </p>
                </div>
              </section>

              {/* Charts Row */}
              <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="glass-panel rounded-2xl p-6 lg:col-span-7">
                  <h2 className="font-display text-lg font-semibold text-slate-100">
                    {th ? 'ความแม่นยำและอัตราการผ่านรายด่าน' : 'Mission Accuracy & Mastery Rate'}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-300">
                    {th
                      ? 'เปรียบเทียบคะแนนครั้งแรกกับคะแนนพัฒนาการหลังการฝึกแก้ตัว'
                      : 'Comparison of first-attempt baseline versus final mastery score across stages.'}
                  </p>
                  <div className="mt-5 space-y-4">
                    {analytics.missionAccuracy.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        {th ? 'ยังไม่มีข้อมูลการทำแบบฝึกหัด' : 'No mission data yet.'}
                      </p>
                    ) : (
                      analytics.missionAccuracy.map((m) => (
                        <div key={m.missionId} className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-slate-200">
                              M{m.order}. {m.missionTitle}{' '}
                              <span className="text-slate-400">({m.activityTitle})</span>
                            </span>
                            <span className="font-mono text-amber-300 tabular-nums">
                              {th
                                ? `ครั้งแรก ${m.avgFirstAttemptPercent}% · ล่าสุด ${m.avgScorePercent}% · ผ่าน ${m.passRate}%`
                                : `1st: ${m.avgFirstAttemptPercent}% · Mastery: ${m.avgScorePercent}% · ${m.passRate}% passed`}
                            </span>
                          </div>
                          <div className="glass-well h-2.5 w-full overflow-hidden rounded-full">
                            <div
                              className="h-full rounded-full bg-amber-400 transition-all"
                              style={{ width: `${Math.min(100, m.avgScorePercent)}%` }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="glass-panel rounded-2xl p-6 lg:col-span-5">
                  <h2 className="font-display text-lg font-semibold text-slate-100">
                    {th ? 'คำถามที่นักเรียนตอบผิดบ่อย' : 'Most Missed Questions'}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-300">
                    {th
                      ? 'ใช้ช่วยทบทวนจุดที่นักเรียนส่วนใหญ่ยังสับสนในห้องเรียน'
                      : 'Questions with the highest incorrect attempt rate.'}
                  </p>
                  <div className="mt-4 divide-y divide-white/10">
                    {analytics.hardestQuestions.length === 0 ? (
                      <p className="py-6 text-xs text-slate-500">
                        {th ? 'ยังไม่มีรายการตอบผิด' : 'No incorrect attempts recorded yet.'}
                      </p>
                    ) : (
                      analytics.hardestQuestions.map((hq) => (
                        <div key={hq.questionId} className="py-3">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-amber-400">{hq.missionTitle}</span>
                            <span className="font-mono text-red-300 tabular-nums">
                              {hq.wrongRate}% {th ? 'ผิด' : 'wrong'} ({hq.totalAttempts}{' '}
                              {th ? 'ครั้ง' : 'tries'})
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs text-slate-300">
                            {hq.questionText}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </section>

              {/* Student & Team Results Table */}
              <section className="glass-panel rounded-2xl p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-100">
                      {th ? 'คะแนนนักเรียนและทีมรายบุคคล' : 'Student & Team Results'}
                    </h2>
                    <p className="text-xs text-slate-300">
                      {th
                        ? 'แสดงคะแนนทำครั้งแรก คะแนนพัฒนาการล่าสุด คะแนนโบนัส และสถานะปลดล็อก'
                        : 'Tracks 1st attempt baseline, best mastery score, bonus points, smart retries, and vault status.'}
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search
                      className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={th ? 'ค้นหาชื่อนักเรียน ทีม รหัส...' : 'Search student, team, or mastery...'}
                      className="glass-input w-full rounded-lg py-2 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500"
                    />
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[900px] text-left text-xs">
                    <thead className="border-b border-white/10 text-slate-400">
                      <tr>
                        <th className="py-2.5 pr-4 font-semibold">
                          {th ? 'ชื่อนักเรียน / รหัส' : 'Student / ID'}
                        </th>
                        <th className="py-2.5 pr-4 font-semibold">{th ? 'ทีม' : 'Team'}</th>
                        <th className="py-2.5 pr-4 font-semibold">{th ? 'บทเรียน' : 'Unit'}</th>
                        <th className="py-2.5 pr-4 text-right font-semibold">
                          {th ? 'ครั้งแรก → ล่าสุด' : '1st → Mastery (+Bonus)'}
                        </th>
                        <th className="py-2.5 pr-4 text-right font-semibold">
                          {th ? 'ผ่านแล้ว' : 'Mastered'}
                        </th>
                        <th className="py-2.5 pr-4 text-right font-semibold">
                          {th ? 'แก้ตัว / ใบ้ / AI' : 'Retries / Hints / AI'}
                        </th>
                        <th className="py-2.5 pr-4 text-right font-semibold">
                          {th ? 'เวลา' : 'Time'}
                        </th>
                        <th className="py-2.5 pr-4 font-semibold">{th ? 'สถานะ' : 'Status'}</th>
                        <th className="py-2.5 text-right font-semibold">{th ? 'จัดการ' : 'Action'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {filteredParticipants.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-slate-500">
                            {th ? 'ยังไม่มีข้อมูลผู้เข้าเรียนในระบบ' : 'No student sessions found.'}
                          </td>
                        </tr>
                      ) : (
                        filteredParticipants.map((r) => (
                          <tr key={r.playerId} className="hover:bg-white/5">
                            <td className="py-2.5 pr-4 font-medium text-slate-100">
                              {r.studentName}{' '}
                              <span className="font-mono text-slate-400">({r.studentCode})</span>
                            </td>
                            <td className="py-2.5 pr-4 text-slate-300">{r.teamName}</td>
                            <td className="py-2.5 pr-4 text-slate-300">{r.activityTitle}</td>
                            <td className="py-2.5 pr-4 text-right font-mono text-amber-300 tabular-nums">
                              {r.firstAttemptScore} → {r.totalScore}/{r.maxScore} ({r.scorePercent}%)
                              {r.bonusScore > 0 ? ` +${r.bonusScore}B` : ''}
                            </td>
                            <td className="py-2.5 pr-4 text-right font-mono text-slate-200 tabular-nums">
                              {r.missionsMastered}/{r.totalMissions}
                            </td>
                            <td className="py-2.5 pr-4 text-right font-mono text-slate-300 tabular-nums">
                              {r.retryCount} / {r.hintsUsed} / {r.aiUsed}
                            </td>
                            <td className="py-2.5 pr-4 text-right font-mono text-slate-300 tabular-nums">
                              {r.timeMinutes}m
                            </td>
                            <td className="py-2.5 pr-4">
                              {r.finalUnlocked ? (
                                <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{r.masterySummary}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 font-medium text-amber-300">
                                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{r.masterySummary}</span>
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 text-right">
                              {confirmDeletePlayerId === r.playerId ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={clearingHistory}
                                    onClick={() => handleDeleteSingleStudent(r.playerId, r.studentName)}
                                    className="rounded bg-red-500 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-400 cursor-pointer"
                                  >
                                    {th ? 'ยืนยัน' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={clearingHistory}
                                    onClick={() => setConfirmDeletePlayerId(null)}
                                    className="rounded px-2 py-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
                                  >
                                    {th ? 'ยกเลิก' : 'Cancel'}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePlayerId(r.playerId)}
                                  aria-label={`Delete history for ${r.studentName}`}
                                  className="inline-flex items-center gap-1 text-red-400 hover:text-red-300 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{th ? 'ลบ' : 'Delete'}</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 2: ACTIVITY MANAGEMENT */}
      {activeTab === 'activities' && (
        <div className="space-y-6">
          <div className="flex flex-col gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-100">
                {th ? 'จัดการบทเรียนและรหัสเข้าร่วม' : 'Activity & Unit Management'}
              </h1>
              <p className="mt-1 text-xs text-slate-300">
                {th
                  ? 'สร้างบทเรียนใหม่แบบทีละขั้น หรือคัดลอกรหัสเข้าร่วมให้นักเรียนเล่นได้ทันที'
                  : 'Manage reading escape room units, mission codes, and publication status.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {renderLangSwitch()}
              <button
                type="button"
                onClick={() => {
                  setEditingRecord(null);
                  setUseAdvancedBuilder(false);
                  onChangeTab('builder');
                }}
                className="glass-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{th ? 'สร้างบทเรียนใหม่ (6 ขั้นตอน)' : 'Create New Lesson'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {activities.map((rec) => (
              <div
                key={rec.activity.activityId}
                className="glass-card flex flex-col justify-between rounded-2xl p-6"
              >
                <div>
                  {rec.activity.coverImage && (
                    <div className="mb-4 h-32 w-full overflow-hidden rounded-xl border border-white/10">
                      <img
                        src={rec.activity.coverImage}
                        alt={rec.activity.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-amber-400">
                      {rec.activity.unit} · {rec.activity.level} · {rec.activity.timeLimit}m
                    </span>
                    <span
                      className={`font-semibold ${
                        rec.activity.status === 'Published' ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    >
                      {rec.activity.status === 'Published'
                        ? th
                          ? 'เผยแพร่แล้ว'
                          : 'Published'
                        : rec.activity.status === 'Draft'
                        ? th
                          ? 'ฉบับร่าง'
                          : 'Draft'
                        : th
                        ? 'ปิดรับชั่วคราว'
                        : 'Closed'}
                    </span>
                  </div>
                  <h2 className="mt-2 font-display text-xl font-bold text-slate-100">
                    {rec.activity.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    {rec.activity.briefingSummary}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-300 font-mono">
                    <button
                      type="button"
                      onClick={() => handleCopyCode(rec.activity.missionCode)}
                      className="glass-btn inline-flex items-center gap-1 rounded px-2 py-1 text-amber-300 cursor-pointer"
                    >
                      <span>
                        {th ? 'รหัส' : 'Code'}: {rec.activity.missionCode}
                      </span>
                      <Copy className="h-3 w-3" />
                    </button>
                    <span>
                      {th ? 'รหัสตู้เซฟ' : 'Password'}: {rec.activity.finalPassword}
                    </span>
                    <span>·</span>
                    <span>
                      {rec.passages.length} {th ? 'ย่อหน้า' : 'paragraphs'}
                    </span>
                    <span>·</span>
                    <span>
                      {rec.questions.length} {th ? 'คำถาม' : 'questions'}
                    </span>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRecord(rec);
                        setUseAdvancedBuilder(false);
                        onChangeTab('builder');
                      }}
                      className="glass-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-100 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{th ? 'แก้ไขบทเรียน' : 'Edit Lesson'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(rec)}
                      className="glass-btn rounded-lg px-3 py-1.5 text-xs font-medium text-slate-200 cursor-pointer"
                    >
                      {rec.activity.status === 'Published'
                        ? th
                          ? 'ปิดรับชั่วคราว'
                          : 'Close'
                        : th
                        ? 'เผยแพร่ทันที'
                        : 'Publish'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteActivity(rec.activity.activityId, rec.activity.title)}
                    aria-label={`Delete ${rec.activity.title}`}
                    className="inline-flex items-center gap-1 text-xs text-red-400 hover:text-red-300 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{th ? 'ลบ' : 'Delete'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: CREATE / EDIT LESSON (6-Step Wizard by default, optional Advanced Editor) */}
      {activeTab === 'builder' &&
        (useAdvancedBuilder ? (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setUseAdvancedBuilder(false)}
                className="glass-btn rounded-lg border-amber-400/40 px-3.5 py-2 text-xs font-semibold text-amber-300 cursor-pointer"
              >
                {th ? 'กลับไปใช้โหมดสร้าง 6 ขั้นตอน (ง่ายกว่า)' : 'Switch to 6-Step Wizard'}
              </button>
            </div>
            <ActivityBuilder
              uiLang={uiLang}
              initialRecord={editingRecord}
              onSave={handleSaveActivity}
              onCancel={() => {
                setEditingRecord(null);
                setUseAdvancedBuilder(false);
                onChangeTab('activities');
              }}
            />
          </div>
        ) : (
          <CreateLessonWizard
            token={token}
            uiLang={uiLang}
            initialRecord={editingRecord}
            onSave={handleSaveActivity}
            onCancel={() => {
              setEditingRecord(null);
              onChangeTab('activities');
            }}
            onSwitchToAdvanced={() => setUseAdvancedBuilder(true)}
          />
        ))}

      {/* TAB 4: PLATFORM SETTINGS */}
      {activeTab === 'settings' && settings && (
        <section className="max-w-2xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-100">
                {th ? 'ตั้งค่าระบบและความปลอดภัย' : 'Platform Settings & Security'}
              </h1>
              <p className="mt-1 text-xs text-slate-300">
                {th
                  ? 'กำหนดอีเมลครูที่ได้รับอนุญาต รหัสผ่านเข้าห้องครู และโควต้าการใช้ผู้ช่วย AI ของนักเรียน'
                  : 'Configure authorized teacher accounts, department passcode, and AI request quotas.'}
              </p>
            </div>
            {renderLangSwitch()}
          </div>

          <form
            onSubmit={handleSaveSettings}
            className="glass-panel space-y-5 rounded-2xl p-6"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-200">
                {th
                  ? 'อีเมล Google ของครูที่ได้รับอนุญาต (บรรทัดละ 1 อีเมล)'
                  : 'Authorized Teacher Google Emails (one per line)'}
              </label>
              <textarea
                rows={4}
                value={emailsInput}
                onChange={(e) => setEmailsInput(e.target.value)}
                className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 font-mono text-xs text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-200">
                  {th ? 'รหัสผ่านเข้าพอร์ทัลครู' : 'Teacher Access Passcode'}
                </label>
                <input
                  type="text"
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 font-mono text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-200">
                  {th ? 'จำนวนครั้งที่นักเรียนถาม AI ได้ต่อคาบ' : 'AI Tutor Limit Per Student Session'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={aiQuotaInput}
                  onChange={(e) => setAiQuotaInput(Number(e.target.value) || 15)}
                  className="glass-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 font-mono text-sm text-slate-100"
                />
              </div>
            </div>

            <button
              type="submit"
              className="glass-btn-primary rounded-lg px-5 py-2.5 text-xs font-semibold cursor-pointer"
            >
              {th ? 'บันทึกการตั้งค่า' : 'Save Settings'}
            </button>
          </form>
        </section>
      )}
    </main>
  );
};
