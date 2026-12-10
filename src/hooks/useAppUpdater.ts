import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { ReleaseEntry, VersionCheckResponse } from '../types/release';
import {
  BUNDLED_RELEASE_MANIFEST,
  compareVersions,
  CURRENT_APP_VERSION,
} from '../utils/version';

const GITHUB_REPO_STORAGE_KEY = 'ideabook-github-repo';
const LAST_CHECK_STORAGE_KEY = 'ideabook-last-update-check';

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
      return localStorage.getItem(GITHUB_REPO_STORAGE_KEY) || '';
    } catch {
      return '';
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

        const query = targetRepo
          ? `?repo=${encodeURIComponent(targetRepo)}&_t=${Date.now()}`
          : `?_t=${Date.now()}`;
        const res = await fetch(`/api/version${query}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
        });

        const data = (await res.json().catch(() => ({}))) as VersionCheckResponse & {
          error?: string;
          githubError?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || 'خطا در بررسی نسخه جدید از سرور');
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

  // Passive metadata check on startup (never applies or reloads automatically)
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
      // Clear runtime HTTP caches without touching IndexedDB notes or localStorage preferences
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
