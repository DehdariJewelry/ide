import React, { useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  FileText,
  Layers,
  Mic,
  PenTool,
  Pin,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import { IDEA_CATEGORIES, IdeaCategory, IdeaNote, NoteType } from '../types/idea';
import { getAttachmentsByNoteId } from '../services/db';
import { formatDateTimeLabel } from '../utils/persian';

interface NoteCardProps {
  note: IdeaNote;
  onOpen: (note: IdeaNote) => void;
  onToggleStar: (note: IdeaNote) => void;
  onTogglePin: (note: IdeaNote) => void;
  onChangeCategory?: (note: IdeaNote, category: IdeaCategory) => void;
  onToggleArchive?: (note: IdeaNote) => void;
  onRestoreFromTrash?: (note: IdeaNote) => void;
  onDeletePermanent?: (noteId: string) => void;
  matchHint?: string;
}

const TYPE_META: Record<
  NoteType,
  { label: string; colorClass: string; Icon: React.FC<{ className?: string }> }
> = {
  text: { label: 'متن', colorClass: 'text-[#0F5266] dark:text-cyan-400', Icon: FileText },
  voice: { label: 'صدا', colorClass: 'text-rose-600 dark:text-rose-400', Icon: Mic },
  sketch: { label: 'نقاشی', colorClass: 'text-emerald-700 dark:text-emerald-400', Icon: PenTool },
  mixed: { label: 'ترکیبی', colorClass: 'text-indigo-700 dark:text-indigo-400', Icon: Layers },
};

export const NoteCard: React.FC<NoteCardProps> = ({
  note,
  onOpen,
  onToggleStar,
  onTogglePin,
  onChangeCategory,
  onToggleArchive,
  onRestoreFromTrash,
  onDeletePermanent,
  matchHint,
}) => {
  const [sketchThumb, setSketchThumb] = useState<string | null>(null);
  const [confirmPermanentDelete, setConfirmPermanentDelete] = useState(false);

  useEffect(() => {
    let activeUrl: string | null = null;
    let cancelled = false;

    if (note.type === 'sketch' || note.type === 'mixed') {
      void getAttachmentsByNoteId(note.id).then((atts) => {
        if (cancelled) return;
        const sketch = atts.find((a) => a.kind === 'sketch' || a.kind === 'image');
        if (sketch) {
          activeUrl = URL.createObjectURL(sketch.blob);
          setSketchThumb(activeUrl);
        } else {
          setSketchThumb(null);
        }
      });
    } else {
      setSketchThumb(null);
    }

    return () => {
      cancelled = true;
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
    };
  }, [note.id, note.type, note.updatedAt]);

  const { label: typeLabel, colorClass, Icon } = TYPE_META[note.type];
  const displayTitle = note.title.trim() || note.autoTitle || 'ایده بدون عنوان';
  const bodyPreview = (note.content || note.transcript || '').trim();
  const isTrashed = note.deletedAt !== null;

  return (
    <article className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs transition-all duration-150 hover:border-[#0F5266]/35 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-cyan-500/40">
      <div className="space-y-2.5">
        {/* Clean Unboxed Metadata Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className={`inline-flex items-center gap-1 font-semibold ${colorClass}`}>
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{typeLabel}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate font-medium text-slate-700 dark:text-slate-300">
              {note.category}
            </span>
            {note.status === 'important' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-rose-600 dark:text-rose-400">مهم</span>
              </>
            )}
            {note.status === 'done' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-0.5 font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" />
                  انجام‌شده
                </span>
              </>
            )}
          </div>

          {!isTrashed && (
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onTogglePin(note);
                }}
                aria-label={note.isPinned ? 'برداشتن سنجاق' : 'سنجاق کردن'}
                className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                  note.isPinned
                    ? 'bg-[#0F5266]/10 text-[#0F5266] dark:bg-cyan-950/60 dark:text-cyan-400'
                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800'
                }`}
              >
                <Pin className={`h-3.5 w-3.5 ${note.isPinned ? 'fill-current' : ''}`} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStar(note);
                }}
                aria-label={note.isStarred ? 'حذف ستاره' : 'ستاره‌دار کردن'}
                className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                  note.isStarred
                    ? 'bg-amber-50 text-amber-500 dark:bg-amber-950/40'
                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${note.isStarred ? 'fill-current' : ''}`} />
              </button>
            </div>
          )}
        </div>

        {/* Clickable Content Area */}
        <button
          type="button"
          onClick={() => onOpen(note)}
          className="block w-full py-0.5 text-right focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5266]"
        >
          <h3 className="line-clamp-1 text-base font-bold text-slate-900 group-hover:text-[#0F5266] dark:text-white dark:group-hover:text-cyan-400">
            {displayTitle}
          </h3>

          {sketchThumb && (
            <div className="mt-2.5 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700">
              <img
                src={sketchThumb}
                alt={displayTitle}
                className="h-32 w-full bg-white object-contain"
              />
            </div>
          )}

          {bodyPreview && (
            <p
              dir="auto"
              className="mt-1.5 line-clamp-3 text-sm leading-6 text-slate-600 dark:text-slate-300"
            >
              {bodyPreview}
            </p>
          )}

          {matchHint && (
            <p className="mt-1.5 text-xs font-semibold text-[#0F5266] dark:text-cyan-400">
              {matchHint}
            </p>
          )}
        </button>

        {/* Quiet Unboxed Tags */}
        {note.tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            {note.tags.slice(0, 4).map((t) => (
              <span key={t}>#{t}</span>
            ))}
          </div>
        )}
      </div>

      {/* Footer Timestamp + Category/Archive Controls */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <span className="text-[11px] tabular-nums">
          {formatDateTimeLabel(note.createdAt)}
        </span>

        {!isTrashed ? (
          <div className="flex items-center gap-1.5">
            {onChangeCategory && (
              <select
                value={note.category}
                onChange={(e) => onChangeCategory(note, e.target.value as IdeaCategory)}
                aria-label="تغییر دسته‌بندی"
                className="min-h-[34px] max-w-[135px] truncate rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700 focus:border-[#0F5266] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {IDEA_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}
            {onToggleArchive && (
              <button
                type="button"
                onClick={() => onToggleArchive(note)}
                title={note.isArchived ? 'بازگردانی از بایگانی' : 'بایگانی کردن'}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800"
              >
                <Archive className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {onRestoreFromTrash && (
              <button
                type="button"
                onClick={() => onRestoreFromTrash(note)}
                className="flex min-h-[34px] items-center gap-1 rounded-lg border border-[#0F5266] px-2.5 py-1 text-xs font-semibold text-[#0F5266] hover:bg-[#0F5266]/10 dark:border-cyan-500 dark:text-cyan-400"
              >
                <RotateCcw className="h-3 w-3" />
                بازیابی
              </button>
            )}
            {onDeletePermanent &&
              (!confirmPermanentDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmPermanentDelete(true)}
                  className="flex min-h-[34px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                >
                  <Trash2 className="h-3 w-3" />
                  حذف دائم
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onDeletePermanent(note.id)}
                  className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  تایید حذف
                </button>
              ))}
          </div>
        )}
      </div>
    </article>
  );
};
