import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { UPLOAD_ACTIVITY_URL, uploadActivityRedirect } from './upload-activity-link.ts';

const TABS = [{ id: 'feed' }, { id: 'photos' }, { id: 'bunch' }, { id: 'my' }];

test('Live Activity 주소는 탭 화면이면 사진함 탭으로 보낸다', () => {
  assert.equal(uploadActivityRedirect(UPLOAD_ACTIVITY_URL, TABS), '/photos');
  assert.equal(uploadActivityRedirect('kr.bunch.app://photos/', TABS), '/photos');
  assert.equal(uploadActivityRedirect('kr.bunch.app:///photos?from=activity', TABS), '/photos');
  assert.equal(uploadActivityRedirect('KR.BUNCH.APP:photos#top', TABS), '/photos');
});

test('탭 화면이 아니거나 사진함 탭이 없으면 지금 화면을 유지한다', () => {
  assert.equal(uploadActivityRedirect(UPLOAD_ACTIVITY_URL, undefined), null);
  assert.equal(uploadActivityRedirect(UPLOAD_ACTIVITY_URL, [{ id: 'feed' }]), null);
});

test('다른 주소는 다른 처리로 넘긴다', () => {
  assert.equal(uploadActivityRedirect('kr.bunch.app://photos/123', TABS), undefined);
  assert.equal(uploadActivityRedirect('kr.bunch.app://photosx', TABS), undefined);
  assert.equal(uploadActivityRedirect('https://app.bunch.kr/photos', TABS), undefined);
  assert.equal(uploadActivityRedirect('kakaoabc://oauth', TABS), undefined);
});

test('주소의 스킴은 prebuild가 bundle ID로 넣는 앱 스킴과 같다', () => {
  const { expo } = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url), 'utf8'));
  assert.ok(UPLOAD_ACTIVITY_URL.startsWith(`${expo.ios.bundleIdentifier}://`));
});
