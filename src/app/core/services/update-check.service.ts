import { Capacitor } from '@capacitor/core';
import { DestroyRef, InjectionToken, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwUpdate } from '@angular/service-worker';
import { APP_CONFIG } from '../config/app.config';
import { db } from '../db/negahdar.db';

export const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const META_UPDATE_LAST_CHECKED = 'updateLastCheckedAt';
export const META_DISMISSED_UPDATE_VERSION = 'dismissedUpdateVersion';

export interface GitHubReleaseAssetDto {
  name?: string;
  browser_download_url?: string;
}

export interface GitHubLatestReleaseDto {
  tag_name?: string;
  html_url?: string;
  published_at?: string;
  body?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubReleaseAssetDto[];
}

export interface UpdateReleaseInfo {
  version: string;
  tagName: string;
  releaseUrl: string;
  apkDownloadUrl?: string;
  downloadUrl: string;
  publishedAt?: string;
  body?: string;
}

export interface UpdateCheckEnv {
  fetch: typeof fetch;
  now: () => number;
  isOnline: () => boolean;
  isNativePlatform: () => boolean;
  reload: () => void;
}

export const UPDATE_CHECK_ENV = new InjectionToken<UpdateCheckEnv>('UPDATE_CHECK_ENV', {
  providedIn: 'root',
  factory: () => ({
    fetch: (input, init) => globalThis.fetch(input, init),
    now: () => Date.now(),
    isOnline: () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false),
    isNativePlatform: () => Capacitor.isNativePlatform(),
    reload: () => globalThis.location?.reload(),
  }),
});

interface ParsedSemVer {
  major: number;
  minor: number;
  patch: number;
  pre: (number | string)[];
}

export function parseSemVer(raw: string): ParsedSemVer | null {
  const cleaned = raw.trim().replace(/^v/i, '').split('+')[0];
  if (!cleaned) return null;
  const dashIdx = cleaned.indexOf('-');
  const core = dashIdx === -1 ? cleaned : cleaned.slice(0, dashIdx);
  const preRaw = dashIdx === -1 ? '' : cleaned.slice(dashIdx + 1);
  const parts = core.split('.');
  if (parts.length !== 3 || parts.some((p) => !/^\d+$/.test(p))) return null;

  const [major, minor, patch] = parts.map(Number);
  const pre = preRaw
    ? preRaw
        .split('.')
        .filter(Boolean)
        .map((id) => (/^\d+$/.test(id) ? Number(id) : id))
    : [];
  return { major, minor, patch, pre };
}

export function compareSemVer(aRaw: string, bRaw: string): number {
  const a = parseSemVer(aRaw);
  const b = parseSemVer(bRaw);
  if (!a || !b) return 0;

  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;

  if (!a.pre.length && !b.pre.length) return 0;
  if (!a.pre.length) return 1;
  if (!b.pre.length) return -1;

  const len = Math.max(a.pre.length, b.pre.length);
  for (let i = 0; i < len; i++) {
    const ai = a.pre[i];
    const bi = b.pre[i];
    if (ai === undefined) return -1;
    if (bi === undefined) return 1;
    if (ai === bi) continue;

    const aNum = typeof ai === 'number';
    const bNum = typeof bi === 'number';
    if (aNum && bNum) return (ai as number) - (bi as number);
    if (aNum) return -1;
    if (bNum) return 1;
    return String(ai).localeCompare(String(bi));
  }
  return 0;
}

export function isNewerVersion(candidate: string, current: string = APP_CONFIG.version): boolean {
  if (!parseSemVer(candidate) || !parseSemVer(current)) return false;
  return compareSemVer(candidate, current) > 0;
}

export function selectApkAssetUrl(assets: GitHubReleaseAssetDto[] = []): string | undefined {
  const apks = assets.filter(
    (a) =>
      typeof a?.name === 'string' &&
      a.name.toLowerCase().endsWith('.apk') &&
      typeof a?.browser_download_url === 'string' &&
      a.browser_download_url.startsWith('https://'),
  );
  if (!apks.length) return undefined;
  const preferred =
    apks.find((a) => {
      const n = a.name!.toLowerCase();
      return n.includes('release') && !n.includes('unsigned') && !n.includes('debug');
    }) ?? apks[0];
  return preferred.browser_download_url;
}

@Injectable({ providedIn: 'root' })
export class UpdateCheckService {
  private env = inject(UPDATE_CHECK_ENV);
  private swUpdate = inject(SwUpdate, { optional: true });
  private destroyRef = inject(DestroyRef);
  private initialized = false;

  readonly currentVersion = APP_CONFIG.version;
  readonly availableRelease = signal<UpdateReleaseInfo | null>(null);
  readonly latestPublishedRelease = signal<UpdateReleaseInfo | null>(null);
  readonly dismissedVersion = signal('');
  readonly checking = signal(false);
  readonly statusMessage = signal('');
  readonly webUpdateReady = signal(false);

  readonly latestApkUrl = computed(
    () =>
      this.latestPublishedRelease()?.apkDownloadUrl ||
      this.latestPublishedRelease()?.releaseUrl ||
      APP_CONFIG.releasesUrl,
  );
  readonly latestTag = computed(() => this.latestPublishedRelease()?.tagName ?? '');

  readonly showBanner = computed(() => {
    const rel = this.availableRelease();
    return Boolean(rel && rel.version !== this.dismissedVersion());
  });

