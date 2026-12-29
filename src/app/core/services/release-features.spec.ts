import { publishedFeatures, versionFeatures } from './release-features';
import changes from '../../../../CHANGELOG.md';
import { APP_VERSION } from '../config/app.config';
it('ships the current version offline without carrying older release text', () => {
  const features = versionFeatures(changes, APP_VERSION);
  expect(features.length).toBeGreaterThan(0);
  expect(versionFeatures('## 2.1.0\r\n- current\r\n## 2.0.0\r\n- old', '2.1.0')).toEqual([
    'current',
  ]);
  expect(versionFeatures('## 2.1.0\n- a\n## 2.1.0\n- b', '2.1.0')).toEqual([]);
  expect(
    publishedFeatures('preamble\n<!-- features:start -->\n- test\n<!-- features:end -->\n- apk'),
  ).toEqual(['test']);
  expect(publishedFeatures(undefined)).toEqual([]);
});
