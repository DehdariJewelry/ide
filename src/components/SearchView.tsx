import React from 'react';
import { Search, X } from 'lucide-react';
import { IdeaNote } from '../types/idea';
import { normalizePersian, toPersianDigits } from '../utils/persian';
import { NoteCard } from './NoteCard';

interface SearchViewProps {
  notes: IdeaNote[];
  query: string;
  onQueryChange: (q: string) => void;
  onOpenNote: (note: IdeaNote) => void;
  onToggleStar: (note: IdeaNote) => void;
  onTogglePin: (note: IdeaNote) => void;
}

interface SearchMatch {
  note: IdeaNote;
  score: number;
  matchHint: string;
}

export const SearchView: React.FC<SearchViewProps> = ({
  notes,
  query,
  onQueryChange,
  onOpenNote,
  onToggleStar,
  onTogglePin,
}) => {
  const normalizedQuery = normalizePersian(query);
  const terms = normalizedQuery.split(' ').filter(Boolean);

  const activeNotes = notes.filter((n) => n.deletedAt === null);

  const matches: SearchMatch[] =
    terms.length === 0
      ? []
      : activeNotes
          .map((note) => {
            const title = normalizePersian(note.title || note.autoTitle);
            const content = normalizePersian(note.content);
            const transcript = normalizePersian(note.transcript);
            const category = normalizePersian(note.category);
            const tags = normalizePersian(note.tags.join(' '));

            const allMatched = terms.every(
              (term) =>
                title.includes(term) ||
                content.includes(term) ||
                transcript.includes(term) ||
                category.includes(term) ||
                tags.includes(term)
            );

            if (!allMatched) return null;

            const hints: string[] = [];
            let score = 0;

            if (terms.some((t) => title.includes(t))) {
              score += 5;
              hints.push('عنوان');
            }
            if (terms.some((t) => tags.includes(t))) {
              score += 4;
              hints.push('تگ‌ها');
            }
            if (terms.some((t) => category.includes(t))) {
              score += 3;
              hints.push('دسته‌بندی');
            }
            if (terms.some((t) => transcript.includes(t))) {
              score += 3;
              hints.push('متن صدا');
            }
            if (terms.some((t) => content.includes(t))) {
              score += 2;
              hints.push('متن یادداشت');
            }

            return {
              note,
              score,
              matchHint: `تطابق در: ${hints.join('، ')}`,
            };
          })
          .filter((item): item is SearchMatch => item !== null)
          .sort((a, b) => b.score - a.score || b.note.updatedAt - a.note.updatedAt);

  return (
    <div className="space-y-5 pb-20 md:pb-8">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
          جست‌وجوی هوشمند ایده‌ها
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          جست‌وجوی آنی در عنوان، متن یادداشت، تگ‌ها، دسته‌بندی‌ها و متن استخراج‌شده از صدا
        </p>
      </div>

      {/* Search Input */}
      <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs focus-within:border-[#0F5266] dark:border-slate-800 dark:bg-slate-900">
        <Search className="h-5 w-5 shrink-0 text-[#0F5266] dark:text-cyan-400" />
        <input
          type="search"
          autoFocus
          dir="auto"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="عبارت، کلمه کلیدی، تگ یا موضوع..."
          className="min-h-[38px] w-full bg-transparent text-base text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label="پاک کردن جست‌وجو"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Results */}
      {!normalizedQuery ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 px-4 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            برای یافتن ایده‌های خود، کلمه‌ای وارد کنید (مثلاً «پروژه»، «طراحی» یا هر واژه‌ای از متن یا صدای ضبط‌شده).
          </p>
        </div>
      ) : matches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 px-4 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            نتیجه‌ای برای «{query}» یافت نشد.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          <p className="text-xs font-bold text-slate-600 tabular-nums dark:text-slate-400">
            {toPersianDigits(matches.length)} نتیجه یافت شد
          </p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {matches.map(({ note, matchHint }) => (
              <NoteCard
                key={note.id}
                note={note}
                matchHint={matchHint}
                onOpen={onOpenNote}
                onToggleStar={onToggleStar}
                onTogglePin={onTogglePin}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
