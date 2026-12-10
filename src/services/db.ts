import { BackupAttachment, BackupPayload, IdeaNote, MediaAttachment } from '../types/idea';
import { base64ToBlob, blobToBase64 } from './classifier';
import { formatDateTimeLabel } from '../utils/persian';

const DB_NAME = 'ideabook_offline_db';
const DB_VERSION = 1;
const NOTES_STORE = 'notes';
const ATTACHMENTS_STORE = 'attachments';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(NOTES_STORE)) {
        const notesStore = db.createObjectStore(NOTES_STORE, { keyPath: 'id' });
        notesStore.createIndex('createdAt', 'createdAt', { unique: false });
        notesStore.createIndex('updatedAt', 'updatedAt', { unique: false });
        notesStore.createIndex('category', 'category', { unique: false });
      }
      if (!db.objectStoreNames.contains(ATTACHMENTS_STORE)) {
        const attStore = db.createObjectStore(ATTACHMENTS_STORE, { keyPath: 'id' });
        attStore.createIndex('noteId', 'noteId', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('خطا در باز کردن پایگاه داده محلی'));
  });
}

export async function getAllNotes(): Promise<IdeaNote[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(NOTES_STORE, 'readonly');
    const store = tx.objectStore(NOTES_STORE);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = (req.result as IdeaNote[]) ?? [];
      items.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error ?? new Error('خطا در خواندن یادداشت‌ها'));
  });
}

export async function saveNote(note: IdeaNote): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(NOTES_STORE, 'readwrite');
    tx.objectStore(NOTES_STORE).put(note);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('خطا در ذخیره یادداشت'));
  });
}

export async function saveAttachment(attachment: MediaAttachment): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ATTACHMENTS_STORE, 'readwrite');
    tx.objectStore(ATTACHMENTS_STORE).put(attachment);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('خطا در ذخیره فایل پیوست'));
  });
}

export async function getAttachment(id: string): Promise<MediaAttachment | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ATTACHMENTS_STORE, 'readonly');
    const req = tx.objectStore(ATTACHMENTS_STORE).get(id);
    req.onsuccess = () => resolve((req.result as MediaAttachment | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('خطا در بازیابی پیوست'));
  });
}

export async function getAttachmentsByNoteId(noteId: string): Promise<MediaAttachment[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ATTACHMENTS_STORE, 'readonly');
    const index = tx.objectStore(ATTACHMENTS_STORE).index('noteId');
    const req = index.getAll(noteId);
    req.onsuccess = () => {
      const items = (req.result as MediaAttachment[]) ?? [];
      items.sort((a, b) => a.createdAt - b.createdAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error ?? new Error('خطا در خواندن پیوست‌ها'));
  });
}

export async function deleteAttachment(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ATTACHMENTS_STORE, 'readwrite');
    tx.objectStore(ATTACHMENTS_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('خطا در حذف پیوست'));
  });
}

export async function deleteNotePermanently(noteId: string): Promise<void> {
  const attachments = await getAttachmentsByNoteId(noteId);
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([NOTES_STORE, ATTACHMENTS_STORE], 'readwrite');
    tx.objectStore(NOTES_STORE).delete(noteId);
    const attStore = tx.objectStore(ATTACHMENTS_STORE);
    for (const att of attachments) {
      attStore.delete(att.id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('خطا در حذف دائمی یادداشت'));
  });
}

export async function getAllAttachments(): Promise<MediaAttachment[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ATTACHMENTS_STORE, 'readonly');
    const req = tx.objectStore(ATTACHMENTS_STORE).getAll();
    req.onsuccess = () => resolve((req.result as MediaAttachment[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error('خطا در خواندن همه پیوست‌ها'));
  });
}

export async function exportFullBackup(): Promise<BackupPayload> {
  const [notes, rawAttachments] = await Promise.all([getAllNotes(), getAllAttachments()]);
  const attachments: BackupAttachment[] = [];

  for (const att of rawAttachments) {
    const dataBase64 = await blobToBase64(att.blob);
    attachments.push({
      id: att.id,
      noteId: att.noteId,
      kind: att.kind,
      mimeType: att.mimeType,
      name: att.name,
      size: att.size,
      durationMs: att.durationMs,
      createdAt: att.createdAt,
      dataBase64,
    });
  }

  return {
    app: 'IDEA_BOOK',
    version: 1,
    exportedAt: Date.now(),
    notes,
    attachments,
  };
}

export async function importFullBackup(payload: unknown): Promise<{
  notesCount: number;
  attachmentsCount: number;
}> {
  if (!payload || typeof payload !== 'object') {
    throw new Error('فرمت فایل پشتیبان نامعتبر است.');
  }

  const data = payload as Partial<BackupPayload>;
  if (data.app !== 'IDEA_BOOK' || !Array.isArray(data.notes)) {
    throw new Error('این فایل متعلق به پشتیبان IDEA BOOK نیست.');
  }

  const db = await openDatabase();
  const safeAttachments: MediaAttachment[] = Array.isArray(data.attachments)
    ? data.attachments.map((att) => ({
        id: att.id,
        noteId: att.noteId,
        kind: att.kind,
        mimeType: att.mimeType,
        name: att.name,
        size: att.size,
        durationMs: att.durationMs,
        createdAt: att.createdAt,
        blob: base64ToBlob(att.dataBase64, att.mimeType),
      }))
    : [];

  return new Promise((resolve, reject) => {
    const tx = db.transaction([NOTES_STORE, ATTACHMENTS_STORE], 'readwrite');
    const noteStore = tx.objectStore(NOTES_STORE);
    const attStore = tx.objectStore(ATTACHMENTS_STORE);

    for (const note of data.notes!) {
      if (note && typeof note.id === 'string') {
        noteStore.put(note);
      }
    }

    for (const att of safeAttachments) {
      if (att && typeof att.id === 'string') {
        attStore.put(att);
      }
    }

    tx.oncomplete = () =>
      resolve({
        notesCount: data.notes!.length,
        attachmentsCount: safeAttachments.length,
      });
    tx.onerror = () => reject(tx.error ?? new Error('خطا در بازیابی اطلاعات'));
  });
}

export function buildMarkdownExport(notes: IdeaNote[]): string {
  const active = notes.filter((n) => n.deletedAt === null);
  const lines: string[] = [
    '# IDEA BOOK | خروجی دفتر هوشمند ایده‌ها',
    `تاریخ خروجی: ${formatDateTimeLabel(Date.now())}`,
    `تعداد یادداشت‌ها: ${active.length}`,
    '',
    '---',
    '',
  ];

  for (const note of active) {
    const displayTitle = note.title.trim() || note.autoTitle || 'بدون عنوان';
    lines.push(`## ${displayTitle}`);
    lines.push(
      `- دسته‌بندی: ${note.category} | نوع: ${note.type} | وضعیت: ${note.status}`
    );
    lines.push(`- ثبت اولیه: ${formatDateTimeLabel(note.createdAt)}`);
    lines.push(`- آخرین ویرایش: ${formatDateTimeLabel(note.updatedAt)}`);
    if (note.tags.length > 0) {
      lines.push(`- تگ‌ها: ${note.tags.join('، ')}`);
    }
    lines.push('');
    if (note.content.trim()) {
      lines.push(note.content.trim());
      lines.push('');
    }
    if (note.transcript.trim()) {
      lines.push('**متن استخراج‌شده از صدا:**');
      lines.push(note.transcript.trim());
      lines.push('');
    }
    lines.push('---');
    lines.push('');
  }

  return lines.join('\n');
}
