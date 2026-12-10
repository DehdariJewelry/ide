import localManifest from '../../release-manifest.json';
import { ReleaseEntry, ReleaseManifest } from '../types/release';

declare const __APP_VERSION__: string | undefined;

export const CURRENT_APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__
    ? __APP_VERSION__
    : (localManifest as ReleaseManifest).version;

export const BUNDLED_RELEASE_MANIFEST: ReleaseManifest = localManifest as ReleaseManifest;

/**
 * Compares dotted version strings like "1.2585.01" vs "1.2585.02" or "v1.2585.10".
 * Returns > 0 if a > b, < 0 if a < b, 0 if equal.
 */
export function compareVersions(a: string, b: string): number {
  const cleanA = a.trim().replace(/^v/i, '').split(/[+-]/)[0];
  const cleanB = b.trim().replace(/^v/i, '').split(/[+-]/)[0];

  const partsA = cleanA.split('.').map((p) => Number.parseInt(p, 10) || 0);
  const partsB = cleanB.split('.').map((p) => Number.parseInt(p, 10) || 0);
  const maxLen = Math.max(partsA.length, partsB.length);

  for (let i = 0; i < maxLen; i++) {
    const na = partsA[i] ?? 0;
    const nb = partsB[i] ?? 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

export function getNewerReleases(
  releases: ReleaseEntry[],
  installedVersion: string
): ReleaseEntry[] {
  return releases.filter((r) => compareVersions(r.version, installedVersion) > 0);
}