  init(): void {
    if (this.initialized) return;
    this.initialized = true;

    if (!this.env.isNativePlatform() && this.swUpdate?.isEnabled) {
      this.swUpdate.versionUpdates.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
        if (event.type === 'VERSION_READY') {
          this.webUpdateReady.set(true);
        }
      });
    }

    void this.checkIfDue();
  }

  async checkIfDue(): Promise<void> {
    try {
      const [dismissedRow, lastCheckedRow] = await Promise.all([
        db.meta.get(META_DISMISSED_UPDATE_VERSION),
        db.meta.get(META_UPDATE_LAST_CHECKED),
      ]);
      if (dismissedRow?.value) {
        this.dismissedVersion.set(dismissedRow.value);
      }

      if (!this.env.isOnline()) return;

      const lastChecked = Number(lastCheckedRow?.value ?? 0);
      if (Number.isFinite(lastChecked) && lastChecked > 0) {
        if (this.env.now() - lastChecked < UPDATE_CHECK_INTERVAL_MS) return;
      }

      await this.performCheck(false);
    } catch {
      // Never block startup or emit errors when offline/unavailable.
    }
  }

  async checkManual(): Promise<void> {
    await this.performCheck(true);
  }

  async loadLatestPublished(): Promise<void> {
    if (this.latestPublishedRelease() || !this.env.isOnline()) return;
    try {
      const response = await this.env.fetch(APP_CONFIG.latestReleaseApiUrl, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!response.ok) return;
      const data = (await response.json()) as GitHubLatestReleaseDto;
      const published = this.toReleaseInfo(data, false);
      if (published) {
        this.latestPublishedRelease.set(published);
        if (isNewerVersion(published.version, this.currentVersion)) {
          this.availableRelease.set(published);
        }
      }
    } catch {
      // Silent fallback to APP_CONFIG.releasesUrl on landing page.
    }
  }

  async dismissBanner(): Promise<void> {
    const rel = this.availableRelease();
    if (!rel) return;
    this.dismissedVersion.set(rel.version);
    try {
      await db.meta.put({ key: META_DISMISSED_UPDATE_VERSION, value: rel.version });
    } catch {
      // Ignore persistence error if storage is restricted.
    }
  }

  async reloadWebApp(): Promise<void> {
    if (this.swUpdate?.isEnabled) {
      try {
        await this.swUpdate.activateUpdate();
      } catch {
        // Proceed with reload anyway.
      }
    }
    this.env.reload();
  }

  private async performCheck(manual: boolean): Promise<void> {
    if (this.checking()) return;
    if (!this.env.isOnline()) {
      if (manual) {
        this.statusMessage.set('اتصال اینترنت برقرار نیست؛ پس از اتصال دوباره بررسی کنید.');
      }
      return;
    }

    this.checking.set(true);
    if (manual) this.statusMessage.set('');

    try {
      const response = await this.env.fetch(APP_CONFIG.latestReleaseApiUrl, {
        headers: { Accept: 'application/vnd.github+json' },
      });

      await db.meta
        .put({ key: META_UPDATE_LAST_CHECKED, value: String(this.env.now()) })
        .catch(() => {});

      if (response.status === 404) {
        this.availableRelease.set(null);
        if (manual) this.statusMessage.set('شما از آخرین نسخهٔ منتشرشده استفاده می‌کنید.');
        return;
      }

      if (!response.ok) {
        if (manual) this.statusMessage.set('بررسی بروزرسانی در این لحظه ممکن نشد.');
        return;
      }

      const data = (await response.json()) as GitHubLatestReleaseDto;
      const published = this.toReleaseInfo(data, false);
      if (published) {
        this.latestPublishedRelease.set(published);
      }
      const release =
        published && isNewerVersion(published.version, this.currentVersion) ? published : null;
      this.availableRelease.set(release);

      if (manual && !release) {
        this.statusMessage.set('شما از آخرین نسخهٔ منتشرشده استفاده می‌کنید.');
      }

      if (!this.env.isNativePlatform() && this.swUpdate?.isEnabled) {
        void this.swUpdate.checkForUpdate().catch(() => {});
      }
    } catch {
      if (manual) {
        this.statusMessage.set('بررسی بروزرسانی در این لحظه ممکن نشد.');
      }
    } finally {
      this.checking.set(false);
    }
  }

  private toReleaseInfo(
    data: GitHubLatestReleaseDto | null | undefined,
    requireNewer = true,
  ): UpdateReleaseInfo | null {
    if (!data || data.draft === true || data.prerelease === true) return null;
    const tagName = String(data.tag_name ?? '').trim();
    const version = tagName.replace(/^v/i, '');
    if (!version) return null;
    if (requireNewer && !isNewerVersion(version, this.currentVersion)) return null;

    const releaseUrl =
      typeof data.html_url === 'string' && data.html_url.startsWith('https://')
        ? data.html_url
        : APP_CONFIG.releasesUrl;
    const apkDownloadUrl = selectApkAssetUrl(data.assets);
    const downloadUrl = this.env.isNativePlatform() && apkDownloadUrl ? apkDownloadUrl : releaseUrl;

    return {
      version,
      tagName,
      releaseUrl,
      apkDownloadUrl,
      downloadUrl,
      publishedAt: data.published_at,
      body: data.body,
    };
  }
}
