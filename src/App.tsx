import React, { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import {
  Archive,
  BookOpenText,
  Download,
  Home,
  Moon,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { IdeaCategory, IdeaNote } from './types/idea';
import {
  deleteNotePermanently,
  getAllNotes,
  saveNote,
} from './services/db';
import { generateFallbackTitle } from './services/classifier';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useAppUpdater } from './hooks/useAppUpdater';
import { HomeView } from './components/HomeView';
import { ArchiveView } from './components/ArchiveView';
import { SearchView } from './components/SearchView';
import { SettingsBackupView } from './components/SettingsBackupView';
import { NoteEditor } from './components/NoteEditor';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

type AppView = 'home' | 'archive' | 'search' | 'settings';

export default function App() {
  const [notes, setNotes] = useState<IdeaNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<AppView>('home');
  const [archiveCategory, setArchiveCategory] = useState<IdeaCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [editingNote, setEditingNote] = useState<IdeaNote | null>(null);
  const [editorMode, setEditorMode] = useState<'text' | 'voice' | 'sketch'>('text');
  const [lastTrashedNoteId, setLastTrashedNoteId] = useState<string | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('ideabook-theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore
    }
    return 'light';
  });

  const isOnline = useOnlineStatus();
  const updater = useAppUpdater();
  const [dismissedUpdateBanner, setDismissedUpdateBanner] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('ideabook-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const loadNotes = useCallback(async () => {
    try {
      const all = await getAllNotes();
      setNotes(all);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  const handleCreateQuickIdea = async (mode: 'text' | 'voice' | 'sketch') => {
    const now = Date.now();
    const newNote: IdeaNote = {
      id: crypto.randomUUID(),
      title: '',
      autoTitle: generateFallbackTitle('', mode, now),
      content: '',
      transcript: '',
      type: mode,
      category: mode === 'sketch' ? 'خلاقیت و طراحی' : 'دسته‌بندی نشده',
      categoryManual: false,
      tags: [],
      status: 'normal',
      isPinned: false,
      isStarred: false,
      isArchived: false,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
      attachmentIds: [],
    };

    await saveNote(newNote);
    setNotes((prev) => [newNote, ...prev]);
    setEditorMode(mode);
    setEditingNote(newNote);
  };

  const handleOpenNote = (note: IdeaNote) => {
    const mode =
      note.type === 'voice'
        ? 'voice'
        : note.type === 'sketch'
          ? 'sketch'
          : 'text';
    setEditorMode(mode);
    setEditingNote(note);
  };

  const handleSaveNote = async (updated: IdeaNote) => {
    await saveNote(updated);
    setNotes((prev) => {
      const exists = prev.some((n) => n.id === updated.id);
      if (exists) {
        return prev.map((n) => (n.id === updated.id ? updated : n));
      }
      return [updated, ...prev];
    });
    if (editingNote && editingNote.id === updated.id) {
      setEditingNote(updated);
    }
  };

  const handleToggleStar = async (note: IdeaNote) => {
    const updated: IdeaNote = {
      ...note,
      isStarred: !note.isStarred,
      updatedAt: Date.now(),
    };
    await handleSaveNote(updated);
  };

  const handleTogglePin = async (note: IdeaNote) => {
    const updated: IdeaNote = {
      ...note,
      isPinned: !note.isPinned,
      updatedAt: Date.now(),
    };
    await handleSaveNote(updated);
  };

  const handleChangeCategory = async (note: IdeaNote, category: IdeaCategory) => {
    const updated: IdeaNote = {
      ...note,
      category,
      categoryManual: true,
      updatedAt: Date.now(),
    };
    await handleSaveNote(updated);
  };

  const handleToggleArchive = async (note: IdeaNote) => {
    const updated: IdeaNote = {
      ...note,
      isArchived: !note.isArchived,
      updatedAt: Date.now(),
    };
    await handleSaveNote(updated);
  };

  const handleSoftDelete = async (noteId: string) => {
    const target = notes.find((n) => n.id === noteId);
    if (!target) return;
    const updated: IdeaNote = {
      ...target,
      deletedAt: Date.now(),
      updatedAt: Date.now(),
    };
    await handleSaveNote(updated);
    setEditingNote(null);
    setLastTrashedNoteId(noteId);
  };

  const handleRestoreFromTrash = async (note: IdeaNote) => {
    const updated: IdeaNote = {
      ...note,
      deletedAt: null,
      updatedAt: Date.now(),
    };
    await handleSaveNote(updated);
    if (lastTrashedNoteId === note.id) {
      setLastTrashedNoteId(null);
    }
  };

  const handleDeletePermanent = async (noteId: string) => {
    await deleteNotePermanently(noteId);
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
  };

  const navigateTo = (target: AppView) => {
    setEditingNote(null);
    if (target !== 'archive') {
      setArchiveCategory('all');
    }
    setView(target);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F7F9FA] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top 3-Zone Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="flex items-center gap-2.5 text-right whitespace-nowrap shrink-0"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F5266] text-white shadow-xs">
              <BookOpenText className="h-5 w-5" />
            </span>
            <span className="text-base font-bold tracking-tight text-slate-900 sm:text-lg dark:text-white">
              IDEA BOOK
            </span>
          </button>

          {/* Zone 2: Desktop Single-Line Navigation */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400">
            {(
              [
                { id: 'home', label: 'خانه' },
                { id: 'archive', label: 'دفتر یادداشت' },
                { id: 'search', label: 'جست‌وجو' },
                { id: 'settings', label: 'تنظیمات' },
              ] as Array<{ id: AppView; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#0F5266] dark:hover:text-cyan-400 ${
                  view === item.id && !editingNote
                    ? 'font-bold text-[#0F5266] underline decoration-2 underline-offset-8 dark:text-cyan-400'
                    : ''
                }`}
              >
                {item.label}
                {item.id === 'settings' && updater.hasUpdate && (
                  <span
                    className="mr-1.5 inline-block h-2 w-2 rounded-full bg-rose-500"
                    title="نسخه جدید آماده است"
                  />
                )}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => void handleCreateQuickIdea('text')}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F5266] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0B3E4D] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              ثبت ایده
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
        {updater.hasUpdate && !dismissedUpdateBanner && !editingNote && view !== 'settings' && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0F5266]/30 bg-[#0F5266]/10 px-4 py-3 text-xs text-[#0F5266] dark:border-cyan-500/30 dark:bg-cyan-950/50 dark:text-cyan-200">
            <div className="flex items-center gap-2 font-semibold">
              <Download className="h-4 w-4 shrink-0" />
              <span>
                نسخه جدید ({updater.latestVersion}) در دسترس است — بدون اجازه شما نصب نمی‌شود.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigateTo('settings')}
                className="min-h-[34px] rounded-xl bg-[#0F5266] px-3 py-1.5 font-semibold text-white hover:bg-[#0B3E4D]"
              >
                مشاهده تغییرات و بروزرسانی
              </button>
              <button
                type="button"
                onClick={() => setDismissedUpdateBanner(true)}
                className="min-h-[34px] rounded-xl px-2 py-1 text-slate-600 hover:bg-white/60 dark:text-slate-300"
              >
                بعداً
              </button>
            </div>
          </div>
        )}
        {loading ? (
          <div className="space-y-4">
            <div className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
              <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
              <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
            </div>
          </div>
        ) : editingNote ? (
          <NoteEditor
            note={editingNote}
            initialMode={editorMode}
            isOnline={isOnline}
            onSave={handleSaveNote}
            onSoftDelete={handleSoftDelete}
            onClose={() => setEditingNote(null)}
          />
        ) : (
          <>
            {view === 'home' && (
              <HomeView
                notes={notes}
                searchQuery={searchQuery}
                onSearchQueryChange={setSearchQuery}
                onQuickCapture={(mode) => void handleCreateQuickIdea(mode)}
                onOpenNote={handleOpenNote}
                onToggleStar={(n) => void handleToggleStar(n)}
                onTogglePin={(n) => void handleTogglePin(n)}
                onOpenCategory={(cat) => {
                  setArchiveCategory(cat);
                  setView('archive');
                }}
                onOpenArchive={() => {
                  setArchiveCategory('all');
                  setView('archive');
                }}
                onOpenSearch={() => setView('search')}
              />
            )}

            {view === 'archive' && (
              <ArchiveView
                notes={notes}
                initialCategoryFilter={archiveCategory}
                onOpenNote={handleOpenNote}
                onToggleStar={(n) => void handleToggleStar(n)}
                onTogglePin={(n) => void handleTogglePin(n)}
                onChangeCategory={(n, cat) => void handleChangeCategory(n, cat)}
                onToggleArchive={(n) => void handleToggleArchive(n)}
                onRestoreFromTrash={(n) => void handleRestoreFromTrash(n)}
                onDeletePermanent={(id) => void handleDeletePermanent(id)}
              />
            )}

            {view === 'search' && (
              <SearchView
                notes={notes}
                query={searchQuery}
                onQueryChange={setSearchQuery}
                onOpenNote={handleOpenNote}
                onToggleStar={(n) => void handleToggleStar(n)}
                onTogglePin={(n) => void handleTogglePin(n)}
              />
            )}

            {view === 'settings' && (
              <SettingsBackupView
                notes={notes}
                theme={theme}
                onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                onDataRestored={loadNotes}
                updater={updater}
              />
            )}
          </>
        )}

        {/* Desktop Footer */}
        {!editingNote && (
          <footer className="mt-10 hidden items-center justify-between border-t border-slate-200/80 pt-5 text-xs text-slate-500 md:flex dark:border-slate-800 dark:text-slate-400">
            <span>IDEA BOOK — هیچ ایده‌ای را از دست نده</span>
            <div className="flex items-center gap-3">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {theme === 'light' ? (
                  <>
                    <Moon className="h-3.5 w-3.5" />
                    حالت شب
                  </>
                ) : (
                  <>
                    <Sun className="h-3.5 w-3.5" />
                    حالت روشن
                  </>
                )}
              </button>
            </div>
          </footer>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      {!editingNote && (
        <nav
          aria-label="ناوبری موبایل"
          className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200/90 bg-white/95 backdrop-blur-md pb-safe md:hidden dark:border-slate-800 dark:bg-slate-950/95"
        >
          <div className="grid h-16 grid-cols-4">
            {(
              [
                { id: 'home', label: 'خانه', Icon: Home },
                { id: 'archive', label: 'آرشیو', Icon: Archive },
                { id: 'search', label: 'جست‌وجو', Icon: Search },
                { id: 'settings', label: 'تنظیمات', Icon: Settings },
              ] as Array<{ id: AppView; label: string; Icon: React.FC<{ className?: string }> }>
            ).map(({ id, label, Icon }) => {
              const active = view === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigateTo(id)}
                  className={`flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] transition-colors ${
                    active
                      ? 'font-bold text-[#0F5266] dark:text-cyan-400'
                      : 'font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  <span className="relative">
                    <Icon className="h-5 w-5" />
                    {id === 'settings' && updater.hasUpdate && (
                      <span className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-rose-500" />
                    )}
                  </span>
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Undo Trash Toast */}
      {lastTrashedNoteId && (
        <div className="fixed bottom-20 right-4 left-4 z-40 flex items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-xs text-white shadow-lg sm:left-auto sm:right-4 md:bottom-4">
          <span>یادداشت به زباله‌دان منتقل شد</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                const target = notes.find((n) => n.id === lastTrashedNoteId);
                if (target) {
                  void handleRestoreFromTrash(target);
                } else {
                  setLastTrashedNoteId(null);
                }
              }}
              className="flex items-center gap-1 font-bold text-cyan-300 hover:underline"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              بازگردانی
            </button>
            <button
              type="button"
              onClick={() => setLastTrashedNoteId(null)}
              className="text-slate-400 hover:text-white"
              aria-label="بستن"
            >
              ×
            </button>
          </div>
        </div>
      )}

        <OfflineIndicator />
      </div>
    </MotionConfig>
  );
}
