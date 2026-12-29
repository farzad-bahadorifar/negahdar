import { readFileSync } from 'node:fs';
import { APP_VERSION, ANDROID_VERSION_CODE } from '../src/app/core/config/app.config.ts';
import { versionFeatures } from '../src/app/core/services/release-features.ts';
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const version = JSON.parse(read('package.json')).version;
const tag = process.argv[2] ?? 'v' + version;
if (tag !== 'v' + version || !/^v\d+\.\d+\.\d+$/.test(tag))
  throw Error('Release tag must match package.json');
const gradle = read('android/app/build.gradle');
if (
  APP_VERSION !== version ||
  gradle.match(/^\s*versionName\s+["']([^"']+)["']/m)?.[1] !== version ||
  Number(gradle.match(/^\s*versionCode\s+(\d+)/m)?.[1]) !== ANDROID_VERSION_CODE
)
  throw Error('App and Android versions must agree with the release');
const features = versionFeatures(read('CHANGELOG.md'), version);
if (!features.length || features.length > 16 || features.join('').length > 7800)
  throw Error('Expected one concise CHANGELOG section for ' + tag);
console.log('### تغییرات این نسخه\n\n<!-- features:start -->');
for (const feature of features) console.log('- ' + feature);
console.log('<!-- features:end -->\n');
