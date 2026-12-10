import { IdeaCategory, NoteType } from '../types/idea';
import { formatTime24, normalizePersian } from '../utils/persian';

interface CategoryRule {
  category: Exclude<IdeaCategory, 'دسته‌بندی نشده'>;
  keywords: string[];
}

const CATEGORY_RULES: CategoryRule[] = [
  {
    category: 'کسب‌وکار',
    keywords: [
      'کسب و کار', 'کسب‌وکار', 'بیزینس', 'استارتاپ', 'فروش', 'مشتری', 'بازاریابی',
      'مارکتینگ', 'درآمد', 'قیمت گذاری', 'مدل درآمدی', 'سرمایه', 'برند', 'تبلیغ',
      'کمپین', 'رقیب', 'بازار', 'محصول', 'business', 'startup', 'marketing', 'sales',
    ],
  },
  {
    category: 'پروژه‌ها',
    keywords: [
      'پروژه', 'اپلیکیشن', 'اپ', 'وبسایت', 'سایت', 'نرم افزار', 'کد', 'برنامه نویسی',
      'سرور', 'دیتابیس', 'رابط کاربری', 'بک اند', 'فرانت اند', 'معماری', 'نسخه',
      'فیچر', 'تست', 'دیپلوی', 'project', 'app', 'feature', 'code', 'api',
    ],
  },
  {
    category: 'خلاقیت و طراحی',
    keywords: [
      'طراحی', 'طرح', 'نقاشی', 'اسکچ', 'لوگو', 'پوستر', 'رنگ', 'فونت', 'تایپوگرافی',
      'گرافیک', 'انیمیشن', 'عکاسی', 'ویدیو', 'سناریو', 'داستان', 'شعر', 'خلاقیت',
      'الهام', 'موسیقی', 'دکور', 'دیزاین', 'design', 'sketch', 'ui', 'ux', 'art',
    ],
  },
  {
    category: 'ایده‌های کاری',
    keywords: [
      'کار', 'جلسه', 'همکار', 'مدیر', 'شرکت', 'دفتر', 'گزارش', 'ارائه', 'پرزنت',
      'ایمیل', 'قرارداد', 'پیشنهاد', 'تسک', 'وظیفه', 'تیم', 'اسپرینت', 'meeting',
      'office', 'work', 'team', 'report',
    ],
  },
  {
    category: 'یادگیری و مطالعه',
    keywords: [
      'کتاب', 'مطالعه', 'یادگیری', 'آموزش', 'دوره', 'مقاله', 'پادکست', 'کلاس',
      'دانشگاه', 'درس', 'خلاصه', 'تحقیق', 'پژوهش', 'زبان', 'انگلیسی', 'نکته',
      'مطالعه', 'study', 'book', 'learn', 'course', 'research',
    ],
  },
  {
    category: 'اهداف و برنامه‌ها',
    keywords: [
      'هدف', 'اهداف', 'برنامه', 'برنامه ریزی', 'آینده', 'روتین', 'عادت', 'سفر',
      'تلاش', 'چشم انداز', 'تصمیم', 'اولویت', 'امسال', 'هفته', 'ماه', 'goal', 'plan',
    ],
  },
  {
    category: 'خریدها و کارهای آینده',
    keywords: [
      'خرید', 'بخرم', 'لیست خرید', 'سفارش', 'فروشگاه', 'قیمت', 'تعمیر', 'پرداخت',
      'قبض', 'بانک', 'لوازم', 'وسایل', 'تجهیزات', 'هدیه', 'سوپرمارکت', 'buy', 'shop',
    ],
  },
  {
    category: 'ایده‌های شخصی',
    keywords: [
      'شخصی', 'خونه', 'خانه', 'خانواده', 'دوست', 'سلامت', 'ورزش', 'غذا', 'آشپزی',
      'تغذیه', 'خواب', 'احساس', 'خاطره', 'تفکر', 'زندگی', 'personal', 'health', 'life',
    ],
  },
];

export function classifyLocally(
  text: string,
  title: string,
  type: NoteType
): {
  category: IdeaCategory;
  suggestedTags: string[];
  autoTitle: string;
} {
  const combined = normalizePersian(`${title} ${text}`);

  let bestCategory: IdeaCategory = 'دسته‌بندی نشده';
  let bestScore = 0;
  const matchedTags: string[] = [];

  if (combined.length >= 3) {
    for (const rule of CATEGORY_RULES) {
      let score = 0;
      for (const kw of rule.keywords) {
        const normKw = normalizePersian(kw);
        if (combined.includes(normKw)) {
          score += normKw.includes(' ') ? 2 : 1;
          if (!matchedTags.includes(kw) && matchedTags.length < 4 && !/^[a-z]+$/i.test(kw)) {
            matchedTags.push(kw);
          }
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestCategory = rule.category;
      }
    }
  }

  // Fallback for sketch-only ideas with little/no text
  if (bestScore === 0 && type === 'sketch' && combined.length < 4) {
    bestCategory = 'خلاقیت و طراحی';
  }

  const autoTitle = generateFallbackTitle(text, type);

  return {
    category: bestCategory,
    suggestedTags: matchedTags.slice(0, 3),
    autoTitle,
  };
}

export function generateFallbackTitle(text: string, type: NoteType, timestamp = Date.now()): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length > 0) {
    const firstLine = cleaned.split(/[\n.!؟?]+/)[0]?.trim() || cleaned;
    if (firstLine.length <= 48) return firstLine;
    return `${firstLine.slice(0, 45).trim()}...`;
  }
  const timeStr = formatTime24(timestamp);
  if (type === 'voice') return `یادداشت صوتی · ${timeStr}`;
  if (type === 'sketch') return `طرح دستی · ${timeStr}`;
  return `ایده جدید · ${timeStr}`;
}

