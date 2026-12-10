import React, { useEffect, useState } from 'react';
import { Calendar, Filter, Star } from 'lucide-react';
import { IDEA_CATEGORIES, IdeaCategory, IdeaNote, NoteType } from '../types/idea';
import {
  formatJalaliFullDate,
  getDayBucketKey,
  getMonthBucketKey,
  getMonthBucketLabel,
  getWeekBucketKey,
  getWeekBucketLabel,
  toPersianDigits,
} from '../utils/persian';
import { NoteCard } from './NoteCard';

interface ArchiveViewProps {
  notes: IdeaNote[];
  initialCategoryFilter?: IdeaCategory | 'all';
  onOpenNote: (note: IdeaNote) => void;
  onToggleStar: (note: IdeaNote) => void;
  onTogglePin: (note: IdeaNote) => void;
  onChangeCategory: (note: IdeaNote, category: IdeaCategory) => void;
  onToggleArchive: (note: IdeaNote) => void;
  onRestoreFromTrash: (note: IdeaNote) => void;
  onDeletePermanent: (noteId: string) => void;
}

type ScopeTab = 'active' | 'archived' | 'trash';
type SortOrder = 'newest' | 'oldest' | 'updated';
type GroupMode = 'none' | 'day' | 'week' | 'month';
type DateRange = 'all' | 'today' | 'week' | 'month';

export const ArchiveView: React.FC<ArchiveViewProps> = ({
  notes,
  initialCategoryFilter = 'all',
  onOpenNote,
  onToggleStar,
  onTogglePin,
  onChangeCategory,
  onToggleArchive,
  onRestoreFromTrash,
  onDeletePermanent,
}) => {
  const [scope, setScope] = useState<ScopeTab>('active');
  const [sortBy, setSortBy] = useState<SortOrder>('newest');
  const [groupBy, setGroupBy] = useState<GroupMode>('none');
  const [typeFilter, setTypeFilter] = useState<NoteType | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<IdeaCategory | 'all'>(initialCategoryFilter);
  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [onlyImportant, setOnlyImportant] = useState(false);

  useEffect(() => {
    setCategoryFilter(initialCategoryFilter);
  }, [initialCategoryFilter]);

  const now = Date.now();
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const filtered = notes
    .filter((note) => {
      if (scope === 'trash') return note.deletedAt !== null;
      if (note.deletedAt !== null) return false;
      if (scope === 'archived') return note.isArchived;
      return !note.isArchived;
    })
    .filter((note) => (typeFilter === 'all' ? true : note.type === typeFilter))
    .filter((note) => (categoryFilter === 'all' ? true : note.category === categoryFilter))
    .filter((note) =>
      onlyImportant ? note.isStarred || note.isPinned || note.status === 'important' : true
    )
    .filter((note) => {
      if (dateRange === 'today') return note.createdAt >= startOfToday.getTime();
      if (dateRange === 'week') return now - note.createdAt <= 7 * 24 * 60 * 60 * 1000;
      if (dateRange === 'month') return now - note.createdAt <= 30 * 24 * 60 * 60 * 1000;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'oldest') return a.createdAt - b.createdAt;
      if (sortBy === 'updated') return b.updatedAt - a.updatedAt;
      return b.createdAt - a.createdAt;
    });

  const groups: Array<{ key: string; label: string; items: IdeaNote[] }> = [];
  if (groupBy === 'none') {
    groups.push({ key: 'all', label: '', items: filtered });
  } else {
    const map = new Map<string, { label: string; items: IdeaNote[] }>();
    for (const item of filtered) {
      let key = '';
      let label = '';
      if (groupBy === 'day') {
        key = getDayBucketKey(item.createdAt);
        label = formatJalaliFullDate(item.createdAt);
      } else if (groupBy === 'week') {
        key = getWeekBucketKey(item.createdAt);
        label = getWeekBucketLabel(item.createdAt);
      } else {
        key = getMonthBucketKey(item.createdAt);
        label = getMonthBucketLabel(item.createdAt);
      }
      const existing = map.get(key);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(key, { label, items: [item] });
      }
    }
    for (const [key, val] of map.entries()) {
      groups.push({ key, label: val.label, items: val.items });
    }
  }

  return (
    <div className="space-y-5 pb-20 md:pb-8">
      {/* Header & Scope Tabs */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
            دفتر یادداشت و آرشیو
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {toPersianDigits(filtered.length)} یادداشت
          </p>
        </div>

        <div className="grid grid-cols-3 rounded-xl border border-slate-200 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          {(
            [
              { id: 'active', label: 'همه' },
              { id: 'archived', label: 'بایگانی' },
              { id: 'trash', label: 'زباله‌دان' },
            ] as Array<{ id: ScopeTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScope(tab.id)}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                scope === tab.id
                  ? 'bg-[#0F5266] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filters Card */}
      <section className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
          <Filter className="h-3.5 w-3.5 text-[#0F5266] dark:text-cyan-400" />
          فیلتر و مرتب‌سازی
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as NoteType | 'all')}
            aria-label="فیلتر نوع محتوا"
            className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-[#0F5266] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="all">همه انواع</option>
            <option value="text">متنی</option>
            <option value="voice">صوتی</option>
            <option value="sketch">نقاشی</option>
            <option value="mixed">ترکیبی</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as IdeaCategory | 'all')}
            aria-label="فیلتر دسته‌بندی"
            className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-[#0F5266] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="all">همه دسته‌ها</option>
            {IDEA_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as DateRange)}
            aria-label="فیلتر بازه زمانی"
            className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-[#0F5266] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="all">همه تاریخ‌ها</option>
            <option value="today">امروز</option>
            <option value="week">۷ روز اخیر</option>
            <option value="month">۳۰ روز اخیر</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOrder)}
            aria-label="مرتب‌سازی"
            className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-[#0F5266] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="newest">جدیدترین ثبت</option>
            <option value="oldest">قدیمی‌ترین ثبت</option>
            <option value="updated">آخرین ویرایش</option>
          </select>
        </div>

        <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <button
            type="button"
            onClick={() => setOnlyImportant((v) => !v)}
            className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              onlyImportant
                ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-300'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${onlyImportant ? 'fill-current' : ''}`} />
            فقط مهم و ستاره‌دار
          </button>

          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Calendar className="h-3.5 w-3.5" />
              تفکیک:
            </span>
            <div className="grid grid-cols-4 rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              {(
                [
                  { id: 'none', label: 'عادی' },
                  { id: 'day', label: 'روز' },
                  { id: 'week', label: 'هفته' },
                  { id: 'month', label: 'ماه' },
                ] as Array<{ id: GroupMode; label: string }>
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGroupBy(g.id)}
                  className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                    groupBy === g.id
                      ? 'bg-[#0F5266] font-semibold text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            یادداشتی مطابق فیلترهای انتخاب‌شده پیدا نشد.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {groups.map((grp) => (
            <section key={grp.key} className="space-y-3">
              {grp.label && (
                <h2 className="border-b border-slate-200 pb-2 text-sm font-bold text-slate-900 tabular-nums dark:border-slate-800 dark:text-slate-100">
                  {grp.label} ({toPersianDigits(grp.items.length)})
                </h2>
              )}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {grp.items.map((note) => (
                  <NoteCard
                    key={note.id}
                    note={note}
                    onOpen={onOpenNote}
                    onToggleStar={onToggleStar}
                    onTogglePin={onTogglePin}
                    onChangeCategory={onChangeCategory}
                    onToggleArchive={onToggleArchive}
                    onRestoreFromTrash={onRestoreFromTrash}
                    onDeletePermanent={onDeletePermanent}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
