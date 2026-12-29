// Shared by the APK workflow (Node 24) and the offline settings page.
export function versionFeatures(changelog: string, version: string) {
  const sections = changelog
    .replace(/\r/g, '')
    .split(/^##\s+/m)
    .slice(1);
  const hits = sections.filter((s) => s.split(/\s/)[0] === version);
  if (hits.length !== 1) return [];
  return bullets(hits[0].split('\n').slice(1).join('\n'));
}
function bullets(text: string) {
  return text
    .split(/\r?\n/)
    .filter((line) => /^- \S/.test(line))
    .map((line) => line.slice(2).trim());
}
export function publishedFeatures(body?: string) {
  if (typeof body !== 'string') return [];
  const section = body.split('<!-- features:start -->')[1]?.split('<!-- features:end -->')[0];
  return section ? bullets(section.slice(0, 8000)).slice(0, 16) : [];
}
