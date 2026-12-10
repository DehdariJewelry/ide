import express from 'express';
import fs from 'fs';
import http from 'http';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_CATEGORIES = [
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

const ALLOWED_AUDIO_MIME_PREFIXES = [
  'audio/webm',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/ogg',
  'audio/aac',
  'audio/flac',
  'video/webm',
];

function createGeminiClient(apiVersion?: string): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildTranscriptionPrompt(language: string): string {
  if (language === 'en') {
    return 'Listen carefully to the audio and transcribe ONLY the clearly spoken English words verbatim with proper punctuation. Output ONLY the transcribed text with no labels or commentary. If the audio is silent or contains no spoken words, output an empty string.';
  }
  if (language === 'fa') {
    return 'با دقت به فایل صوتی گوش بده و فقط گفتار واقعی فارسی موجود در آن را دقیقاً کلمه‌به‌کلمه و با نقطه‌گذاری صحیح بنویس. اگر کلمه انگلیسی گفته شد آن را دقیق بنویس. هیچ توضیح یا برچسب اضافه‌ای ننویس و اگر صدا سکوت یا فقط نویز بدون کلام است، هیچ متنی برنگردان.';
  }
  return 'Listen carefully to the audio and transcribe ONLY the clearly spoken words verbatim in their original language(s)—Persian (Farsi), English, or mixed Persian-English. Write Persian words in Persian script and English words in English alphabet, with natural punctuation. Output ONLY the transcript with no labels, prefixes, or commentary. If the audio is silent or contains no spoken words, output an empty string.';
}

function cleanTranscriptOutput(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:txt|text)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/^(?:Transcript|متن پیاده‌سازی‌شده|متن):\s*/i, '')
    .trim();
}

function formatFriendlyAIError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : '';
  if (raw.includes('503') || raw.includes('UNAVAILABLE')) {
    return 'سرویس هوش مصنوعی موقتاً شلوغ است. لطفاً چند ثانیه دیگر دوباره دکمه تبدیل صدا به متن را بزنید.';
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return 'سقف درخواست لحظه‌ای هوش مصنوعی پر شده است. لطفاً کمی بعد دوباره تلاش کنید.';
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return 'کلید سرویس هوش مصنوعی معتبر نیست یا دسترسی ندارد.';
  }
  return fallback;
}

interface ServerReleaseEntry {
  version: string;
  date: string;
  title: string;
  added: string[];
  improved: string[];
  changed: string[];
  sourceUrl?: string;
}

interface ServerReleaseManifest {
  version: string;
  releaseDate: string;
  minSupportedVersion?: string;
  releases: ServerReleaseEntry[];
}

function compareSemverStrings(a: string, b: string): number {
  const pa = a.trim().replace(/^v/i, '').split('.').map((s) => Number.parseInt(s, 10) || 0);
  const pb = b.trim().replace(/^v/i, '').split('.').map((s) => Number.parseInt(s, 10) || 0);
  const maxLen = Math.max(pa.length, pb.length);
  for (let i = 0; i < maxLen; i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

function readLocalReleaseManifest(): ServerReleaseManifest {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'release-manifest.json'), 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerReleaseManifest>;
    return {
      version: typeof parsed.version === 'string' ? parsed.version : '1.2585.01',
      releaseDate: typeof parsed.releaseDate === 'string' ? parsed.releaseDate : '2026-12-10',
      minSupportedVersion: parsed.minSupportedVersion,
      releases: Array.isArray(parsed.releases) ? parsed.releases : [],
    };
  } catch {
    return {
      version: '1.2585.01',
      releaseDate: '2026-12-10',
      releases: [],
    };
  }
}

