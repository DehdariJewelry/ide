import React from 'react';
import {
  ArrowLeft,
  CalendarDays,
  FileText,
  FolderOpen,
  Mic,
  PenTool,
  Plus,
  Search,
  Star,
} from 'lucide-react';
import { IDEA_CATEGORIES, IdeaCategory, IdeaNote } from '../types/idea';
import { formatJalaliFullDate, toPersianDigits } from '../utils/persian';
import { NoteCard } from './NoteCard';

interface HomeViewProps {
  notes: IdeaNote[];
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  onQuickCapture: (mode: 'text' | 'voice' | 'sketch') => void;
  onOpenNote: (note: IdeaNote) => void;
  onToggleStar: (note: IdeaNote) => void;
  onTogglePin: (note: IdeaNote) => void;
  onOpenCategory: (category: IdeaCategory) => void;
  onOpenArchive: () => void;
  onOpenSearch: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  notes,
  searchQuery,
  onSearchQueryChange,
  onQuickCapture,
  onOpenNote,
  onToggleStar,
  onTogglePin,
  onOpenCategory,
  onOpenArchive,
  onOpenSearch,
}) => {
  const activeNotes = notes.filter((n) => n.deletedAt === null && !n.isArchived);
  const importantAndStarred = activeNotes
    .filter((n) => n.isPinned || n.isStarred || n.status === 'important')
    .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || b.updatedAt - a.updatedAt)
    .slice(0, 4);

  const latestNotes = [...activeNotes]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 6);

  const categoryCounts = IDEA_CATEGORIES.map((category) => ({
    category,
    count: activeNotes.filter((n) => n.category === category).length,
  })).filter((c) => c.count > 0);

  return (
    <div className="space-y-8 pb-20 md:pb-8">
      {/* Calm Petrol Blue Hero & Quick Capture */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-7 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#0F5266] dark:text-cyan-400">
                <CalendarDays className="h-3.5 w-3.5" />
                {formatJalaliFullDate(Date.now())}
              </span>
              <span aria-hidden="true">·</span>
              <span>{toPersianDigits(activeNotes.length)} ایده فعال</span>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              هیچ ایده‌ای را از دست نده!
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              ثبت سریع یادداشت متنی، ضبط صدا و طرح دستی — همیشه در دسترس و آفلاین
            </p>
          </div>

          <button
            type="button"
            onClick={() => onQuickCapture('text')}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F5266] px-5 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#0B3E4D] sm:w-auto whitespace-nowrap shrink-0"
          >
            <Plus className="h-5 w-5" />
            ثبت ایده جدید
          </button>
        </div>

        {/* Instant Search Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onOpenSearch();
          }}
          className="mt-5"
        >
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 focus-within:border-[#0F5266] focus-within:bg-white dark:border-slate-700 dark:bg-slate-800/70 dark:focus-within:bg-slate-900">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              onFocus={() => {
                if (searchQuery.trim()) onOpenSearch();
              }}
              placeholder="جست‌وجوی سریع در عنوان، متن، تگ و صدا..."
              className="min-h-[36px] w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
            />
            {searchQuery.trim() && (
              <button
                type="submit"
                className="min-h-[34px] shrink-0 rounded-lg bg-[#0F5266] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0B3E4D]"
              >
                جست‌وجو
              </button>
            )}
          </div>
        </form>

        {/* 3 Quick Capture Buttons */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => onQuickCapture('text')}
            className="flex min-h-[68px] items-center gap-3.5 rounded-xl border border-slate-200/90 bg-slate-50/50 p-3.5 text-right transition-all hover:border-[#0F5266]/40 hover:bg-[#0F5266]/5 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-cyan-500/40"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F5266]/10 text-[#0F5266] dark:bg-cyan-950/60 dark:text-cyan-400">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-sm font-bold text-slate-900 dark:text-white">
                نوشتن سریع
              </span>
              <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                متن آزاد با ذخیره خودکار
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onQuickCapture('voice')}
            className="flex min-h-[68px] items-center gap-3.5 rounded-xl border border-slate-200/90 bg-slate-50/50 p-3.5 text-right transition-all hover:border-rose-300 hover:bg-rose-50/50 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-rose-500/40"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-sm font-bold text-slate-900 dark:text-white">
                ضبط صدا
              </span>
              <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                ضبط و تبدیل فارسی و انگلیسی
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onQuickCapture('sketch')}
            className="flex min-h-[68px] items-center gap-3.5 rounded-xl border border-slate-200/90 bg-slate-50/50 p-3.5 text-right transition-all hover:border-emerald-300 hover:bg-emerald-50/50 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-emerald-500/40"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
              <PenTool className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-sm font-bold text-slate-900 dark:text-white">
                نقاشی و طرح
              </span>
              <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                طراحی با تشخیص هوشمند اشکال
              </span>
            </div>
          </button>
        </div>
      </section>

      {/* Empty State */}
      {activeNotes.length === 0 && (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            دفتر ایده‌های شما آماده ثبت اولین جرقه است
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-slate-500 sm:text-sm dark:text-slate-400">
            یکی از سه روش بالا (نوشتن، ضبط صدا یا نقاشی) را انتخاب کنید. همه ایده‌ها بدون نیاز به اینترنت روی دستگاه ذخیره می‌شوند.
          </p>
        </section>
      )}

      {/* Important & Starred Notes */}
      {importantAndStarred.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
              ایده‌های مهم و ستاره‌دار
            </h2>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              {toPersianDigits(importantAndStarred.length)} مورد
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {importantAndStarred.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                onOpen={onOpenNote}
                onToggleStar={onToggleStar}
                onTogglePin={onTogglePin}
              />
            ))}
          </div>
        </section>
      )}

      {/* Latest Ideas */}
      {latestNotes.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              آخرین یادداشت‌های ثبت‌شده
            </h2>
            <button
              type="button"
              onClick={onOpenArchive}
              className="flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[#0F5266] hover:underline dark:text-cyan-400"
            >
              مشاهده همه در آرشیو
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {latestNotes.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                onOpen={onOpenNote}
                onToggleStar={onToggleStar}
                onTogglePin={onTogglePin}
              />
            ))}
          </div>
        </section>
      )}

      {/* Categories Directory */}
      {categoryCounts.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <FolderOpen className="h-4 w-4 text-[#0F5266] dark:text-cyan-400" />
              دسته‌بندی‌ها
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {categoryCounts.map(({ category, count }) => (
              <button
                key={category}
                type="button"
                onClick={() => onOpenCategory(category)}
                className="flex min-h-[50px] items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-right shadow-xs transition-all hover:border-[#0F5266]/40 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-cyan-500/40"
              >
                <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {category}
                </span>
                <span className="shrink-0 text-xs font-bold text-[#0F5266] tabular-nums dark:text-cyan-400">
                  {toPersianDigits(count)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
