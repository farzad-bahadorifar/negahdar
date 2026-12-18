export const APP_VERSION = '1.1.0';
export const ANDROID_VERSION_CODE = 10100;
export const GITHUB_ORIGIN_URL = 'https://github.com/farzad-bahadorifar/negahdar.git';

export interface GitHubRepoRef {
  owner: string;
  repo: string;
}

const FALLBACK_GITHUB_REPO: GitHubRepoRef = {
  owner: 'farzad-bahadorifar',
  repo: 'negahdar',
};

export function parseGitHubRemoteUrl(remoteUrl: string): GitHubRepoRef {
  const trimmed = remoteUrl.trim();
  const match = trimmed.match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/i);
  if (!match) return FALLBACK_GITHUB_REPO;
  const [, owner, repo] = match;
  return owner && repo ? { owner, repo } : FALLBACK_GITHUB_REPO;
}

const github = parseGitHubRemoteUrl(GITHUB_ORIGIN_URL);

export const APP_CONFIG = {
  version: APP_VERSION,
  androidVersionCode: ANDROID_VERSION_CODE,
  githubOwner: github.owner,
  githubRepo: github.repo,
  repoUrl: `https://github.com/${github.owner}/${github.repo}`,
  releasesUrl: `https://github.com/${github.owner}/${github.repo}/releases`,
  latestReleaseApiUrl: `https://api.github.com/repos/${github.owner}/${github.repo}/releases/latest`,
  pagesUrl: `https://${github.owner.toLowerCase()}.github.io/${github.repo}/`,
} as const;
