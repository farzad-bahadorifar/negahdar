import { TestBed } from '@angular/core/testing';
import { APP_CONFIG, parseGitHubRemoteUrl } from '../config/app.config';
import { db } from '../db/negahdar.db';
import {
  META_DISMISSED_UPDATE_VERSION,
  META_UPDATE_LAST_CHECKED,
  UPDATE_CHECK_ENV,
  UPDATE_CHECK_INTERVAL_MS,
  UpdateCheckEnv,
  UpdateCheckService,
  compareSemVer,
  isNewerVersion,
} from './update-check.service';

describe('app.config & SemVer helpers', () => {
  it('parses HTTPS and SSH GitHub remote URLs cleanly', () => {
    expect(parseGitHubRemoteUrl('https://github.com/farzad-bahadorifar/negahdar.git')).toEqual({
      owner: 'farzad-bahadorifar',
      repo: 'negahdar',
    });
    expect(parseGitHubRemoteUrl('git@github.com:octocat/hello-world.git')).toEqual({
      owner: 'octocat',
      repo: 'hello-world',
    });
    expect(parseGitHubRemoteUrl('not-a-github-url')).toEqual({
      owner: 'farzad-bahadorifar',
      repo: 'negahdar',
    });
    expect(APP_CONFIG.version).toBe('1.1.0');
  });

  it('compares SemVer strings accurately', () => {
    expect(compareSemVer('1.0.0', '1.0.0')).toBe(0);
    expect(compareSemVer('v1.0.1', '1.0.0')).toBeGreaterThan(0);
    expect(compareSemVer('1.10.0', '1.2.0')).toBeGreaterThan(0);
    expect(compareSemVer('2.0.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareSemVer('1.0.0-beta.1', '1.0.0')).toBeLessThan(0);
    expect(compareSemVer('1.0.0-beta', '1.0.0-alpha')).toBeGreaterThan(0);

    expect(isNewerVersion('v1.2.0', '1.0.0')).toBe(true);
    expect(isNewerVersion('1.0.0', '1.0.0')).toBe(false);
    expect(isNewerVersion('0.9.9', '1.0.0')).toBe(false);
    expect(isNewerVersion('invalid', '1.0.0')).toBe(false);
  });
});

describe('UpdateCheckService', () => {
  let online = true;
  let native = false;
  let currentTime = 1_700_000_000_000;
  let fetchSpy: ReturnType<typeof vi.fn<typeof fetch>>;

  function createService() {
    const env: UpdateCheckEnv = {
      fetch: (...args) => fetchSpy(...args),
      now: () => currentTime,
      isOnline: () => online,
      isNativePlatform: () => native,
      reload: () => {},
    };
    TestBed.configureTestingModule({
      providers: [{ provide: UPDATE_CHECK_ENV, useValue: env }],
    });
    return TestBed.inject(UpdateCheckService);
  }

  beforeEach(async () => {
    online = true;
    native = false;
    currentTime = 1_700_000_000_000;
    fetchSpy = vi.fn<typeof fetch>();
    await db.meta.clear();
  });

  afterEach(async () => {
    await db.meta.clear();
    TestBed.resetTestingModule();
  });

  it('stays completely silent without fetching when offline on startup check', async () => {
    online = false;
    const svc = createService();
    await svc.checkIfDue();

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(svc.availableRelease()).toBeNull();
    expect(svc.statusMessage()).toBe('');

    await svc.checkManual();
    expect(svc.statusMessage()).toContain('اینترنت');
  });

  it('throttles automatic checks to once every 24 hours and ignores network failures', async () => {
    await db.meta.put({
      key: META_UPDATE_LAST_CHECKED,
      value: String(currentTime - UPDATE_CHECK_INTERVAL_MS + 60_000),
    });
    const svc = createService();
    await svc.checkIfDue();
    expect(fetchSpy).not.toHaveBeenCalled();

    currentTime += 120_000;
    fetchSpy.mockRejectedValueOnce(new Error('network down'));
    await svc.checkIfDue();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(svc.availableRelease()).toBeNull();
    expect(svc.statusMessage()).toBe('');
  });

  it('detects newer GitHub release, selects APK on Android, and remembers dismissed version', async () => {
    native = true;
    fetchSpy.mockResolvedValue(
      new Response(
        JSON.stringify({
          tag_name: 'v1.2.0',
          html_url: 'https://github.com/farzad-bahadorifar/negahdar/releases/tag/v1.2.0',
          assets: [
            {
              name: 'negahdar-v1.2.0-debug.apk',
              browser_download_url:
                'https://github.com/farzad-bahadorifar/negahdar/releases/download/v1.2.0/negahdar-v1.2.0-debug.apk',
            },
            {
              name: 'negahdar-v1.2.0-release.apk',
              browser_download_url:
                'https://github.com/farzad-bahadorifar/negahdar/releases/download/v1.2.0/negahdar-v1.2.0-release.apk',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const svc = createService();
    await svc.checkIfDue();

    expect(svc.availableRelease()).toMatchObject({
      version: '1.2.0',
      tagName: 'v1.2.0',
      downloadUrl:
        'https://github.com/farzad-bahadorifar/negahdar/releases/download/v1.2.0/negahdar-v1.2.0-release.apk',
    });
    expect(svc.showBanner()).toBe(true);

    await svc.dismissBanner();
    expect(svc.showBanner()).toBe(false);
    expect((await db.meta.get(META_DISMISSED_UPDATE_VERSION))?.value).toBe('1.2.0');
  });

  it('handles 404 gracefully when no GitHub release has been published yet', async () => {
    fetchSpy.mockResolvedValue(new Response(null, { status: 404 }));
    const svc = createService();
    await svc.checkManual();

    expect(svc.availableRelease()).toBeNull();
    expect(svc.statusMessage()).toContain('آخرین نسخه');
  });

  it('populates latestPublishedRelease and latestApkUrl on landing even for current version', async () => {
    fetchSpy.mockResolvedValue(
      new Response(
        JSON.stringify({
          tag_name: 'v1.1.0',
          html_url: 'https://github.com/farzad-bahadorifar/negahdar/releases/tag/v1.1.0',
          assets: [
            {
              name: 'negahdar-v1.1.0-release.apk',
              browser_download_url:
                'https://github.com/farzad-bahadorifar/negahdar/releases/download/v1.1.0/negahdar-v1.1.0-release.apk',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const svc = createService();
    await svc.loadLatestPublished();

    expect(svc.availableRelease()).toBeNull();
    expect(svc.latestTag()).toBe('v1.1.0');
    expect(svc.latestApkUrl()).toBe(
      'https://github.com/farzad-bahadorifar/negahdar/releases/download/v1.1.0/negahdar-v1.1.0-release.apk',
    );
  });
});