function parseMarkdownReleaseNotes(body: string): {
  added: string[];
  improved: string[];
  changed: string[];
} {
  const added: string[] = [];
  const improved: string[] = [];
  const changed: string[] = [];
  let bucket: 'added' | 'improved' | 'changed' = 'changed';

  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^#{1,4}\s/.test(line)) {
      if (/(add|اضافه|جدید|feature)/i.test(line)) bucket = 'added';
      else if (/(improv|بهبود|ارتقا|enhance)/i.test(line)) bucket = 'improved';
      else bucket = 'changed';
      continue;
    }
    const bullet = line.replace(/^[-*•]\s*/, '').trim();
    if (!bullet) continue;
    if (bucket === 'added') added.push(bullet);
    else if (bucket === 'improved') improved.push(bullet);
    else changed.push(bullet);
  }
  return { added, improved, changed };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    const aiAvailable = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    const manifest = readLocalReleaseManifest();
    res.json({ ok: true, aiAvailable, version: manifest.version });
  });

  app.get('/api/version', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');

    const localManifest = readLocalReleaseManifest();
    const rawRepo =
      typeof req.query.repo === 'string' && req.query.repo.trim()
        ? req.query.repo.trim()
        : process.env.GITHUB_REPO?.trim() || '';

    let latestVersion = localManifest.version;
    let source: 'server' | 'github' = 'server';
    let releases: ServerReleaseEntry[] = [...localManifest.releases];
    let releaseUrl: string | undefined;
    let githubError: string | undefined;

    if (rawRepo) {
      if (!/^[A-Za-z0-9_.-]{1,64}\/[A-Za-z0-9_.-]{1,64}$/.test(rawRepo)) {
        return res.status(400).json({
          error: 'فرمت نام مخزن گیتهاب نامعتبر است. نمونه صحیح: username/repo',
        });
      }

      try {
        let ghFound = false;
        // 1) Try release-manifest.json on main branch
        for (const branch of ['main', 'master']) {
          const manifestUrl = `https://raw.githubusercontent.com/${rawRepo}/${branch}/release-manifest.json`;
          const mRes = await fetch(manifestUrl, {
            signal: AbortSignal.timeout(4500),
            headers: { 'Cache-Control': 'no-cache' },
          });
          if (mRes.ok) {
            const ghManifest = (await mRes.json()) as Partial<ServerReleaseManifest>;
            if (typeof ghManifest.version === 'string' && ghManifest.version.trim()) {
              ghFound = true;
              if (compareSemverStrings(ghManifest.version, latestVersion) > 0) {
                latestVersion = ghManifest.version.trim();
                source = 'github';
                releaseUrl = `https://github.com/${rawRepo}/releases`;
              }
              if (Array.isArray(ghManifest.releases)) {
                const known = new Set(releases.map((r) => r.version));
                for (const r of ghManifest.releases) {
                  if (r && typeof r.version === 'string' && !known.has(r.version)) {
                    releases.push({
                      ...r,
                      sourceUrl: `https://github.com/${rawRepo}/releases/tag/v${r.version.replace(/^v/i, '')}`,
                    });
                    known.add(r.version);
                  }
                }
              }
              break;
            }
          }
        }

        // 2) Also check formal GitHub Releases API
        const apiUrl = `https://api.github.com/repos/${rawRepo}/releases/latest`;
        const relRes = await fetch(apiUrl, {
          signal: AbortSignal.timeout(4500),
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'idea-book-updater',
          },
        });
        if (relRes.ok) {
          ghFound = true;
          const rel = (await relRes.json()) as {
            tag_name?: string;
            name?: string;
            body?: string;
            published_at?: string;
            html_url?: string;
          };
          const relVer = (rel.tag_name || '').replace(/^v/i, '').trim();
          if (relVer && compareSemverStrings(relVer, latestVersion) > 0) {
            latestVersion = relVer;
            source = 'github';
            releaseUrl = rel.html_url || `https://github.com/${rawRepo}/releases`;
            const parsedNotes = parseMarkdownReleaseNotes(rel.body || '');
            const exists = releases.some((r) => r.version === relVer);
            if (!exists) {
              releases.unshift({
                version: relVer,
                date: (rel.published_at || '').slice(0, 10) || localManifest.releaseDate,
                title: rel.name || `نسخه ${relVer}`,
                added: parsedNotes.added,
                improved: parsedNotes.improved,
                changed: parsedNotes.changed,
                sourceUrl: rel.html_url,
              });
            }
          }
        }

        if (!ghFound) {
          githubError = 'مخزن یا نسخه منتشرشده‌ای در گیتهاب پیدا نشد.';
        }
      } catch {
        githubError = 'خطا در اتصال به گیتهاب برای بررسی نسخه جدید.';
      }
    }

    releases.sort((a, b) => compareSemverStrings(b.version, a.version));
    const latestRelease =
      releases.find((r) => r.version === latestVersion) ?? releases[0] ?? null;

    return res.json({
      serverVersion: localManifest.version,
      latestVersion,
      source,
      checkedAt: Date.now(),
      repoSlug: rawRepo || undefined,
      releaseUrl,
      githubError,
      latestRelease,
      releases: releases.slice(0, 8),
    });
  });

  app.post('/api/ai/transcribe', async (req, res) => {
    try {
      const aiV1 = createGeminiClient();
      const aiBeta = createGeminiClient('v1beta');
      if (!aiV1 || !aiBeta) {
        return res.status(503).json({
          error: 'کلید سرویس هوش مصنوعی تنظیم نشده است. می‌توانید متن را به‌صورت دستی ویرایش کنید.',
        });
      }

      const { audioBase64, mimeType, language } = req.body as {
        audioBase64?: unknown;
        mimeType?: unknown;
        language?: unknown;
      };

      if (typeof audioBase64 !== 'string' || audioBase64.length < 16 || audioBase64.length > 14_000_000) {
        return res.status(400).json({ error: 'داده صوتی نامعتبر یا بیش از حد بزرگ است.' });
      }

      let normalizedMime =
        typeof mimeType === 'string' && mimeType.trim()
          ? mimeType.split(';')[0].trim().toLowerCase()
          : 'audio/webm';

      if (!ALLOWED_AUDIO_MIME_PREFIXES.some((prefix) => normalizedMime.startsWith(prefix))) {
        return res.status(400).json({ error: 'فرمت فایل صوتی پشتیبانی نمی‌شود.' });
      }

      if (normalizedMime === 'video/webm') {
        normalizedMime = 'audio/webm';
      } else if (normalizedMime === 'audio/x-m4a' || normalizedMime === 'audio/m4a') {
        normalizedMime = 'audio/mp4';
      }

      const langMode =
        language === 'fa' || language === 'en' || language === 'auto' ? language : 'auto';
      const prompt = buildTranscriptionPrompt(langMode);

      const audioPart = {
        inlineData: {
          mimeType: normalizedMime,
          data: audioBase64,
        },
      };

      const strategies: Array<{
        client: GoogleGenAI;
        model: string;
        config?: Record<string, unknown>;
      }> = [
        {
          client: aiBeta,
          model: 'gemini-3.5-transcribe',
        },
        {
          client: aiV1,
          model: 'gemini-4-hydrogen',
          config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
        },
        {
          client: aiV1,
          model: 'gemini-3.5-flash-lite',
        },
      ];

      let transcriptText = '';
      let lastError: unknown = null;
      let succeeded = false;

      for (const strategy of strategies) {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const response = await strategy.client.models.generateContent({
              model: strategy.model,
              contents: { parts: [audioPart, { text: prompt }] },
              ...(strategy.config ? { config: strategy.config } : {}),
            });
            transcriptText = cleanTranscriptOutput(response.text ?? '');
            lastError = null;
            succeeded = true;
            break;
          } catch (err) {
            lastError = err;
            const msg = err instanceof Error ? err.message : '';
            // If model is not found / invalid on this endpoint, skip straight to next fallback model
            if (msg.includes('404') || msg.includes('NOT_FOUND')) {
              break;
            }
            const isTransient =
              msg.includes('503') ||
              msg.includes('UNAVAILABLE') ||
              msg.includes('500') ||
              msg.includes('429');
            if (!isTransient || attempt === 1) {
              break;
            }
            await new Promise((r) => setTimeout(r, 500));
          }
        }
        if (succeeded) {
          break;
        }
      }

      if (!succeeded && lastError) {
        throw lastError;
      }

      return res.json({ transcript: transcriptText });
    } catch (error) {
      return res.status(502).json({
        error: formatFriendlyAIError(error, 'خطا در ارتباط با سرویس تبدیل گفتار به متن'),
      });
    }
  });

  app.post('/api/ai/organize', async (req, res) => {
    try {
      const ai = createGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'کلید سرویس هوش مصنوعی تنظیم نشده است. دسته‌بندی آفلاین همچنان فعال است.',
        });
      }

      const { text, existingTitle } = req.body as {
        text?: unknown;
        existingTitle?: unknown;
      };

      if (typeof text !== 'string' || text.trim().length === 0) {
        return res.status(400).json({ error: 'متن یادداشت برای تحلیل کافی نیست.' });
      }

      const boundedText = text.slice(0, 12000);
      const titleHint = typeof existingTitle === 'string' ? existingTitle.slice(0, 200) : '';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `متن یادداشت کاربر:\n${boundedText}\n${titleHint ? `\nعنوان فعلی: ${titleHint}` : ''}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `تو دستیار سازمان‌دهی ایده‌ها در اپلیکیشن IDEA BOOK هستی.
