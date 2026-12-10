import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Archive,
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  Image as ImageIcon,
  Mic,
  Paperclip,
  PenTool,
  Pin,
  Plus,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  IDEA_CATEGORIES,
  IdeaCategory,
  IdeaNote,
  MediaAttachment,
  NoteStatus,
  NoteType,
} from '../types/idea';
import {
  classifyLocally,
  enhanceWithServerAI,
  generateFallbackTitle,
} from '../services/classifier';
import {
  deleteAttachment,
  getAttachmentsByNoteId,
  saveAttachment,
} from '../services/db';
import { formatDateTimeLabel, toPersianDigits } from '../utils/persian';
import { VoiceRecorder } from './VoiceRecorder';
import { SketchCanvas } from './SketchCanvas';

interface NoteEditorProps {
  note: IdeaNote;
  initialMode: 'text' | 'voice' | 'sketch';
  isOnline: boolean;
  onSave: (updated: IdeaNote) => Promise<void>;
  onSoftDelete: (noteId: string) => Promise<void>;
  onClose: () => void;
}

export const NoteEditor: React.FC<NoteEditorProps> = ({
  note,
  initialMode,
  isOnline,
  onSave,
  onSoftDelete,
  onClose,
}) => {
  const [draft, setDraft] = useState<IdeaNote>(note);
  const [activeTab, setActiveTab] = useState<'text' | 'voice' | 'sketch'>(initialMode);
  const [attachments, setAttachments] = useState<MediaAttachment[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [isAIOrganizing, setIsAIOrganizing] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [confirmTrash, setConfirmTrash] = useState(false);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const latestDraftRef = useRef<IdeaNote>(note);
  const isDirtyRef = useRef(false);

  useEffect(() => {
    setDraft(note);
    latestDraftRef.current = note;
    setActiveTab(initialMode);
    isDirtyRef.current = false;
    setConfirmTrash(false);
    setAiMessage(null);
    void loadAttachments(note.id);
  }, [note.id, initialMode]);

  const loadAttachments = async (noteId: string) => {
    const list = await getAttachmentsByNoteId(noteId);
    setAttachments(list);
  };

  useEffect(() => {
    const urls: Record<string, string> = {};
    for (const att of attachments) {
      urls[att.id] = URL.createObjectURL(att.blob);
    }
    setPreviewUrls(urls);
    return () => {
      Object.values(urls).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [attachments]);

  const computeEffectiveType = (
    current: IdeaNote,
    atts: MediaAttachment[]
  ): NoteType => {
    const hasText = current.content.trim().length > 0;
    const hasAudio = atts.some((a) => a.kind === 'audio');
    const hasSketch = atts.some((a) => a.kind === 'sketch');
    const activeModalities = [hasText, hasAudio, hasSketch].filter(Boolean).length;

    if (activeModalities > 1) return 'mixed';
    if (hasAudio) return 'voice';
    if (hasSketch) return 'sketch';
    if (hasText) return 'text';
    return current.type;
  };

  const commitDraft = async (nextDraft: IdeaNote, currentAttachments?: MediaAttachment[]) => {
    setSaveState('saving');
    const atts = currentAttachments ?? attachments;
    const effectiveType = computeEffectiveType(nextDraft, atts);
    const combinedText = `${nextDraft.content} ${nextDraft.transcript}`.trim();
    const localResult = classifyLocally(combinedText, nextDraft.title, effectiveType);

    const finalized: IdeaNote = {
      ...nextDraft,
      type: effectiveType,
      autoTitle:
        nextDraft.title.trim().length > 0
          ? nextDraft.title.trim()
          : generateFallbackTitle(combinedText, effectiveType, nextDraft.createdAt),
      category: nextDraft.categoryManual ? nextDraft.category : localResult.category,
      tags:
        nextDraft.tags.length > 0
          ? nextDraft.tags
          : localResult.suggestedTags,
      attachmentIds: atts.map((a) => a.id),
      updatedAt: Date.now(),
    };

    latestDraftRef.current = finalized;
    setDraft(finalized);
    await onSave(finalized);
    isDirtyRef.current = false;
    setSaveState('saved');
  };

  const updateField = (updater: (prev: IdeaNote) => IdeaNote) => {
    setSaveState('saving');
    isDirtyRef.current = true;
    setDraft((prev) => {
      const next = updater(prev);
      latestDraftRef.current = next;
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        void commitDraft(latestDraftRef.current);
      }, 350);
      return next;
    });
  };

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      if (isDirtyRef.current) {
        void commitDraft(latestDraftRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleClose = async () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (isDirtyRef.current) {
      await commitDraft(latestDraftRef.current);
    }
    onClose();
  };

  const handleAudioCaptured = async (blob: Blob, durationMs: number) => {
    const existingAudios = attachments.filter((a) => a.kind === 'audio');
    for (const old of existingAudios) {
      await deleteAttachment(old.id);
    }

    const newAtt: MediaAttachment = {
      id: crypto.randomUUID(),
      noteId: draft.id,
      kind: 'audio',
      mimeType: blob.type || 'audio/webm',
      name: `voice-${Date.now()}.webm`,
      size: blob.size,
      durationMs,
      createdAt: Date.now(),
      blob,
    };

    await saveAttachment(newAtt);
    const updatedAtts = [...attachments.filter((a) => a.kind !== 'audio'), newAtt];
    setAttachments(updatedAtts);
    await commitDraft(latestDraftRef.current, updatedAtts);
  };

  const handleDeleteAudio = async (attachmentId: string) => {
    await deleteAttachment(attachmentId);
    const updatedAtts = attachments.filter((a) => a.id !== attachmentId);
    setAttachments(updatedAtts);
    await commitDraft(latestDraftRef.current, updatedAtts);
  };

  const handleSketchSaved = async (blob: Blob) => {
    const existingSketch = attachments.find((a) => a.kind === 'sketch');
    const att: MediaAttachment = {
      id: existingSketch?.id ?? crypto.randomUUID(),
      noteId: draft.id,
      kind: 'sketch',
      mimeType: 'image/png',
      name: `sketch-${Date.now()}.png`,
      size: blob.size,
      createdAt: existingSketch?.createdAt ?? Date.now(),
      blob,
    };
    await saveAttachment(att);
    const updatedAtts = [...attachments.filter((a) => a.kind !== 'sketch'), att];
    setAttachments(updatedAtts);
    await commitDraft(latestDraftRef.current, updatedAtts);
  };

  const handleFilesAdded = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: MediaAttachment[] = [];
    for (const file of Array.from(files)) {
      const isImage = file.type.startsWith('image/');
      const att: MediaAttachment = {
        id: crypto.randomUUID(),
        noteId: draft.id,
        kind: isImage ? 'image' : 'file',
        mimeType: file.type || 'application/octet-stream',
        name: file.name,
        size: file.size,
        createdAt: Date.now(),
        blob: file,
      };
      await saveAttachment(att);
      added.push(att);
    }
    const updatedAtts = [...attachments, ...added];
    setAttachments(updatedAtts);
    await commitDraft(latestDraftRef.current, updatedAtts);
  };

  const handleRemoveAttachment = async (attId: string) => {
    await deleteAttachment(attId);
    const updatedAtts = attachments.filter((a) => a.id !== attId);
    setAttachments(updatedAtts);
    await commitDraft(latestDraftRef.current, updatedAtts);
  };

  const addTag = (raw: string) => {
    const cleaned = raw.replace(/^#/, '').trim();
    if (!cleaned || draft.tags.includes(cleaned)) {
      setTagInput('');
      return;
    }
    updateField((prev) => ({
      ...prev,
      tags: [...prev.tags, cleaned].slice(0, 8),
    }));
    setTagInput('');
  };

  const handleSmartOrganizeAI = async () => {
    const combined = `${draft.content}\n${draft.transcript}`.trim();
    if (!combined) {
      setAiMessage('ابتدا متن یا گفتاری برای تحلیل وارد کنید.');
      return;
    }
    setAiMessage(null);
    setIsAIOrganizing(true);
    try {
      const res = await enhanceWithServerAI(combined, draft.title);
      if (!res) {
        setAiMessage('در حالت آفلاین، دسته‌بندی بومی اعمال شده است.');
        return;
      }
      const next: IdeaNote = {
        ...latestDraftRef.current,
        title: latestDraftRef.current.title.trim() || res.suggestedTitle,
        category: res.category,
        categoryManual: true,
        tags: res.tags.length > 0 ? res.tags : latestDraftRef.current.tags,
        status: res.isImportant ? 'important' : latestDraftRef.current.status,
      };
      await commitDraft(next);
      setAiMessage('عنوان، دسته‌بندی و تگ‌ها با هوش مصنوعی به‌روزرسانی شدند.');
    } catch (err) {
      setAiMessage(err instanceof Error ? err.message : 'خطا در تحلیل هوشمند');
    } finally {
      setIsAIOrganizing(false);
    }
  };

  const existingAudio = attachments.find((a) => a.kind === 'audio') ?? null;
  const existingSketch = attachments.find((a) => a.kind === 'sketch') ?? null;
  const otherFiles = attachments.filter((a) => a.kind === 'image' || a.kind === 'file');

  const wordCount = draft.content.trim()
    ? draft.content.trim().split(/\s+/).length
    : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-4 pb-8">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void handleClose()}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <ArrowRight className="h-4 w-4" />
            بازگشت
          </button>
          <span className="text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
            {saveState === 'saving' ? 'در حال ذخیره...' : 'ذخیره خودکار انجام شد'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => updateField((p) => ({ ...p, isStarred: !p.isStarred }))}
            title="ستاره‌دار کردن"
            aria-label="ستاره‌دار کردن یادداشت"
            className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
              draft.isStarred
                ? 'border-amber-300 bg-amber-50 text-amber-500 dark:border-amber-600 dark:bg-amber-950/50 dark:text-amber-400'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
            }`}
          >
            <Star className={`h-4 w-4 ${draft.isStarred ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => updateField((p) => ({ ...p, isPinned: !p.isPinned }))}
            title="سنجاق کردن به بالا"
            aria-label="سنجاق کردن یادداشت"
            className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
              draft.isPinned
                ? 'border-[#0F5266]/40 bg-[#0F5266]/10 text-[#0F5266] dark:border-cyan-500 dark:bg-cyan-950/60 dark:text-cyan-400'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
            }`}
          >
            <Pin className={`h-4 w-4 ${draft.isPinned ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => updateField((p) => ({ ...p, isArchived: !p.isArchived }))}
            title={draft.isArchived ? 'خروج از بایگانی' : 'بایگانی کردن'}
            aria-label="بایگانی"
            className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
              draft.isArchived
                ? 'border-[#0F5266]/40 bg-[#0F5266]/10 text-[#0F5266] dark:border-cyan-500 dark:bg-cyan-950/60 dark:text-cyan-400'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
            }`}
          >
            <Archive className="h-4 w-4" />
          </button>

          {!confirmTrash ? (
            <button
              type="button"
              onClick={() => setConfirmTrash(true)}
              title="انتقال به زباله‌دان"
              aria-label="حذف یادداشت"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void onSoftDelete(draft.id)}
                className="min-h-[38px] rounded-xl bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700"
              >
                حذف
              </button>
              <button
                type="button"
                onClick={() => setConfirmTrash(false)}
                className="min-h-[38px] rounded-xl px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-300"
              >
                لغو
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 3-Tab Modality Switcher with Sliding Pill */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        {(
          [
            {
              id: 'text',
              label: 'نوشتن سریع',
              activeBg: 'bg-[#0F5266]',
              Icon: FileText,
              hasMedia: false,
            },
            {
              id: 'voice',
              label: 'ضبط صدا',
              activeBg: 'bg-rose-600',
              Icon: Mic,
              hasMedia: Boolean(existingAudio),
            },
            {
              id: 'sketch',
              label: 'نقاشی و طرح',
              activeBg: 'bg-emerald-700',
              Icon: PenTool,
              hasMedia: Boolean(existingSketch),
            },
          ] as const
        ).map(({ id, label, activeBg, Icon, hasMedia }) => {
          const active = activeTab === id;
          return (
            <motion.button
              key={id}
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setActiveTab(id)}
              className={`relative z-10 flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold transition-colors ${
                active
                  ? 'text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="editor-modality-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className={`absolute inset-0 -z-10 rounded-xl shadow-xs ${activeBg}`}
                />
              )}
              <Icon className="h-4 w-4 shrink-0" />
              <span>
                {label}
                {hasMedia ? ' •' : ''}
              </span>
            </motion.button>
          );
        })}
      </div>

      {/* Main Editor Workspace Card */}
      <div className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        {/* Optional Title */}
        <div>
          <input
            type="text"
            dir="auto"
            value={draft.title}
            onChange={(e) =>
              updateField((p) => ({
                ...p,
                title: e.target.value,
              }))
            }
            placeholder={
              draft.autoTitle
                ? `عنوان اختیاری (پیشنهاد: ${draft.autoTitle})`
                : 'عنوان ایده (اختیاری)...'
            }
            className="w-full border-b border-slate-100 bg-transparent pb-3 text-lg font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-[#0F5266] focus:outline-none sm:text-xl dark:border-slate-800 dark:text-white"
          />
        </div>

        {/* Modality Studios with Smooth Cross-Fade */}
        <AnimatePresence mode="wait" initial={false}>
          {activeTab === 'voice' && (
            <motion.div
              key="studio-voice"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <VoiceRecorder
                existingAudio={existingAudio}
                transcript={draft.transcript}
                onTranscriptChange={(val) =>
                  updateField((p) => ({
                    ...p,
                    transcript: val,
                  }))
                }
                onAudioCaptured={handleAudioCaptured}
                onDeleteAudio={handleDeleteAudio}
                isOnline={isOnline}
              />
            </motion.div>
          )}

          {activeTab === 'sketch' && (
            <motion.div
              key="studio-sketch"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <SketchCanvas
                existingSketch={existingSketch}
                onSketchSaved={handleSketchSaved}
                onAppendRecognizedText={(letter) =>
                  updateField((prev) => {
                    const cur = prev.content;
                    const needsSpace =
                      cur.length > 0 && !/[\s\n]$/.test(cur) && !/[A-Za-z0-9]$/.test(cur);
                    return {
                      ...prev,
                      content: needsSpace ? `${cur} ${letter}` : `${cur}${letter}`,
                    };
                  })
                }
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Freeform Text / Caption Area */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <label htmlFor="note-body-textarea" className="font-medium">
              {activeTab === 'text'
                ? 'متن ایده یا یادداشت'
                : activeTab === 'sketch'
                  ? 'توضیحات متنی همراه طرح'
                  : 'یادداشت تکمیلی همراه صدا'}
            </label>
            <span className="tabular-nums">{toPersianDigits(wordCount)} کلمه</span>
          </div>
          <textarea
            id="note-body-textarea"
            dir="auto"
            rows={activeTab === 'text' ? 9 : 4}
            value={draft.content}
            onChange={(e) =>
              updateField((p) => ({
                ...p,
                content: e.target.value,
              }))
            }
            placeholder={
              activeTab === 'text'
                ? 'ایده خود را آزادانه بنویسید... همه‌چیز به‌صورت خودکار ذخیره می‌شود.'
                : 'توضیحات بیشتر یا نکات تکمیلی را اینجا بنویسید...'
            }
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-base leading-7 text-slate-900 placeholder:text-slate-400 focus:border-[#0F5266] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100 dark:focus:bg-slate-800"
          />
        </div>

        {/* Attachments Strip */}
        <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              فایل‌ها و تصاویر پیوست
            </span>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,.pdf,.txt,.md,.doc,.docx"
                onChange={(e) => {
                  void handleFilesAdded(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Paperclip className="h-3.5 w-3.5" />
                افزودن تصویر یا فایل
              </button>
            </div>
          </div>

          {otherFiles.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {otherFiles.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/70"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {att.kind === 'image' && previewUrls[att.id] ? (
                      <img
                        src={previewUrls[att.id]}
                        alt={att.name}
                        className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                        <ImageIcon className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
                        {att.name}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {toPersianDigits(Math.max(1, Math.round(att.size / 1024)))} KB
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <a
                      href={previewUrls[att.id] ?? '#'}
                      download={att.name}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-700"
                      title="دانلود"
                    >
                      <Download className="h-4 w-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleRemoveAttachment(att.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-rose-100 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-950"
                      title="حذف پیوست"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Category, Status, Tags & Smart Organize */}
        <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 dark:border-slate-800">
          <div className="space-y-1.5">
            <label
              htmlFor="note-category-select"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              دسته‌بندی موضوعی {draft.categoryManual ? '(دستی)' : '(خودکار)'}
            </label>
            <select
              id="note-category-select"
              value={draft.category}
              onChange={(e) =>
                updateField((p) => ({
                  ...p,
                  category: e.target.value as IdeaCategory,
                  categoryManual: true,
                }))
              }
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#0F5266] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {IDEA_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              وضعیت یادداشت
            </span>
            <div className="grid grid-cols-3 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
              {(
                [
                  { id: 'normal', label: 'عادی' },
                  { id: 'important', label: 'مهم' },
                  { id: 'done', label: 'انجام‌شده' },
                ] as Array<{ id: NoteStatus; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    updateField((p) => ({
                      ...p,
                      status: item.id,
                    }))
                  }
                  className={`flex min-h-[36px] items-center justify-center gap-1 rounded-lg text-xs font-medium transition-colors ${
                    draft.status === item.id
                      ? 'bg-[#0F5266] font-bold text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  {item.id === 'done' && <CheckCircle2 className="h-3.5 w-3.5" />}
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Tags */}
          <div className="space-y-2 sm:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                تگ‌های مرتبط
              </span>
              <button
                type="button"
                disabled={!isOnline || isAIOrganizing}
                onClick={() => void handleSmartOrganizeAI()}
                className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#0F5266]/40 bg-[#0F5266]/5 px-3 py-1 text-xs font-semibold text-[#0F5266] transition-colors hover:bg-[#0F5266]/10 disabled:cursor-not-allowed disabled:opacity-50 dark:border-cyan-500/40 dark:bg-cyan-950/40 dark:text-cyan-400"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {isAIOrganizing ? 'در حال دسته‌بندی...' : 'سازمان‌دهی هوشمند (AI)'}
              </button>
            </div>

            {aiMessage && (
              <p className="text-xs font-medium text-[#0F5266] dark:text-cyan-400">{aiMessage}</p>
            )}

            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 dark:border-slate-700 dark:bg-slate-800">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addTag(tagInput);
                  }
                }}
                placeholder="افزودن تگ جدید و زدن Enter..."
                className="min-h-[36px] w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => addTag(tagInput)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200/80 text-slate-700 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-200"
                aria-label="افزودن تگ"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {draft.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-xs text-slate-600 dark:text-slate-300">
                {draft.tags.map((tag) => (
                  <span key={tag} className="inline-flex items-center gap-1">
                    <span>#{tag}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateField((p) => ({
                          ...p,
                          tags: p.tags.filter((t) => t !== tag),
                        }))
                      }
                      className="text-slate-400 hover:text-rose-600"
                      aria-label={`حذف تگ ${tag}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Timestamps */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500 tabular-nums dark:border-slate-800 dark:text-slate-400">
          <span>ثبت اولیه: {formatDateTimeLabel(draft.createdAt)}</span>
          <span>آخرین ویرایش: {formatDateTimeLabel(draft.updatedAt)}</span>
        </div>
      </div>
    </div>
  );
};