export async function enhanceWithServerAI(
  text: string,
  existingTitle?: string
): Promise<{
  suggestedTitle: string;
  category: IdeaCategory;
  tags: string[];
  isImportant: boolean;
} | null> {
  if (!navigator.onLine || !text.trim()) {
    return null;
  }
  const response = await fetch('/api/ai/organize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, existingTitle }),
  });

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('تحلیل هوشمند سرور در نسخه استاتیک (GitHub Pages) در دسترس نیست و دسته‌بندی آفلاین فعال است.');
    }
    const err = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'خطا در تحلیل هوشمند یادداشت');
  }

  return (await response.json()) as {
    suggestedTitle: string;
    category: IdeaCategory;
    tags: string[];
    isImportant: boolean;
  };
}

async function encodeNormalizedWav16k(blob: Blob): Promise<Blob> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return blob;

  const arrayBuffer = await blob.arrayBuffer();
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const targetRate = 16000;
    const frameCount = Math.max(1, Math.ceil(decoded.duration * targetRate));
    const offline = new OfflineAudioContext(1, frameCount, targetRate);

    // Mix down all channels cleanly into mono
    const monoBuf = offline.createBuffer(1, decoded.length, decoded.sampleRate);
    const monoOut = monoBuf.getChannelData(0);
    const chCount = decoded.numberOfChannels;
    for (let c = 0; c < chCount; c++) {
      const ch = decoded.getChannelData(c);
      for (let i = 0; i < decoded.length; i++) {
        monoOut[i] += ch[i] / chCount;
      }
    }

    const source = offline.createBufferSource();
    source.buffer = monoBuf;
    source.connect(offline.destination);
    source.start(0);

    const rendered = await offline.startRendering();
    const samples = rendered.getChannelData(0);

    // Gentle peak normalization for quiet mobile microphones (avoid amplifying pure silence)
    let peak = 0;
    for (let i = 0; i < samples.length; i++) {
      const abs = Math.abs(samples[i]);
      if (abs > peak) peak = abs;
    }
    const gain = peak > 0.012 && peak < 0.45 ? Math.min(6, 0.72 / peak) : 1;

    // Encode 16-bit PCM WAV
    const wavLen = 44 + samples.length * 2;
    const wavBuf = new ArrayBuffer(wavLen);
    const view = new DataView(wavBuf);

    const writeStr = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, targetRate, true);
    view.setUint32(28, targetRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, samples.length * 2, true);

    let offset = 44;
    for (let i = 0; i < samples.length; i++) {
      const s = Math.max(-1, Math.min(1, samples[i] * gain));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }

    return new Blob([wavBuf], { type: 'audio/wav' });
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function transcribeAudioWithServerAI(
  blob: Blob,
  language: 'auto' | 'fa' | 'en' = 'auto'
): Promise<string> {
  if (!navigator.onLine) {
    throw new Error('برای تبدیل دقیق صدا به متن با هوش مصنوعی، اتصال اینترنت نیاز است.');
  }

  let uploadBlob = blob;
  try {
    const wavBlob = await encodeNormalizedWav16k(blob);
    if (wavBlob.size <= 9_500_000) {
      uploadBlob = wavBlob;
    }
  } catch {
    uploadBlob = blob;
  }

  const base64 = await blobToBase64(uploadBlob);
  const response = await fetch('/api/ai/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64: base64,
      mimeType: uploadBlob.type || 'audio/wav',
      language,
    }),
  });

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('سرویس تبدیل صوت به متن سرور در نسخه استاتیک (GitHub Pages) فعال نیست؛ فایل صوتی شما ذخیره شده است.');
    }
    const err = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'خطا در تبدیل صدا به متن');
  }

  const data = (await response.json()) as { transcript?: string };
  return (data.transcript ?? '').trim();
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('خطا در خواندن فایل'));
        return;
      }
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('خطا در تبدیل فایل'));
    reader.readAsDataURL(blob);
  });
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const byteString = atob(base64);
  const bytes = new Uint8Array(byteString.length);
  for (let i = 0; i < byteString.length; i++) {
    bytes[i] = byteString.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}
