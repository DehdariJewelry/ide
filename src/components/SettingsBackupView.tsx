import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileDown,
  GitBranch,
  History,
  Moon,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  Wrench,
} from 'lucide-react';
import { IdeaNote } from '../types/idea';
import { AppUpdaterState } from '../hooks/useAppUpdater';
import {
  buildMarkdownExport,
  exportFullBackup,
  importFullBackup,
} from '../services/db';
import { formatDateTimeLabel, toPersianDigits } from '../utils/persian';
import { compareVersions } from '../utils/version';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsBackupViewProps {
  notes: IdeaNote[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onDataRestored: () => Promise<void>;
  updater: AppUpdaterState;
}

export const SettingsBackupView: React.FC<SettingsBackupViewProps> = ({
  notes,
  theme,
  onToggleTheme,
  onDataRestored,
  updater,
}) => {
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [repoInput, setRepoInput] = useState(updater.repoSlug);
  const [confirmUpdatePrompt, setConfirmUpdatePrompt] = useState(false);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeCount = notes.filter((n) => n.deletedAt === null).length;

  const isExternalGithubAhead =
    updater.source === 'github' &&
    compareVersions(updater.latestVersion, updater.serverVersion) > 0 &&
    !updater.swUpdateWaiting;

  const visibleReleases = showAllHistory
    ? updater.releases
    : updater.latestRelease
      ? [updater.latestRelease]
      : updater.releases.slice(0, 1);

  const handleExportJsonBackup = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsProcessing(true);
    try {
      const payload = await exportFullBackup();
      const jsonStr = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ideabook-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusMessage(
        `فایل پشتیبان شامل ${toPersianDigits(payload.notes.length)} یادداشت و ${toPersianDigits(payload.attachments.length)} فایل پیوست دانلود شد.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'خطا در تهیه نسخه پشتیبان');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleImportJsonBackup = async (file: File | undefined) => {
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setIsProcessing(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const result = await importFullBackup(parsed);
      await onDataRestored();
      setStatusMessage(
        `بازیابی انجام شد: ${toPersianDigits(result.notesCount)} یادداشت و ${toPersianDigits(result.attachmentsCount)} فایل پیوست وارد شدند.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'خطا در خواندن یا بازیابی فایل پشتیبان');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleExportMarkdown = () => {
    setErrorMessage(null);
    const md = buildMarkdownExport(notes);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ideabook-notes-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatusMessage('خروجی متنی (Markdown) یادداشت‌ها دانلود شد.');
  };

  const handleCheckWithRepo = async () => {
    setConfirmUpdatePrompt(false);
    updater.setRepoSlug(repoInput);
    await updater.checkForUpdates(repoInput);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-20 md:pb-8">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
          تنظیمات، بروزرسانی و پشتیبان‌گیری
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          تمامی یادداشت‌ها، صداها و نقاشی‌ها به‌صورت محلی در حافظه پایدار مرورگر (IndexedDB) ذخیره می‌شوند.
        </p>
      </div>

      {/* App Version & Manual Update Section */}
      <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0F5266]/10 text-[#0F5266] dark:bg-cyan-950/60 dark:text-cyan-400">
              <RefreshCw className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                بروزرسانی و نسخه برنامه
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                کنترل دستی نسخه فعلی و سرور · بدون اجازه شما هیچ آپدیتی نصب نمی‌شود
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-xs font-bold text-slate-800 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
            v{updater.currentVersion}
          </span>
        </div>

        {/* Version Comparison Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              نسخه فعلی نصب‌شده
            </p>
            <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums dark:text-white">
              {updater.currentVersion}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              آخرین نسخه {updater.source === 'github' ? 'گیتهاب' : 'سرور'}
            </p>
            <p className="mt-1 font-mono text-base font-bold text-[#0F5266] tabular-nums dark:text-cyan-400">
              {updater.latestVersion}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              آخرین بررسی
            </p>
            <p className="mt-1.5 text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-200">
              {updater.lastCheckedAt
                ? formatDateTimeLabel(updater.lastCheckedAt)
                : 'هنوز بررسی نشده'}
            </p>
          </div>
        </div>

        {/* Status Banner & Manual Permission Action */}
        {updater.hasUpdate ? (
          <div className="space-y-3 rounded-xl border border-[#0F5266]/30 bg-[#0F5266]/5 p-4 dark:border-cyan-500/30 dark:bg-cyan-950/30">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#0F5266] dark:text-cyan-300">
                  <Sparkles className="h-4 w-4" />
                  نسخه جدید ({updater.latestVersion}) آماده دریافت است
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {isExternalGithubAhead
                    ? 'نسخه جدید روی مخزن گیتهاب منتشر شده است. پس از همگام‌سازی سرور می‌توانید با تایید خود بروزرسانی کنید.'
                    : 'برنامه منتظر اجازه شماست؛ بدون تایید شما هیچ بروزرسانی اعمال نخواهد شد.'}
                </p>
              </div>

              {!confirmUpdatePrompt && !isExternalGithubAhead && (
                <button
                  type="button"
                  disabled={updater.isApplying}
                  onClick={() => setConfirmUpdatePrompt(true)}
                  className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F5266] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0B3E4D] disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  بروزرسانی دستی به {updater.latestVersion}
                </button>
              )}

              {isExternalGithubAhead && updater.releaseUrl && (
                <a
                  href={updater.releaseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F5266] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0B3E4D]"
                >
                  <ExternalLink className="h-4 w-4" />
                  مشاهده نسخه جدید در گیتهاب
                </a>
              )}
            </div>

            {confirmUpdatePrompt && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-100">
                <div className="flex items-center gap-2 font-medium">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                  <span>
                    آیا اجازه بروزرسانی برنامه را می‌دهید؟ تمامی یادداشت‌ها، صداها و نقاشی‌های شما کاملاً حفظ می‌شوند.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={updater.isApplying}
                    onClick={() => void updater.applyManualUpdate()}
                    className="min-h-[36px] rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {updater.isApplying ? 'در حال اعمال بروزرسانی...' : 'تایید و اعمال بروزرسانی'}
                  </button>
                  <button
                    type="button"
                    disabled={updater.isApplying}
                    onClick={() => setConfirmUpdatePrompt(false)}
                    className="min-h-[36px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    انصراف
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200">
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                شما در حال استفاده از آخرین نسخه موجود ({updater.currentVersion}) هستید.
              </span>
            </div>
            <button
              type="button"
              disabled={updater.isChecking}
              onClick={() => void handleCheckWithRepo()}
              className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100/60 disabled:opacity-50 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${updater.isChecking ? 'animate-spin' : ''}`} />
              {updater.isChecking ? 'در حال بررسی...' : 'بررسی نسخه جدید'}
            </button>
          </div>
        )}

        {updater.hasUpdate && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={updater.isChecking}
              onClick={() => void handleCheckWithRepo()}
              className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${updater.isChecking ? 'animate-spin' : ''}`} />
              {updater.isChecking ? 'در حال بررسی مجدد...' : 'بررسی مجدد سرور'}
            </button>
          </div>
        )}

        {updater.checkError && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{updater.checkError}</span>
          </div>
        )}

        {updater.githubNotice && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{updater.githubNotice}</span>
          </div>
        )}

        {/* Optional GitHub Repository Tracker */}
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/40">
          <label
            htmlFor="github-repo-input"
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            <GitBranch className="h-3.5 w-3.5 text-[#0F5266] dark:text-cyan-400" />
            مخزن گیتهاب برای بررسی انتشارها (اختیاری)
          </label>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input
              id="github-repo-input"
              type="text"
              dir="ltr"
              value={repoInput}
              onChange={(e) => setRepoInput(e.target.value)}
              placeholder="username/idea-book"
              className="min-h-[38px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F5266] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              disabled={updater.isChecking}
              onClick={() => void handleCheckWithRepo()}
              className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              ذخیره و بررسی گیتهاب
            </button>
          </div>
        </div>

        {/* Categorized Changelog List */}
        {visibleReleases.length > 0 && (
          <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                <History className="h-4 w-4 text-[#0F5266] dark:text-cyan-400" />
                فهرست تغییرات و قابلیت‌های نسخه
              </span>
              {updater.releases.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowAllHistory((s) => !s)}
                  className="text-xs font-semibold text-[#0F5266] hover:underline dark:text-cyan-400"
                >
                  {showAllHistory ? 'نمایش آخرین نسخه' : `مشاهده همه (${toPersianDigits(updater.releases.length)})`}
                </button>
              )}
            </div>

            <div className="space-y-3">
              {visibleReleases.map((rel) => (
                <div
                  key={rel.version}
                  className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-800/30"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-[#0F5266] px-2.5 py-0.5 font-mono text-xs font-bold text-white tabular-nums">
                        v{rel.version}
                      </span>
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {rel.title}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {rel.date}
                    </span>
                  </div>

                  {rel.added.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        <PlusCircle className="h-3.5 w-3.5" />
                        امکانات اضافه‌شده
                      </p>
                      <ul className="space-y-1 pr-5 text-xs leading-6 text-slate-700 list-disc dark:text-slate-300">
                        {rel.added.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {rel.improved.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-[#0F5266] dark:text-cyan-400">
                        <Sparkles className="h-3.5 w-3.5" />
                        موارد بهبودیافته
                      </p>
                      <ul className="space-y-1 pr-5 text-xs leading-6 text-slate-700 list-disc dark:text-slate-300">
                        {rel.improved.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {rel.changed.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-400">
                        <Wrench className="h-3.5 w-3.5" />
                        تغییرات و رفع اشکال
                      </p>
                      <ul className="space-y-1 pr-5 text-xs leading-6 text-slate-700 list-disc dark:text-slate-300">
                        {rel.changed.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Appearance & PWA Card */}
      <section className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        <div className="px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            ظاهر و نصب اپلیکیشن
          </h2>
        </div>

        <div className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              حالت نمایش (روشن / شب)
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              تغییر تم بین پس‌زمینه روشن آرام و حالت شب
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 sm:w-auto dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {theme === 'light' ? (
              <>
                <Moon className="h-4 w-4 text-[#0F5266]" />
                فعال‌سازی حالت شب
              </>
            ) : (
              <>
                <Sun className="h-4 w-4 text-amber-400" />
                بازگشت به حالت روشن
              </>
            )}
          </button>
        </div>

        <div className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              نصب به‌صورت اپلیکیشن مستقل (PWA)
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              اجرای سریع بدون مرورگر و کارکرد کامل آفلاین روی موبایل
            </p>
          </div>
          <div className="w-full sm:w-auto">
            <PWAInstallButton compact />
          </div>
        </div>
      </section>

      {/* Backup & Export Card */}
      <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            پشتیبان‌گیری و خروجی اطلاعات
          </h2>
          <span className="text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
            {toPersianDigits(activeCount)} یادداشت فعال
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => void handleExportJsonBackup()}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0F5266] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0B3E4D] disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            دریافت فایل پشتیبان (JSON)
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <Upload className="h-4 w-4" />
            بازیابی از فایل پشتیبان
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={handleExportMarkdown}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <FileDown className="h-4 w-4" />
            خروجی متنی (Markdown)
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={(e) => {
            void handleImportJsonBackup(e.target.files?.[0]);
            e.target.value = '';
          }}
          className="hidden"
        />

        {statusMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
            {errorMessage}
          </div>
        )}
      </section>
    </div>
  );
};
