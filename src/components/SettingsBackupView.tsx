import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileDown,
  Moon,
  Sun,
  Upload,
} from 'lucide-react';
import { IdeaNote } from '../types/idea';
import {
  buildMarkdownExport,
  exportFullBackup,
  importFullBackup,
} from '../services/db';
import { toPersianDigits } from '../utils/persian';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsBackupViewProps {
  notes: IdeaNote[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onDataRestored: () => Promise<void>;
}

export const SettingsBackupView: React.FC<SettingsBackupViewProps> = ({
  notes,
  theme,
  onToggleTheme,
  onDataRestored,
}) => {
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeCount = notes.filter((n) => n.deletedAt === null).length;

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

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-20 md:pb-8">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
          تنظیمات و پشتیبان‌گیری
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          تمامی یادداشت‌ها، صداها و نقاشی‌ها به‌صورت محلی در حافظه پایدار مرورگر (IndexedDB) ذخیره می‌شوند.
        </p>
      </div>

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