وظیفه تو تحلیل یادداشت فارسی (یا انگلیسی/دوزبانه) و برگرداندن ساختار JSON است:
1. suggestedTitle: یک عنوان کوتاه، گویا و طبیعی به زبان اصلی یادداشت (۳ تا ۷ کلمه).
2. category: دقیقاً یکی از این گزینه‌ها را انتخاب کن: ${ALLOWED_CATEGORIES.join('، ')}. اگر موضوع مشخص نیست، حتماً "دسته‌بندی نشده" بگذار.
3. tags: آرایه‌ای از ۲ تا ۴ تگ کوتاه (۱ یا ۲ کلمه‌ای، بدون هشتگ #).
4. isImportant: اگر ایده فوری، تصمیم حیاتی یا کار بسیار مهمی است true و در غیر این صورت false.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedTitle: {
                type: Type.STRING,
                description: 'عنوان پیشنهادی کوتاه',
              },
              category: {
                type: Type.STRING,
                description: 'دسته‌بندی انتخاب‌شده از فهرست مجاز',
              },
              tags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '۲ تا ۴ برچسب کوتاه',
              },
              isImportant: {
                type: Type.BOOLEAN,
                description: 'آیا یادداشت مهم یا فوری است',
              },
            },
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw) as {
        suggestedTitle?: string;
        category?: string;
        tags?: string[];
        isImportant?: boolean;
      };

      const safeCategory = ALLOWED_CATEGORIES.includes(
        parsed.category as (typeof ALLOWED_CATEGORIES)[number]
      )
        ? parsed.category!
        : 'دسته‌بندی نشده';

      const safeTags = Array.isArray(parsed.tags)
        ? parsed.tags
            .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
            .map((t) => t.replace(/^#/, '').trim())
            .slice(0, 5)
        : [];

      return res.json({
        suggestedTitle: typeof parsed.suggestedTitle === 'string' ? parsed.suggestedTitle.trim() : '',
        category: safeCategory,
        tags: safeTags,
        isImportant: Boolean(parsed.isImportant),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'خطا در تحلیل هوشمند یادداشت';
      return res.status(502).json({ error: message });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`IDEA BOOK server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
