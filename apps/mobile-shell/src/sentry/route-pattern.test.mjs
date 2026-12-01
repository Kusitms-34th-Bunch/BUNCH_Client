import assert from 'node:assert/strict';
import { test } from 'node:test';
import { routePattern } from './route-pattern.ts';

const WEB = 'https://bunch.example.com';

test('ID·쿼리·해시를 지우고 정적 경로 이름만 남긴다', () => {
  assert.equal(
    routePattern(`${WEB}/bunches/12/bundles/34?focus=comments#c1`, WEB),
    '/bunches/:id/bundles/:id',
  );
  assert.equal(routePattern(`${WEB}/bunch/bundles/new`, WEB), '/bunch/bundles/new');
  assert.equal(routePattern(`${WEB}/`, WEB), '/');
});

test('초대 코드는 소문자 단어이거나 목록의 이름과 같아도 지운다', () => {
  assert.equal(routePattern(`${WEB}/invite/abcdefgh`, WEB), '/invite/:id');
  assert.equal(routePattern(`${WEB}/invite/MOCK0001`, WEB), '/invite/:id');
  assert.equal(routePattern(`${WEB}/invite/members`, WEB), '/invite/:id');
  // 대소문자를 바꾼 주소도 코드를 남기지 않음(보안 리뷰)
  assert.equal(routePattern(`${WEB}/INVITE/abcdefgh`, WEB), '/:id/:id');
});

test('웹 화면 이름 목록 밖의 칸은 소문자 단어여도 ID로 본다', () => {
  assert.equal(routePattern(`${WEB}/members/kim`, WEB), '/members/:id');
  assert.equal(routePattern(`${WEB}/bunch/drafts/bunch-run/pick`, WEB), '/bunch/drafts/:id/pick');
  assert.equal(routePattern(`${WEB}/my/terms/privacy`, WEB), '/my/terms/privacy');
});

test('앱 출처가 아니면 external, 읽을 수 없으면 unknown', () => {
  assert.equal(routePattern('https://apps.apple.com/app/id1', WEB), 'external');
  assert.equal(routePattern('not a url', WEB), 'unknown');
});
