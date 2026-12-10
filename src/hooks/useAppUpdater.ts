import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { ReleaseEntry, ReleaseManifest, VersionCheckResponse } from '../types/release';
import {
  BUNDLED_RELEASE_MANIFEST,
  compareVersions,
  CURRENT_APP_VERSION,
} from '../utils/version';

const GITHUB_REPO_STORAGE_KEY = 'ideabook-github-repo';
const LAST_CHECK_STORAGE_KEY = 'ideabook-last-update-check';
const REPO_SLUG_RE = /^[A-Za-z0-9_.-]{1,64}\/[A-Za-z0-9_.-]{1,64}$/;

function inferGithubRepoFromLocation(): string {
  if (typeof window === 'undefined') return '';
  const host = window.location.hostname.toLowerCase();
  if (!host.endsWith('.github.io')) return '';
  const owner = host.replace(/\.github\.io$/, '');
  const seg = window.location.pathname.split('/').filter(Boolean)[0];
  const repo = seg || `${owner}.github.io`;
  const candidate = `${owner}/${repo}`;
  return REPO_SLUG_RE.test(candidate) ? candidate : '';
}

function parseGithubBodyToNotes(body: string): {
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

async function checkStaticAndGithubFallback(
  repoSlug: string
): Promise<VersionCheckResponse & { githubError?: string }> {
  const baseUrl = import.meta.env.BASE_URL || '/';
  let localServerVer = CURRENT_APP_VERSION;
  let releaseDate = BUNDLED_RELEASE_MANIFEST.releaseDate;
  const releases: ReleaseEntry[] = [...BUNDLED_RELEASE_MANIFEST.releases];

  try {
    const mRes = await fetch(`${baseUrl}release-manifest.json?_t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (mRes.ok && mRes.headers.get('content-type')?.includes('json')) {
      const staticManifest = (await mRes.json()) as Partial<ReleaseManifest>;
      if (typeof staticManifest.version === 'string' && staticManifest.version.trim()) {
        localServerVer = staticManifest.version.trim();
      }
      if (typeof staticManifest.releaseDate === 'string') {
        releaseDate = staticManifest.releaseDate;
      }
      if (Array.isArray(staticManifest.releases)) {
        const known = new Set(releases.map((r) => r.version));
        for (const r of staticManifest.releases) {
          if (r && typeof r.version === 'string' && !known.has(r.version)) {
            releases.push(r);
            known.add(r.version);
          }
        }
      }
    }
  } catch {
    // ignore
  }

  let latestVersion = localServerVer;
  let source: 'server' | 'github' = 'server';
  let releaseUrl: string | undefined;
  let githubError: string | undefined;

  if (repoSlug) {
    if (!REPO_SLUG_RE.test(repoSlug)) {
      throw new Error('فرمت نام مخزن گیتهاب نامعتبر است. نمونه صحیح: username/repo');
    }
    try {
      let ghFound = false;
      for (const branch of ['main', 'master']) {
        const ghManifestRes = await fetch(
          `https://raw.githubusercontent.com/${repoSlug}/${branch}/release-manifest.json?_t=${Date.now()}`,
          { cache: 'no-store' }
        );
        if (ghManifestRes.ok) {
          const ghManifest = (await ghManifestRes.json()) as Partial<ReleaseManifest>;
          if (typeof ghManifest.version === 'string' && ghManifest.version.trim()) {
            ghFound = true;
            if (compareVersions(ghManifest.version, latestVersion) > 0) {
              latestVersion = ghManifest.version.trim();
              source = 'github';
              releaseUrl = `https://github.com/${repoSlug}/releases`;
            }
            if (Array.isArray(ghManifest.releases)) {
              const known = new Set(releases.map((r) => r.version));
              for (const r of ghManifest.releases) {
                if (r && typeof r.version === 'string' && !known.has(r.version)) {
                  releases.push({
                    ...r,
                    sourceUrl: `https://github.com/${repoSlug}/releases/tag/v${r.version.replace(/^v/i, '')}`,
                  });
                  known.add(r.version);
                }
              }
            }
            break;
          }
        }
      }

      const relRes = await fetch(`https://api.github.com/repos/${repoSlug}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' },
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
        if (relVer && compareVersions(relVer, latestVersion) > 0) {
          latestVersion = relVer;
          source = 'github';
          releaseUrl = rel.html_url || `https://github.com/${repoSlug}/releases`;
          const parsed = parseGithubBodyToNotes(rel.body || '');
          if (!releases.some((r) => r.version === relVer)) {
            releases.unshift({
              version: relVer,
              date: (rel.published_at || '').slice(0, 10) || releaseDate,
              title: rel.name || `نسخه ${relVer}`,
              added: parsed.added,
              improved: parsed.improved,
              changed: parsed.changed,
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

  releases.sort((a, b) => compareVersions(b.version, a.version));
  const latestRelease =
    releases.find((r) => r.version === latestVersion) ?? releases[0] ?? null;

  return {
    serverVersion: localServerVer,
    latestVersion,
    source,
    checkedAt: Date.now(),
    repoSlug: repoSlug || undefined,
    releaseUrl,
    githubError,
    latestRelease,
    releases: releases.slice(0, 8),
  };
}

export interface AppUpdaterState {
  currentVersion: string;
  serverVersion: string;
  latestVersion: string;
  source: 'server' | 'github';
  repoSlug: string;
  releaseUrl?: string;
  swUpdateWaiting: boolean;
  hasUpdate: boolean;
  isNewerServerVersion: boolean;
  isChecking: boolean;
  isApplying: boolean;
  lastCheckedAt: number | null;
  checkError: string | null;
  githubNotice: string | null;
  latestRelease: ReleaseEntry | null;
  releases: ReleaseEntry[];
  setRepoSlug: (repo: string) => void;
  checkForUpdates: (overrideRepo?: string) => Promise<void>;
  applyManualUpdate: () => Promise<void>;
}

export function useAppUpdater(): AppUpdaterState {
  const [repoSlug, setRepoSlugState] = useState<string>(() => {
    try {
      return localStorage.getItem(GITHUB_REPO_STORAGE_KEY) || inferGithubRepoFromLocation();
    } catch {
      return inferGithubRepoFromLocation();
    }
  });

  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem(LAST_CHECK_STORAGE_KEY);
      return raw ? Number(raw) : null;
    } catch {
      return null;
    }
  });

  const [serverVersion, setServerVersion] = useState<string>(CURRENT_APP_VERSION);
  const [latestVersion, setLatestVersion] = useState<string>(CURRENT_APP_VERSION);
  const [source, setSource] = useState<'server' | 'github'>('server');
  const [releaseUrl, setReleaseUrl] = useState<string | undefined>(undefined);
  const [releases, setReleases] = useState<ReleaseEntry[]>(
    BUNDLED_RELEASE_MANIFEST.releases
  );
  const [latestRelease, setLatestRelease] = useState<ReleaseEntry | null>(
    BUNDLED_RELEASE_MANIFEST.releases[0] ?? null
  );
  const [swUpdateWaiting, setSwUpdateWaiting] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [githubNotice, setGithubNotice] = useState<string | null>(null);

  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    try {
      const updateSW = registerSW({
        immediate: false,
        onNeedRefresh() {
          // Strict rule: never auto-update; wait for explicit user approval
          setSwUpdateWaiting(true);
        },
        onRegisteredSW(_swUrl, registration) {
          if (registration) {
            swRegRef.current = registration;
            if (registration.waiting) {
              setSwUpdateWaiting(true);
            }
          }
        },
      });
      updateSWRef.current = updateSW;
    } catch {
      // ignore if SW unavailable in current context
    }
  }, []);

  const setRepoSlug = useCallback((next: string) => {
    const cleaned = next.trim();
    setRepoSlugState(cleaned);
    try {
      if (cleaned) {
        localStorage.setItem(GITHUB_REPO_STORAGE_KEY, cleaned);
      } else {
        localStorage.removeItem(GITHUB_REPO_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, []);

  const checkForUpdates = useCallback(
    async (overrideRepo?: string) => {
      const targetRepo = (overrideRepo !== undefined ? overrideRepo : repoSlug).trim();
      setCheckError(null);
      setGithubNotice(null);

      if (!navigator.onLine) {
        setCheckError('در حالت آفلاین هستید. برای بررسی نسخه سرور یا گیتهاب به اینترنت متصل شوید.');
        return;
      }

      setIsChecking(true);
      try {
        if (swRegRef.current) {
          await swRegRef.current.update().catch(() => {});
          if (swRegRef.current.waiting) {
            setSwUpdateWaiting(true);
          }
        }

        const baseUrl = import.meta.env.BASE_URL || '/';
        const apiPath = `${baseUrl === '/' ? '' : baseUrl.replace(/\/$/, '')}/api/version`;
        const query = targetRepo
          ? `?repo=${encodeURIComponent(targetRepo)}&_t=${Date.now()}`
          : `?_t=${Date.now()}`;

        let data: (VersionCheckResponse & { error?: string; githubError?: string }) | null = null;
        const isGithubPages =
          typeof window !== 'undefined' && window.location.hostname.toLowerCase().endsWith('.github.io');

        if (!isGithubPages) {
          try {
            const res = await fetch(`${apiPath}${query}`, {
              cache: 'no-store',
              headers: { 'Cache-Control': 'no-cache' },
            });
            const contentType = res.headers.get('content-type') || '';
            if (contentType.includes('application/json')) {
              const json = (await res.json()) as VersionCheckResponse & {
                error?: string;
                githubError?: string;
              };
              if (!res.ok) {
                throw new Error(json.error || 'خطا در بررسی نسخه جدید از سرور');
              }
              data = json;
            }
          } catch (apiErr) {
            if (apiErr instanceof Error && apiErr.message.includes('مخزن گیتهاب نامعتبر')) {
              throw apiErr;
            }
          }
        }

        if (!data) {
          data = await checkStaticAndGithubFallback(targetRepo);
        }

        setServerVersion(data.serverVersion || CURRENT_APP_VERSION);
        setLatestVersion(data.latestVersion || data.serverVersion || CURRENT_APP_VERSION);
        setSource(data.source || 'server');
        setReleaseUrl(data.releaseUrl);
        if (Array.isArray(data.releases) && data.releases.length > 0) {
          setReleases(data.releases);
        }
        if (data.latestRelease) {
          setLatestRelease(data.latestRelease);
        }
        if (data.githubError) {
          setGithubNotice(data.githubError);
        }

        const ts = data.checkedAt || Date.now();
        setLastCheckedAt(ts);
        try {
          localStorage.setItem(LAST_CHECK_STORAGE_KEY, String(ts));
        } catch {
          // ignore
        }
      } catch (err) {
        setCheckError(
          err instanceof Error ? err.message : 'بررسی نسخه جدید ناموفق بود. لطفاً دوباره تلاش کنید.'
        );
      } finally {
        setIsChecking(false);
      }
    },
    [repoSlug]
  );

  useEffect(() => {
    if (navigator.onLine) {
      void checkForUpdates();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isNewerServerVersion = compareVersions(latestVersion, CURRENT_APP_VERSION) > 0;
  const hasUpdate = isNewerServerVersion || swUpdateWaiting;

  const applyManualUpdate = useCallback(async () => {
    setIsApplying(true);
    setCheckError(null);
    try {
      if (swUpdateWaiting && updateSWRef.current) {
        await updateSWRef.current(true);
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      window.location.reload();
    } catch {
      setCheckError('اعمال بروزرسانی با خطا مواجه شد. لطفاً صفحه را به‌صورت دستی تازه‌سازی کنید.');
      setIsApplying(false);
    }
  }, [swUpdateWaiting]);

  return {
    currentVersion: CURRENT_APP_VERSION,
    serverVersion,
    latestVersion,
    source,
    repoSlug,
    releaseUrl,
    swUpdateWaiting,
    hasUpdate,
    isNewerServerVersion,
    isChecking,
    isApplying,
    lastCheckedAt,
    checkError,
    githubNotice,
    latestRelease,
    releases,
    setRepoSlug,
    checkForUpdates,
    applyManualUpdate,
  };
}
