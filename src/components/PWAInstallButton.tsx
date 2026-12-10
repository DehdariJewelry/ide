import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#0F5266] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0B3E4D] whitespace-nowrap shrink-0 ${
          compact ? 'w-full' : ''
        }`}
      >
        <Download className="h-4 w-4" />
        نصب اپلیکیشن (PWA)
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 ${
            compact ? 'w-full' : ''
          }`}
        >
          <Smartphone className="h-4 w-4 text-[#0F5266] dark:text-cyan-400" />
          راهنمای نصب در iOS
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  نصب روی آیفون و آیپد
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="بستن"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm leading-6 text-slate-600 dark:text-slate-300">
                <li>۱. در نوار پایین مرورگر Safari دکمه <strong>Share</strong> را بزنید.</li>
                <li>۲. صفحه را به پایین بکشید و <strong>Add to Home Screen</strong> را انتخاب کنید.</li>
                <li>۳. دکمه <strong>Add</strong> را بزنید تا IDEA BOOK نصب شود.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 min-h-[44px] w-full rounded-xl bg-[#0F5266] py-2 text-sm font-semibold text-white hover:bg-[#0B3E4D]"
              >
                متوجه شدم
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-4 z-40 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 shadow-sm md:bottom-4 dark:border-amber-800 dark:bg-amber-950/90 dark:text-amber-100">
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>حالت آفلاین فعال — ذخیره روی دستگاه</span>
    </div>
  );
};
