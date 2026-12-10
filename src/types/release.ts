export interface ReleaseEntry {
  version: string;
  date: string;
  title: string;
  added: string[];
  improved: string[];
  changed: string[];
  sourceUrl?: string;
}

export interface ReleaseManifest {
  version: string;
  releaseDate: string;
  minSupportedVersion?: string;
  releases: ReleaseEntry[];
}

export interface VersionCheckResponse {
  currentClientVersion?: string;
  serverVersion: string;
  latestVersion: string;
  source: 'server' | 'github';
  checkedAt: number;
  repoSlug?: string;
  releaseUrl?: string;
  latestRelease: ReleaseEntry | null;
  releases: ReleaseEntry[];
}
