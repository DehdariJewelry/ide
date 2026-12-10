export const IDEA_CATEGORIES = [
  'ایده‌های کاری',
  'ایده‌های شخصی',
  'کسب‌وکار',
  'خلاقیت و طراحی',
  'پروژه‌ها',
  'یادگیری و مطالعه',
  'اهداف و برنامه‌ها',
  'خریدها و کارهای آینده',
  'متفرقه',
  'دسته‌بندی نشده',
] as const;

export type IdeaCategory = (typeof IDEA_CATEGORIES)[number];

export type NoteType = 'text' | 'voice' | 'sketch' | 'mixed';

export type NoteStatus = 'normal' | 'important' | 'done';

export type AttachmentKind = 'audio' | 'sketch' | 'image' | 'file';

export interface MediaAttachment {
  id: string;
  noteId: string;
  kind: AttachmentKind;
  mimeType: string;
  name: string;
  size: number;
  durationMs?: number;
  createdAt: number;
  blob: Blob;
}

export interface IdeaNote {
  id: string;
  title: string;
  autoTitle: string;
  content: string;
  transcript: string;
  type: NoteType;
  category: IdeaCategory;
  categoryManual: boolean;
  tags: string[];
  status: NoteStatus;
  isPinned: boolean;
  isStarred: boolean;
  isArchived: boolean;
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
  attachmentIds: string[];
}

export interface BackupAttachment {
  id: string;
  noteId: string;
  kind: AttachmentKind;
  mimeType: string;
  name: string;
  size: number;
  durationMs?: number;
  createdAt: number;
  dataBase64: string;
}

export interface BackupPayload {
  app: 'IDEA_BOOK';
  version: 1;
  exportedAt: number;
  notes: IdeaNote[];
  attachments: BackupAttachment[];
}
